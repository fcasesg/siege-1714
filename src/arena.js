import * as THREE from 'three';
import { config } from './config.js';
import { loadSurfaces, surfaceMaterial, boxGeometry } from './textures.js';

// The Santa Clara breach, seen from inside the city: a small square in the old
// town. North (negative z) is the broken city wall; enemies will come through
// the gap. Tall narrow houses close the other three sides, with one street
// leading away at the back, blocked by a barricade.
export async function createArena(scene) {
  const w = config.world;
  const a = config.arena;
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (list) => list[Math.floor(rand() * list.length)];

  const colliders = []; // flat boxes the hero cannot walk through
  const occluders = []; // solid things the camera must not pass through

  scene.fog = new THREE.FogExp2(w.fogColor, w.fogDensity);
  scene.background = new THREE.Color(w.fogColor);
  addSky(scene);

  const surf = await loadSurfaces();
  const mat = {
    wall: surfaceMaterial(surf.wall, { color: 0xd8ccb4, relief: 1.4 }),
    ground: surfaceMaterial(surf.ground, { color: 0xb8b0a0, relief: 1.3, repeat: [w.groundSize / 2, w.groundSize / 2] }),
    roof: surfaceMaterial(surf.roof, { relief: 1.2 }),
    wood: surfaceMaterial(surf.wood, { color: 0x8a7458 }),
    rubble: surfaceMaterial(surf.rubble, { color: 0xc8beac, repeat: [0.6, 0.6] }),
    dark: new THREE.MeshStandardMaterial({ color: 0x070605, roughness: 1 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 0.7, metalness: 0.4 }),
    // Barcelona plaster colours: ochre, cream, faded rose, sienna.
    plaster: [0xd9b77a, 0xe2d3b0, 0xcf9f86, 0xc98e5c, 0xd8c79a, 0xbfa88a].map((color) =>
      surfaceMaterial(surf.plaster, { color, relief: 0.8 })),
  };

  // A mesh added to the scene. `solid` things also block the hero and camera.
  function add(geometry, material, x, y, z, { parent = scene, cast = true, receive = true } = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }
  function makeSolid(mesh, collide = true) {
    occluders.push(mesh);
    if (!collide) return;
    mesh.updateWorldMatrix(true, false);
    const box = new THREE.Box3().setFromObject(mesh);
    colliders.push({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z });
  }

  // Ground.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(w.groundSize, w.groundSize), mat.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // --- The city wall with its breach -------------------------------------
  const wallZ = -a.depth / 2;
  const gap = a.breachWidth / 2;
  const wallLen = 44;
  for (const side of [-1, 1]) {
    const cx = side * (gap + wallLen / 2);
    makeSolid(add(boxGeometry(wallLen, a.wallHeight, a.wallThickness), mat.wall, cx, a.wallHeight / 2, wallZ));
    // Battlements along the top, missing near the breach.
    for (let x = gap + 5; x < gap + wallLen; x += 2.6) {
      add(boxGeometry(1.4, 1.1, 0.7), mat.wall, side * x, a.wallHeight + 0.55, wallZ - a.wallThickness / 2 + 0.35);
    }
    // Broken, stepped edge where the wall was blown away.
    for (let i = 0; i < 6; i++) {
      const h = a.wallHeight * (0.9 - i * 0.15) * (0.85 + rand() * 0.3);
      const bw = 1.0 + rand() * 0.7;
      const piece = add(boxGeometry(bw, h, a.wallThickness * (0.6 + rand() * 0.5)), mat.wall,
        side * (gap - 0.4 - i * 0.8), h / 2, wallZ + (rand() - 0.5) * 0.8);
      piece.rotation.set((rand() - 0.5) * 0.08, (rand() - 0.5) * 0.35, (rand() - 0.5) * 0.1);
      makeSolid(piece, i < 2);
    }
  }

  // Rubble spilling out of the breach into the square.
  for (let i = 0; i < 190; i++) {
    const spread = Math.pow(rand(), 0.7);
    const x = (rand() - 0.5) * (a.breachWidth + 8) * (0.4 + spread);
    const z = wallZ - 3 + spread * 13 * rand() + rand() * 2;
    let size = 0.12 + Math.pow(rand(), 2) * 0.9;
    if (Math.abs(x) < 3 && size > 0.5) size = 0.3; // keep a clear path through the middle of the breach
    const rock = add(new THREE.DodecahedronGeometry(size, 0), mat.rubble, x, size * 0.3, z, { cast: size > 0.4 });
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rock.scale.y = 0.55 + rand() * 0.5;
    if (size > 0.75) {
      occluders.push(rock);
      colliders.push({ minX: x - size * 0.7, maxX: x + size * 0.7, minZ: z - size * 0.7, maxZ: z + size * 0.7 });
    }
  }
  // Fallen pieces of wall.
  for (let i = 0; i < 8; i++) {
    const s = 0.9 + rand() * 1.2;
    const x = (rand() - 0.5) * 22;
    const z = wallZ + 3 + rand() * 7;
    if (Math.abs(x) < 2.8) continue;
    const chunk = add(boxGeometry(s * 1.5, s * 0.8, s), mat.wall, x, s * 0.3, z);
    chunk.rotation.set((rand() - 0.5) * 0.3, rand() * 3, (rand() - 0.5) * 0.5);
    makeSolid(chunk);
  }

  // --- Houses ----------------------------------------------------------------
  // Built facing "forward" (towards +z) around their own origin, then turned and
  // placed. Tall and narrow, stone ground floor with an arched doorway, plaster
  // above, shuttered windows, balconies, an open gallery under a low tile roof.
  function house(x, z, turn, len, floors) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    scene.add(g);
    const deep = 8;
    const groundH = 3.3;
    const floorH = 2.8;
    const h = groundH + floors * floorH + 0.5;
    const opts = { parent: g };
    const detail = { parent: g, cast: false };

    const body = add(boxGeometry(len, h, deep, 4), pick(mat.plaster), 0, h / 2, -deep / 2, opts);
    makeSolid(body);
    add(boxGeometry(len, groundH, 0.3, 2.2), mat.wall, 0, groundH / 2, 0.02, detail); // stone ground floor
    add(boxGeometry(len + 0.1, 0.18, 0.4, 2.2), mat.wall, 0, groundH + 0.05, 0.05, detail); // stone band above it

    // Arched doorway.
    const doorX = (rand() - 0.5) * (len - 2.6);
    const doorW = 1.5;
    const doorH = 2.0;
    const doorMat = rand() < 0.6 ? mat.wood : mat.dark;
    add(new THREE.BoxGeometry(doorW, doorH, 0.12), doorMat, doorX, doorH / 2, 0.14, detail);
    add(new THREE.CircleGeometry(doorW / 2, 14, 0, Math.PI), doorMat, doorX, doorH, 0.2, detail);
    // A small barred window beside it.
    const sideX = doorX > 0 ? doorX - 2.1 : doorX + 2.1;
    if (Math.abs(sideX) < len / 2 - 0.6) add(new THREE.BoxGeometry(0.7, 0.8, 0.1), mat.dark, sideX, 2.0, 0.18, detail);

    // Upper floors.
    const count = len > 5.6 ? 3 : 2;
    for (let f = 0; f < floors; f++) {
      const y = groundH + f * floorH + 1.45;
      const top = f === floors - 1;
      if (top) {
        // Open gallery under the roof: a row of small openings.
        const n = Math.floor((len - 0.6) / 1.05);
        for (let i = 0; i < n; i++) {
          add(new THREE.BoxGeometry(0.62, 1.0, 0.1), mat.dark, -((n - 1) * 1.05) / 2 + i * 1.05, y - 0.1, 0.03, detail);
        }
        continue;
      }
      for (let i = 0; i < count; i++) {
        const wx = -len / 2 + (len / count) * (i + 0.5);
        const tall = f === 0 ? 2.0 : 1.6;
        add(new THREE.BoxGeometry(0.9, tall, 0.1), mat.dark, wx, y, 0.03, detail);
        const closed = rand() < 0.3;
        if (closed) {
          add(new THREE.BoxGeometry(0.9, tall, 0.06), mat.wood, wx, y, 0.07, detail);
        } else if (rand() < 0.7) {
          add(new THREE.BoxGeometry(0.42, tall, 0.05), mat.wood, wx - 0.68, y, 0.07, detail);
          add(new THREE.BoxGeometry(0.42, tall, 0.05), mat.wood, wx + 0.68, y, 0.07, detail);
        }
        if (f === 0 && rand() < 0.35) {
          // Balcony: stone slab and an iron rail.
          const by = y - tall / 2;
          add(new THREE.BoxGeometry(1.5, 0.1, 0.6), mat.wall, wx, by - 0.05, 0.3, { parent: g });
          add(new THREE.BoxGeometry(1.5, 0.04, 0.04), mat.iron, wx, by + 0.9, 0.58, detail);
          for (let b = 0; b <= 6; b++) {
            add(new THREE.BoxGeometry(0.03, 0.9, 0.03), mat.iron, wx - 0.72 + b * 0.24, by + 0.45, 0.58, detail);
          }
        }
      }
    }

    // Low terracotta roof sloping towards the street, with overhanging eaves.
    const roof = add(boxGeometry(len + 0.2, 0.25, deep + 1.3, 1.6), mat.roof, 0, h + 0.45, -deep / 2 + 0.35, opts);
    roof.rotation.x = 0.13;
  }

  const sideStart = wallZ + a.wallThickness / 2 + 0.2;
  const backZ = a.depth / 2;
  for (const side of [-1]) { // houses on the west side only; the convent stands on the east
    let z = sideStart;
    while (z < backZ + 7) {
      const len = 4.6 + rand() * 2.4;
      house(side * (a.width / 2), z + len / 2, -side * (Math.PI / 2), len, 3 + Math.floor(rand() * 3));
      z += len;
    }
  }
  // Back row, with a street between the houses.
  const street = 5;
  for (const side of [-1, 1]) {
    let x = street / 2;
    while (x < a.width / 2 - 1) {
      const len = Math.min(4.8 + rand() * 2, a.width / 2 - x);
      house(side * (x + len / 2), backZ, Math.PI, len, 3 + Math.floor(rand() * 3));
      x += len;
    }
  }

  // Barricade across the street: crates, barrels and beams.
  colliders.push({ minX: -street / 2, maxX: street / 2, minZ: backZ - 0.6, maxZ: backZ + 2 });
  for (let i = 0; i < 12; i++) {
    const x = -street / 2 + 0.4 + rand() * (street - 0.8);
    const tier = rand() < 0.4 ? 1 : 0;
    const z = backZ + 0.3 + (rand() - 0.5) * 0.7;
    if (rand() < 0.5) {
      const s = 0.7 + rand() * 0.4;
      const crate = add(boxGeometry(s, s, s, 1), mat.wood, x, s / 2 + tier * 0.85, z);
      crate.rotation.y = rand();
      occluders.push(crate);
    } else {
      occluders.push(add(new THREE.CylinderGeometry(0.4, 0.35, 0.95, 12), mat.wood, x, 0.48 + tier * 0.9, z));
    }
  }
  for (let i = 0; i < 4; i++) {
    const beam = add(boxGeometry(street + 1, 0.2, 0.2, 1), mat.wood, 0, 0.9 + rand() * 1.2, backZ - 0.2 + rand() * 0.3);
    beam.rotation.set(0, (rand() - 0.5) * 0.2, (rand() - 0.5) * 0.3);
  }

  // --- The convent of Santa Clara, on the east side -------------------------
  // Laid out from the Born museum's scale model of Barcelona in 1700: a church
  // with a slender bell tower, a long convent wing running up to the city wall,
  // and a walled garden. All of it was demolished after 1714.
  const stoneFine = surfaceMaterial(surf.wall, { color: 0xd8ccb4, repeat: [0.33, 0.33] });
  const roofFine = surfaceMaterial(surf.roof, { repeat: [0.4, 0.4] });
  const paleStone = new THREE.MeshStandardMaterial({ color: 0xcfc4ac, roughness: 0.9 });
  const eastX = a.width / 2;
  const faceEast = -Math.PI / 2; // turns a building so its front looks west, onto the square

  function placed(x, z, turn) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    scene.add(g);
    return g;
  }
  function octagon(parent, radius, height, x, y, z, material) {
    return add(new THREE.CylinderGeometry(radius, radius, height, 8), material, x, y, z, { parent });
  }

  // Church: gabled stone front with a pointed doorway and a rose window.
  {
    const wide = 13, tall = 15, long = 30;
    const g = placed(eastX, 2, faceEast);
    makeSolid(add(boxGeometry(wide, tall, long), mat.wall, 0, tall / 2, -long / 2, { parent: g }));
    const gable = new THREE.Shape([new THREE.Vector2(-wide / 2 - 0.3, 0), new THREE.Vector2(wide / 2 + 0.3, 0), new THREE.Vector2(0, 3.6)]);
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: long + 0.3, bevelEnabled: false }), [stoneFine, roofFine]);
    roof.position.set(0, tall, -long);
    roof.castShadow = true;
    g.add(roof);
    for (const side of [-1, 1]) {
      add(boxGeometry(1.2, tall, 1.3), mat.wall, side * (wide / 2 - 0.2), tall / 2, 0.4, { parent: g });
      for (let i = 1; i <= 4; i++) add(boxGeometry(1.0, tall * 0.8, 1.6), mat.wall, side * (wide / 2 + 0.6), tall * 0.4, -i * 6, { parent: g });
    }
    const arch = (wd, h, peak) => new THREE.ShapeGeometry(new THREE.Shape([
      new THREE.Vector2(-wd / 2, 0), new THREE.Vector2(wd / 2, 0), new THREE.Vector2(wd / 2, h),
      new THREE.Vector2(wd * 0.28, h + peak * 0.7), new THREE.Vector2(0, h + peak),
      new THREE.Vector2(-wd * 0.28, h + peak * 0.7), new THREE.Vector2(-wd / 2, h),
    ]));
    add(arch(3.6, 3.6, 2.6), paleStone, 0, 0, 0.03, { parent: g, cast: false });
    add(arch(2.4, 3.0, 2.0), mat.wood, 0, 0, 0.06, { parent: g, cast: false });
    add(new THREE.RingGeometry(1.5, 2.0, 24), paleStone, 0, 10.6, 0.04, { parent: g, cast: false });
    add(new THREE.CircleGeometry(1.5, 24), mat.dark, 0, 10.6, 0.03, { parent: g, cast: false });
    for (let i = 0; i < 8; i++) {
      const spoke = add(new THREE.BoxGeometry(0.1, 3.0, 0.05), paleStone, 0, 10.6, 0.06, { parent: g, cast: false });
      spoke.rotation.z = (i / 8) * Math.PI;
    }
    // Slender eight-sided bell tower at one corner of the front.
    const tx = wide / 2 + 1.4;
    makeSolid(octagon(g, 1.8, 26, tx, 13, -2.2, mat.wall));
    octagon(g, 2.0, 0.4, tx, 26.2, -2.2, paleStone);
    octagon(g, 1.45, 5, tx, 28.9, -2.2, mat.wall);
    octagon(g, 1.65, 0.35, tx, 31.5, -2.2, paleStone);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const opening = add(new THREE.BoxGeometry(0.6, 2.6, 0.2), mat.dark,
        tx + Math.sin(angle) * 1.38, 28.9, -2.2 + Math.cos(angle) * 1.38, { parent: g, cast: false });
      opening.rotation.y = angle;
    }
  }

  // Convent wing: long, plain and closed, from the church up to the city wall.
  {
    const from = wallZ + a.wallThickness / 2;
    const to = 2 - 6.5 - 1.2;
    const len = to - from;
    const g = placed(eastX, (from + to) / 2, faceEast);
    const tall = 9.5;
    makeSolid(add(boxGeometry(len, tall, 11, 4), mat.plaster[1], 0, tall / 2, -5.5, { parent: g }));
    add(boxGeometry(len, 3.6, 0.3, 2.2), mat.wall, 0, 1.8, 0.02, { parent: g, cast: false });
    for (let x = -len / 2 + 1.2; x < len / 2; x += 2.3) {
      add(new THREE.BoxGeometry(0.5, 0.95, 0.1), mat.dark, x, 7.2, 0.03, { parent: g, cast: false });
    }
    for (let x = -len / 2 + 0.6; x < len / 2; x += 3.9) {
      add(boxGeometry(0.8, 6.2, 0.9, 2.2), mat.wall, x, 3.1, 0.4, { parent: g });
    }
    add(new THREE.BoxGeometry(2.2, 2.4, 0.12), mat.wood, 1.5, 1.2, 0.2, { parent: g, cast: false });
    add(new THREE.CircleGeometry(1.1, 16, 0, Math.PI), mat.wood, 1.5, 2.4, 0.26, { parent: g, cast: false });
    const roof = add(boxGeometry(len + 0.2, 0.25, 12.3, 1.6), mat.roof, 0, tall + 0.45, -5.5 + 0.35, { parent: g });
    roof.rotation.x = 0.13;
  }

  // Garden wall with cypresses behind it, south of the church.
  {
    const from = 2 + 6.5 + 1.2;
    const to = backZ + 8;
    const len = to - from;
    const g = placed(eastX, (from + to) / 2, faceEast);
    makeSolid(add(boxGeometry(len, 4.6, 0.9), mat.wall, 0, 2.3, -0.45, { parent: g }));
    const coping = add(boxGeometry(len + 0.1, 0.2, 1.4, 1.6), mat.roof, 0, 4.75, -0.45, { parent: g });
    coping.rotation.x = 0.12;
    const cypress = new THREE.MeshStandardMaterial({ color: 0x0f1a12, roughness: 1 });
    for (let x = -len / 2 + 1.5; x < len / 2 - 6; x += 2.4 + rand() * 1.5) {
      const h = 7 + rand() * 3.5;
      add(new THREE.ConeGeometry(0.85, h, 9), cypress, x, 1 + h / 2, -3 - rand() * 2.5, { parent: g });
    }
  }

  // --- The Bretxa Reial ---------------------------------------------------------
  // The main breach, in the stretch of wall between the Santa Clara and Portal Nou
  // bastions. The bombardment brought down the wall and the tower of Sant Joan.
  // Low stumps of wall are all that is left across the gap.
  for (let x = -gap + 1; x < gap - 1; x += 1.3 + rand() * 0.8) {
    if (Math.abs(x) < 4) continue; // the way through
    const h = (0.4 + rand() * 2.4) * (0.35 + Math.abs(x) / gap);
    const stump = add(boxGeometry(1.2 + rand() * 0.8, h, a.wallThickness * (0.5 + rand() * 0.5)), mat.wall,
      x, h / 2, wallZ + (rand() - 0.5) * 1.2);
    stump.rotation.set((rand() - 0.5) * 0.12, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.12);
    makeSolid(stump, h > 1.1);
  }
  // The ruin of the tower of Sant Joan at the west edge of the breach: a broken
  // square stump, higher at the back, with its fallen stone at its foot.
  {
    const g = placed(-gap - 3.2, wallZ - 1.6, 0);
    const size = 7;
    const heights = [[-1, -1, 15], [1, -1, 12], [-1, 1, 10.5], [1, 1, 6]];
    for (const [qx, qz, h] of heights) {
      const part = add(boxGeometry(size / 2, h, size / 2), mat.wall, (qx * size) / 4, h / 2, (qz * size) / 4, { parent: g });
      makeSolid(part);
    }
    for (let i = 0; i < 9; i++) {
      const sz = 0.7 + rand() * 1.1;
      const block = add(boxGeometry(sz * 1.4, sz * 0.8, sz), mat.wall, 3 + rand() * 5, sz * 0.3, 2 + rand() * 5, { parent: g });
      block.rotation.set((rand() - 0.5) * 0.5, rand() * 3, (rand() - 0.5) * 0.5);
      makeSolid(block, sz > 1.2);
    }
  }

  // Santa Maria del Mar on the skyline to the south-west: a high plain nave
  // between two slender eight-sided towers, shaped after the museum model.
  {
    const towerMat = surfaceMaterial(surf.wall, { color: 0xcabca0, repeat: [5, 12] });
    const g = placed(-34, 44, 0.5);
    add(boxGeometry(16, 27, 40, 5), mat.wall, 0, 13.5, -22, { parent: g });
    for (const side of [-1, 1]) {
      octagon(g, 2.1, 40, side * 9.5, 20, 0, towerMat);
      octagon(g, 2.3, 0.5, side * 9.5, 40.2, 0, towerMat);
      octagon(g, 1.6, 7, side * 9.5, 44, 0, towerMat);
      octagon(g, 1.8, 0.4, side * 9.5, 47.6, 0, towerMat);
      octagon(g, 1.1, 3, side * 9.5, 49.3, 0, towerMat);
    }
  }

  // Invisible limits so the hero cannot wander off into the fog beyond the wall.
  colliders.push({ minX: -60, maxX: 60, minZ: wallZ - 16, maxZ: wallZ - 12 });
  colliders.push({ minX: -gap - 12, maxX: -gap - 8, minZ: wallZ - 14, maxZ: wallZ });
  colliders.push({ minX: gap + 8, maxX: gap + 12, minZ: wallZ - 14, maxZ: wallZ });

  // --- Light ---------------------------------------------------------------
  scene.add(new THREE.HemisphereLight(0x7d93bd, 0x2a2018, a.skyLight));
  const dawn = new THREE.DirectionalLight(0xb4c8ee, a.dawnLight);
  dawn.position.set(-20, 18, -30); // low, from beyond the wall
  dawn.castShadow = true;
  dawn.shadow.mapSize.set(2048, 2048);
  const s = 30;
  Object.assign(dawn.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 100 });
  dawn.shadow.bias = -0.0006;
  dawn.shadow.normalBias = 0.05;
  scene.add(dawn);

  // --- Fires ---------------------------------------------------------------
  const fires = [
    createFire(scene, new THREE.Vector3(gap - 4, 0, wallZ + 6), 1.3, true, mat.wood, rand),
    createFire(scene, new THREE.Vector3(-a.width / 2 + 2.6, 0, wallZ + 13), 0.9, false, mat.wood, rand),
  ];

  return {
    colliders,
    occluders,
    heroStart: new THREE.Vector3(0, 0, a.depth / 2 - 7),
    update(dt, time) {
      for (const fire of fires) fire.update(dt, time);
    },
  };
}

