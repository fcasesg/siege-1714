import * as THREE from 'three';
import { config } from './config.js';
import { loadSurfaces, surfaceMaterial, boxGeometry } from './textures.js';
import { loadModel } from './models.js';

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

  // The buildings and wall pieces the owner made in Meshy. Loaded once, then copied.
  const HOUSES = ['house_artisan_a', 'house_artisan_b', 'house_merchant_a', 'house_merchant_b'];
  // Left out until regenerated: its mesh has folded black triangles across the front.
  const BROKEN = ['house_damaged_b'];
  const DAMAGED = ['house_damaged_a'];
  const WALLS = ['wall_intact_a', 'wall_intact_b'];
  const models = {};
  const PROPS = ['tower_sant_joan_ruin', 'rubble_slope', 'barricade', 'gabions', 'cannon'];
  await Promise.all([...HOUSES, ...DAMAGED, ...WALLS, ...PROPS].filter((n) => !BROKEN.includes(n)).map(async (name) => {
    models[name] = await loadModel(name);
  }));
  // The older house files (made with Meshy's low-detail setting) carry wrong
  // surface directions, which made doors and walls look glazed or folded. Lighting
  // each flat face by its true direction instead hides most of that.
  for (const name of ['house_artisan_a', 'house_artisan_b', 'house_damaged_a']) {
    models[name].traverse((o) => {
      if (!o.isMesh) return;
      o.material.flatShading = true;
      o.material.needsUpdate = true;
    });
  }
  // Size of a model as it comes in the file (they are all about 1 unit along their longest side).
  const sizeOf = (name) => models[name].userData.box.getSize(new THREE.Vector3());
  // A copy of a model, stretched to (sx, sy, sz), standing on the ground, centred
  // left to right, with its front face on the line z = 0 of whatever it is put in.
  function modelCopy(name, sx, sy, sz, parent) {
    const box = models[name].userData.box;
    const copy = models[name].clone();
    copy.scale.set(sx, sy, sz);
    copy.position.set((-(box.max.x + box.min.x) / 2) * sx, -box.min.y * sy, -box.max.z * sz);
    parent.add(copy);
    return copy;
  }
  // Stand a model on the ground at (x, z), centred on that spot. `size` is how
  // many metres its longest side should be. `mirror` flips it left to right.
  // Solid ones stop the hero (a box round the whole model) and the camera.
  function placeModel(name, x, z, size, { turn = 0, mirror = false, solid = true } = {}) {
    const box = models[name].userData.box;
    const dims = sizeOf(name);
    const k = size / Math.max(dims.x, dims.y, dims.z);
    const holder = new THREE.Group();
    holder.position.set(x, 0, z);
    holder.rotation.y = turn;
    scene.add(holder);
    const copy = models[name].clone();
    copy.scale.set(mirror ? -k : k, k, k);
    copy.position.set((-(box.max.x + box.min.x) / 2) * (mirror ? -k : k), -box.min.y * k, (-(box.max.z + box.min.z) / 2) * k);
    holder.add(copy);
    holder.updateWorldMatrix(true, true);
    copy.traverse((o) => {
      if (o.isMesh) occluders.push(o);
    });
    if (solid) {
      const b = new THREE.Box3().setFromObject(holder);
      colliders.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z });
    }
    return holder;
  }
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
    // An unseen block does the stopping; the wall you see is two model pieces end to end.
    const block = add(boxGeometry(wallLen, a.wallHeight, a.wallThickness), mat.wall, cx, a.wallHeight / 2, wallZ);
    block.visible = false;
    makeSolid(block);
    for (let i = 0; i < 2; i++) {
      const name = WALLS[(i + (side > 0 ? 1 : 0)) % 2];
      const size = sizeOf(name);
      const pieceLen = wallLen / 2;
      const k = pieceLen / size.x;
      const holder = new THREE.Group();
      holder.position.set(side * (gap + pieceLen * (i + 0.5)), 0, wallZ + a.wallThickness / 2);
      scene.add(holder);
      modelCopy(name, k, a.wallHeight / (size.y * 0.86), a.wallThickness / size.z, holder);
    }
  }

  // --- Houses ----------------------------------------------------------------
  // The owner's house models, placed in rows. Each faces "forward" (towards +z)
  // in its own holder, which is then turned and placed. An unseen block the same
  // size stops the hero and the camera.
  // Models come in different sizes, so each is scaled to stand the same height.
  const scaleFor = (name) => a.houseHeight / sizeOf(name).y;
  function house(x, z, turn, name, len) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    scene.add(g);
    const size = sizeOf(name);
    // A touch wider than its plot so neighbours overlap and no gap shows between them.
    // Some copies are mirrored left to right so repeats of a model look less alike.
    const flip = rand() < 0.5 ? -1 : 1;
    const k = scaleFor(name);
    // Ruined houses have ragged edges that leave a gap beside them, so they overlap more.
    const overlap = DAMAGED.includes(name) ? 1.14 : 1.05;
    modelCopy(name, (flip * len * overlap) / size.x, k, k, g);
    const h = size.y * k;
    const deep = size.z * k;
    const body = add(boxGeometry(len, h, deep), mat.dark, 0, h / 2, -deep / 2, { parent: g, cast: false });
    body.visible = false;
    makeSolid(body);
  }
  // Choose houses to fill a stretch of street, then widen or narrow them all
  // slightly so the row ends exactly where it should, with no gap.
  function row(length, damagedAtStart, first = null) {
    const list = [];
    let total = 0;
    let last = null;
    while (total < length - 2.5) {
      let name;
      const pool = list.length < damagedAtStart ? DAMAGED : HOUSES;
      do name = pick(pool); while (name === last && pool.length > 1);
      if (first && list.length === 0) name = first;
      last = name;
      const len = sizeOf(name).x * scaleFor(name);
      list.push({ name, len });
      total += len;
    }
    for (const item of list) item.len *= length / total;
    return list;
  }

  const sideStart = wallZ + a.wallThickness / 2 + 0.2;
  const backZ = a.depth / 2;
  for (const side of [-1, 1]) {
    let z = sideStart;
    // The houses nearest the wall took the bombardment.
    for (const { name, len } of row(backZ + 7 - sideStart, 1)) {
      house(side * (a.width / 2), z + len / 2, -side * (Math.PI / 2), name, len);
      z += len;
    }
  }
  // Back row, with a street between the houses.
  const street = 5;
  for (const side of [-1, 1]) {
    let x = street / 2;
    // The house on the street corner shows its side wall, so use one whose sides are clean.
    for (const { name, len } of row(a.width / 2 - x, 0, side < 0 ? 'house_merchant_a' : 'house_merchant_b')) {
      house(side * (x + len / 2), backZ, Math.PI, name, len);
      x += len;
    }
  }

  // A house closes the far end of the street, so it does not open onto empty sky.
  // Three of them side by side at their natural width, so none is stretched and
  // no sky shows past their edges from anywhere in the square.
  {
    const names = ['house_artisan_b', 'house_merchant_b', 'house_merchant_a'];
    const widths = names.map((n) => sizeOf(n).x * scaleFor(n));
    let x = -widths.reduce((sum, w) => sum + w, 0) / 2;
    names.forEach((n, i) => {
      house(x + widths[i] / 2, backZ + 13, Math.PI, n, widths[i]);
      x += widths[i];
    });
  }

  // Barricade across the street (the owner's model: cart, barrels and timber).
  colliders.push({ minX: -street / 2, maxX: street / 2, minZ: backZ - 1.4, maxZ: backZ + 2 });
  // One copy alone looks too neat, so a second, smaller one is thrown against it
  // at an angle, and both lean a little, as if piled up in a hurry.
  const pileA = placeModel('barricade', -0.3, backZ + 0.9, street + 1.4, { turn: 0.1, solid: false });
  pileA.rotation.z = 0.04;
  const pileB = placeModel('barricade', 0.9, backZ - 0.2, street * 0.75, { turn: -0.45, mirror: true, solid: false });
  pileB.rotation.x = -0.12;
  pileB.rotation.z = -0.07;
  pileB.position.y = -0.12;

  // Helpers for larger structures.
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

  // --- The Bretxa Reial ---------------------------------------------------------
  // The main breach, in the stretch of wall between the Santa Clara and Portal Nou
  // bastions. The bombardment brought down the wall and the tower of Sant Joan.
  // What is left of the tower of Sant Joan stands at the west edge of the gap,
  // its collapsed side towards the breach; the same ruin, smaller and turned the
  // other way, closes the east edge. Slopes of fallen stone lie either side of
  // the way through.
  const ruin = sizeOf('tower_sant_joan_ruin');
  for (const [side, size] of [[-1, 17], [1, 13]]) {
    const cx = side * (gap + size * 0.28);
    placeModel('tower_sant_joan_ruin', cx, wallZ, size, { mirror: side < 0, solid: false });
    // Only the standing half blocks the way; the fallen stone at its foot can be walked over.
    const deep = (ruin.z / ruin.x) * size;
    colliders.push({
      minX: Math.min(cx, cx + (side * size) / 2), maxX: Math.max(cx, cx + (side * size) / 2),
      minZ: wallZ - deep / 2, maxZ: wallZ + deep / 2,
    });
  }
  for (const side of [-1, 1]) {
    placeModel('rubble_slope', side * 6.2, wallZ + 2.5, 10, { mirror: side > 0, solid: false });
  }

  // The defenders' gun position, facing the breach: a cannon behind wicker gabions.
  placeModel('gabions', 6.5, wallZ + 17, 3.4);
  placeModel('gabions', 2.9, wallZ + 17.3, 3.4, { turn: 0.12 });
  placeModel('cannon', 4.7, wallZ + 19.6, 2.8, { turn: -Math.PI / 2 }); // muzzle towards the breach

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