// A dome painted with a pre-dawn gradient: paler at the horizon, dark overhead.
function addSky(scene) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(200, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x0a111c) },
        horizon: { value: new THREE.Color(0x56708f) },
        glow: { value: new THREE.Color(0xc07a50) },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        varying vec3 vDir; uniform vec3 top; uniform vec3 horizon; uniform vec3 glow;
        void main(){
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 c = mix(horizon, top, pow(h, 0.45));
          // a faint warm band low in the sky beyond the wall, where the sun will rise
          float east = clamp(-vDir.z, 0.0, 1.0);
          c += glow * pow(east, 3.0) * pow(1.0 - h, 6.0) * 0.6;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);
}

// A burning pile of timber: flames, rising embers and a flickering warm light.
function createFire(scene, position, size, castShadow, woodMat, rand) {
  const c = config.fire;
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);

  for (let i = 0; i < 6; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.4 * size, 0.2, 0.2), woodMat);
    beam.position.set((rand() - 0.5) * 0.6, 0.15 + i * 0.09, (rand() - 0.5) * 0.6);
    beam.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI, (rand() - 0.5) * 0.3);
    beam.castShadow = true;
    group.add(beam);
  }

  const flames = [];
  const colors = [0xff5a14, 0xff8a22, 0xffc452];
  for (let i = 0; i < 5; i++) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.34 * size * (1 - i * 0.12), 1.5 * size * (1 - i * 0.1), 7, 1, true),
      new THREE.MeshBasicMaterial({
        color: colors[i % 3], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false, side: THREE.DoubleSide,
      }),
    );
    flame.position.set((rand() - 0.5) * 0.7 * size, 0.8 * size, (rand() - 0.5) * 0.7 * size);
    flame.userData = { phase: rand() * 10, baseY: flame.position.y };
    group.add(flame);
    flames.push(flame);
  }

  const light = new THREE.PointLight(c.color, c.intensity * size, c.reach, 1.6);
  light.position.set(0, 1.3 * size, 0);
  if (castShadow) {
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -0.004;
    light.shadow.camera.near = 0.3;
    light.shadow.camera.far = c.reach;
  }
  group.add(light);

  // Embers: small bright points that rise, drift and restart.
  const count = 50;
  const positions = new Float32Array(count * 3);
  const ember = [];
  for (let i = 0; i < count; i++) ember.push({ life: rand() * 3, speed: 0.8 + rand() * 1.4, dx: rand() - 0.5, dz: rand() - 0.5 });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xffa040, size: 0.07, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false,
  }));
  points.frustumCulled = false;
  group.add(points);

  return {
    update(dt, time) {
      const flicker = 0.8 + 0.12 * Math.sin(time * 11 + position.x) + 0.08 * Math.sin(time * 23.7 + position.z);
      light.intensity = c.intensity * size * flicker;
      for (const flame of flames) {
        const p = flame.userData.phase;
        flame.scale.set(1 + 0.2 * Math.sin(time * 9 + p), 1 + 0.3 * Math.sin(time * 13 + p * 2), 1 + 0.2 * Math.cos(time * 8 + p));
        flame.position.y = flame.userData.baseY + 0.08 * Math.sin(time * 15 + p);
        flame.rotation.y += dt * 2;
      }
      for (let i = 0; i < count; i++) {
        const e = ember[i];
        e.life += dt;
        if (e.life > 3) e.life = 0;
        positions[i * 3] = e.dx * (0.5 + e.life * 0.6) * size + Math.sin(time * 2 + i) * 0.1;
        positions[i * 3 + 1] = 0.4 + e.life * e.speed * 1.6;
        positions[i * 3 + 2] = e.dz * (0.5 + e.life * 0.6) * size;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
