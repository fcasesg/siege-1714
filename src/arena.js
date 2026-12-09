import * as THREE from 'three';
import { config } from './config.js';
import { loadSurfaces, surfaceMaterial, boxGeometry } from './textures.js';
import { loadModel } from './models.js';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';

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
  const PROPS = ['santa_maria_del_mar', 'wall_broken_end', 'rubble_slope', 'barricade', 'gabions', 'cannon'];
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
  // Lighter copies of the houses, for the rows behind the edges of the quarter: they are
  // only ever glimpsed far off through a crack, so a sixth of the triangles is plenty.
  const lightModels = {};
  await Promise.all([...HOUSES, ...DAMAGED].map(async (name) => {
    const copy = models[name].clone();
    copy.userData.box = models[name].userData.box;
    const meshes = [];
    copy.traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    for (const o of meshes) {
      const count = o.geometry.attributes.position.count;
      o.geometry = await new SimplifyModifier().modify(o.geometry, Math.floor(count * (1 - config.crowd.lightHouse)));
    }
    lightModels[name] = copy;
  }));
  // Size of a model as it comes in the file (they are all about 1 unit along their longest side).
  const sizeOf = (name) => models[name].userData.box.getSize(new THREE.Vector3());
  // A copy of a model, stretched to (sx, sy, sz), standing on the ground, centred
  // left to right, with its front face on the line z = 0 of whatever it is put in.
  function modelCopy(name, sx, sy, sz, parent, light = false) {
    const box = models[name].userData.box;
    const copy = (light ? lightModels : models)[name].clone();
    copy.scale.set(sx, sy, sz);
    copy.position.set((-(box.max.x + box.min.x) / 2) * sx, -box.min.y * sy, -box.max.z * sz);
    parent.add(copy);
    return copy;
  }
  // Stand a model on the ground at (x, z), centred on that spot. `size` is how
  // many metres its longest side should be. `mirror` flips it left to right.
  // Solid ones stop the hero (a box round the whole model) and the camera.
  function placeModel(name, x, z, size, { turn = 0, mirror = false, solid = true, squeeze = 1, squeezeZ = 1 } = {}) {
    const box = models[name].userData.box;
    const dims = sizeOf(name);
    const k = size / Math.max(dims.x, dims.y, dims.z);
    const holder = new THREE.Group();
    holder.position.set(x, 0, z);
    holder.rotation.y = turn;
    scene.add(holder);
    const copy = models[name].clone();
    const kx = (mirror ? -k : k) * squeeze; // squeeze < 1 makes it narrower without making it lower
    const kz = k * squeezeZ; // squeezeZ < 1 makes it shallower front to back
    copy.scale.set(kx, k, kz);
    copy.position.set((-(box.max.x + box.min.x) / 2) * kx, -box.min.y * k, (-(box.max.z + box.min.z) / 2) * kz);
    holder.add(copy);
    holder.updateWorldMatrix(true, true);
    copy.traverse((o) => {
      if (o.isMesh) occluders.push(o);
    });
    if (solid) {
      const b = new THREE.Box3().setFromObject(holder);
      // `low` marks cover a man can be shot over unless he crouches behind it.
      colliders.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z, low: true });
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

  // Draws nothing you can see, but still casts a shadow.
  const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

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
  const wallStart = gap + a.brokenEnd; // where the standing wall begins; the crumbled ends fill the rest
  const wallLen = 44;
  const innerWalls = []; // the two wall pieces either side of the breach
  for (const side of [-1, 1]) {
    const cx = side * (wallStart + wallLen / 2);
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
      holder.position.set(side * (wallStart + pieceLen * (i + 0.5)), 0, wallZ + a.wallThickness / 2);
      scene.add(holder);
      if (i === 0) innerWalls.push(holder);
      modelCopy(name, k, a.wallHeight / (size.y * 0.86), a.wallThickness / size.z, holder);
    }
  }

  // --- Houses ----------------------------------------------------------------
  // The owner's house models, placed in rows. Each faces "forward" (towards +z)
  // in its own holder, which is then turned and placed. An unseen block the same
  // size stops the hero and the camera.
  // Models come in different sizes, so each is scaled to stand the same height.
  const scaleFor = (name) => a.houseHeight / sizeOf(name).y;
  function house(x, z, turn, name, len, light = false) {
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
    const copy = modelCopy(name, (flip * len * overlap) / size.x, k, k, g, light);
    // The detailed house throws no shadow itself: drawing all its triangles a second
    // time for the shadow halved the frame rate. The plain block below casts it instead.
    copy.traverse((o) => {
      if (o.isMesh) o.castShadow = false;
    });
    const h = size.y * k;
    const deep = size.z * k;
    // An unseen block: it stops the hero and the camera, and casts the house's shadow.
    const body = add(boxGeometry(len, h, deep), shadowOnly, 0, h / 2, -deep / 2, { parent: g, receive: false });
    makeSolid(body);
  }
  // Choose houses to fill a stretch of street, then widen or narrow them all
  // slightly so the row ends exactly where it should, with no gap.
  function row(length, damagedAtStart, first = null, houses = HOUSES) {
    const list = [];
    let total = 0;
    let last = null;
    while (total < length - 2.5) {
      let name;
      const pool = list.length < damagedAtStart ? DAMAGED : houses;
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
  // On the left, a street opens off the square towards Santa Maria del Mar: the side
  // row (and the row behind it) breaks between these two lines.
  const churchStreet = { from: 3.5, to: 8.5 };
  const spots = []; // out-of-the-way places in the streets where militia reinforcements may appear
  const sideRow = (side, from, to, damaged) => {
    let z = from;
    for (const { name, len } of row(to - from, damaged)) {
      house(side * (a.width / 2), z + len / 2, -side * (Math.PI / 2), name, len);
      z += len;
    }
  };
  // The houses nearest the wall took the bombardment.
  sideRow(1, sideStart, backZ + 7, 1);
  sideRow(-1, sideStart, churchStreet.from, 1);
  sideRow(-1, churchStreet.to, backZ + 7, 0);
  // Back row, with a street between the houses.
  const street = 5;
  for (const side of [-1, 1]) {
    let x = street / 2;
    // The house on the street corner shows its side wall, so use one whose sides are clean.
    // The row runs on past the corner, behind the side row, so the crack where the two
    // rows meet shows a house wall instead of sky.
    for (const { name, len } of row(a.width / 2 + 6 - x, 0, side < 0 ? 'house_merchant_a' : 'house_merchant_b')) {
      house(side * (x + len / 2), backZ, Math.PI, name, len);
      x += len;
    }
  }

  // --- The streets behind ------------------------------------------------------
  // The square is one opening in a whole quarter of houses. Behind every row there is
  // a lane and another row facing it, so any gap between houses shows more houses,
  // never sky.
  const deepOf = (n) => sizeOf(n).z * scaleFor(n);
  const deepest = Math.max(...[...HOUSES, ...DAMAGED].map(deepOf));
  const lane = 4.5;
  const crossZ = backZ + deepest + 0.5; // a lane running across, behind the back row
  const far = backZ + 48; // the street runs on into the fog
  const sideFar = a.width / 2 + deepest + lane; // the fronts of the rows behind the side rows
  // A run of houses along a line, filling it from `from` to `to`.
  function run(from, to, place, houses = HOUSES) {
    if (to - from < 3) return;
    let t = from;
    for (const { name, len } of row(to - from, 0, null, houses)) {
      place(t + len / 2, name, len);
      t += len;
    }
  }
  const cornerDeep = Math.max(...['house_merchant_a', 'house_merchant_b'].map(deepOf));
  for (const side of [-1, 1]) {
    const faceIn = -side * (Math.PI / 2);
    // The street behind the barricade: houses on both sides, with a gap where the lane
    // crosses it, then on into the fog.
    run(backZ + cornerDeep - 0.5, crossZ, (z, n, len) => house(side * (street / 2), z, faceIn, n, len), HOUSES);
    run(crossZ + lane, far, (z, n, len) => house(side * (street / 2), z, faceIn, n, len));
    // The far side of the lane across: houses facing back towards the square.
    run(street / 2 + deepest, sideFar, (x, n, len) => house(side * x, crossZ + lane, Math.PI, n, len));
    // Behind each side row: a lane, and a row facing it, from the city wall to past the lane across.
    const outer = (z, n, len) => house(side * sideFar, z, faceIn, n, len);
    if (side > 0) run(sideStart, crossZ + lane + deepest, outer);
    else {
      run(sideStart, churchStreet.from, outer);
      run(churchStreet.to, crossZ + lane + deepest, outer);
    }
  }
  for (const side of [-1, 1]) {
    spots.push(
      new THREE.Vector3(side * (sideFar - lane / 2), 0, -4), // the lanes behind the side rows
      new THREE.Vector3(side * (sideFar - 2), 0, crossZ + lane / 2), // the ends of the lane across
    );
  }
  spots.push(new THREE.Vector3(0, 0, far - 6)); // far down the street behind the barricade

  // A house closes the street far off in the fog, so it does not end in empty sky.
  {
    const names = ['house_merchant_a', 'house_artisan_b', 'house_merchant_b'];
    const widths = names.map((n) => sizeOf(n).x * scaleFor(n));
    let x = -widths.reduce((sum, w) => sum + w, 0) / 2;
    names.forEach((n, i) => {
      house(x + widths[i] / 2, far, Math.PI, n, widths[i] * 1.06);
      x += widths[i];
    });
    // A second row behind, staggered, so a crack between two of them shows another house.
    const back = ['house_artisan_a', 'house_merchant_b', 'house_artisan_b', 'house_merchant_a'];
    const bw = back.map((n) => sizeOf(n).x * scaleFor(n));
    let bx = -bw.reduce((sum, w) => sum + w, 0) / 2 + bw[0] / 3;
    back.forEach((n, i) => {
      house(bx + bw[i] / 2, far + deepest + 0.5, Math.PI, n, bw[i] * 1.06);
      bx += bw[i];
    });
  }

  // Barricade across the street (the owner's model: cart, barrels and timber).
  // A narrow way is left open against the right-hand houses, so the militia can come up
  // from the street behind: it stops only the hero (soldiers ignore hero-only walls).
  const passage = { minX: street / 2 - 1.3, maxX: street / 2 };
  // One copy alone looks too neat, so a second, smaller one is thrown against it
  // at an angle, and both lean a little, as if piled up in a hurry.
  const pileA = placeModel('barricade', -0.85, backZ + 0.9, street - 0.2, { turn: 0.1, solid: false });
  pileA.rotation.z = 0.04;
  const pileB = placeModel('barricade', -0.6, backZ - 0.2, street * 0.6, { turn: -0.45, mirror: true, solid: false });
  pileB.rotation.x = -0.12;
  pileB.rotation.z = -0.07;
  pileB.position.y = -0.12;
  // Solid from just inside the front of the actual pile (measured from its shape, not a
  // box round the whole model), so he can walk right up to the timber.
  const front = (...piles) => {
    const b = new THREE.Box3();
    for (const p of piles) {
      p.updateWorldMatrix(true, true);
      b.union(new THREE.Box3().setFromObject(p, true));
    }
    return b;
  };
  {
    const b = front(pileA, pileB);
    const minZ = b.min.z + a.barricadeInset;
    colliders.push({ minX: -street / 2, maxX: passage.minX, minZ, maxZ: b.max.z, low: true });
    // He can go through the gap and explore the streets behind; the edges of the quarter
    // are closed further down (see 'The edges of the quarter').
  }

  // A second barricade across the mouth of the street to Santa Maria.
  {
    const mid = (churchStreet.from + churchStreet.to) / 2;
    const w = churchStreet.to - churchStreet.from;
    const x = -a.width / 2 - 0.6;
    // A narrow way left open at the far end, for the militia, as in the back barricade.
    const open = churchStreet.to - 1.3;
    const pile = placeModel('barricade', x, (churchStreet.from + open) / 2, open - churchStreet.from + 0.6, { turn: Math.PI / 2 + 0.08, mirror: true, solid: false });
    pile.rotation.x = 0.04;
    const pile2 = placeModel('barricade', x + 1.0, mid - 1.2, w * 0.55, { turn: Math.PI / 2 - 0.5, solid: false });
    pile2.rotation.z = -0.1;
    pile2.position.y = -0.12;
    const b = front(pile, pile2);
    colliders.push({ minX: b.min.x, maxX: b.max.x - a.barricadeInset, minZ: churchStreet.from, maxZ: open, low: true });
  }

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
  // A breach is not a clean slot: the wall crumbles down on both sides into heaps
  // of fallen stone, leaving a V-shaped gap with a narrow way over the rubble.
  const ruins = []; // everything the mine leaves behind: shown once the wall has been blown in
  const wayThrough = a.breachPath / 2; // half the width of the clear ground between the fallen stone
  const endWidth = wallStart + 1 - wayThrough; // each crumbled end reaches from the way through to just inside the standing wall
  const blockEnd = (side, holder) => {
    // Solid from the way through outwards, as deep as the fallen stone reaches.
    const b = new THREE.Box3().setFromObject(holder);
    const deep = Math.min(b.max.z - b.min.z, a.wallThickness + 4);
    colliders.push({
      minX: side < 0 ? -wallStart - 1 : wayThrough, maxX: side < 0 ? -wayThrough : wallStart + 1,
      minZ: wallZ - deep / 2, maxZ: wallZ + deep / 2,
    });
    holder.traverse((o) => {
      if (o.isMesh) occluders.push(o);
    });
  };
  // Each side: the wall broken off, stepping down into its own rubble, which
  // spills into the square. The two sides differ a little so they do not mirror exactly.
  for (const [side, height, sink] of [[-1, a.brokenEndHeight * 1.1, 1.2], [1, a.brokenEndHeight, 1.5]]) {
    const dims = sizeOf('wall_broken_end');
    const k = height / dims.y;
    const squeeze = endWidth / (dims.x * k);
    const squeezeZ = (a.wallThickness + 7) / (dims.z * k);
    const end = placeModel('wall_broken_end', side * (wayThrough + endWidth / 2), wallZ + sink, k * Math.max(dims.x, dims.y, dims.z),
      { mirror: side > 0, solid: false, squeeze, squeezeZ });
    blockEnd(side, end);
    ruins.push(end);
    // The model is only finished on its front, so a second copy, turned to face out,
    // gives the outside of the breach its own crumbled face and fallen stone.
    const outer = placeModel('wall_broken_end', side * (wayThrough + endWidth / 2), wallZ - sink - 1.2, k * Math.max(dims.x, dims.y, dims.z),
      { mirror: side < 0, turn: Math.PI, solid: false, squeeze, squeezeZ });
    ruins.push(outer);
    // The fallen stone spills further than the wall's own block, into the square and
    // out of it: solid too (all but its thin toe), leaving only the way through clear.
    const inner = new THREE.Box3().setFromObject(end);
    const out = new THREE.Box3().setFromObject(outer);
    colliders.push({
      minX: side < 0 ? -wallStart - 1 : wayThrough, maxX: side < 0 ? -wayThrough : wallStart + 1,
      minZ: wallZ - (wallZ - out.min.z) * 0.8, maxZ: wallZ + (inner.max.z - wallZ) * 0.8,
      low: true,
    });
  }

  // Fallen stone heaped against the outside of the breach: the slope the attackers
  // climb to reach the gap. Each heap rises towards the wall, one either side of the way up.
  for (const side of [-1, 1]) {
    const heap = placeModel('rubble_slope', side * (wayThrough + 2.4), wallZ - a.wallThickness / 2 - 3.2, 7.5,
      { turn: Math.PI + side * 0.12, mirror: side > 0, solid: false });
    ruins.push(heap);
    // Solid as well (all but its thin toe), but never across the way up between the two heaps.
    const b = new THREE.Box3().setFromObject(heap);
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    const hx = ((b.max.x - b.min.x) / 2) * 0.8, hz = ((b.max.z - b.min.z) / 2) * 0.8;
    colliders.push({
      minX: side < 0 ? cx - hx : Math.max(cx - hx, wayThrough), maxX: side < 0 ? Math.min(cx + hx, -wayThrough) : cx + hx,
      minZ: cz - hz, maxZ: cz + hz, low: true,
    });
  }

  // A second barricade thrown up inside the square, facing the breach: cover to crouch behind.
  placeModel('barricade', -5, wallZ + 22, 5.5, { turn: 0.08 });

  // The defenders' gun position, facing the breach: a cannon behind wicker gabions.
  placeModel('gabions', 6.5, wallZ + 17, 3.4);
  placeModel('gabions', 2.9, wallZ + 17.3, 3.4, { turn: 0.12 });
  placeModel('cannon', 4.7, wallZ + 19.6, 2.8, { turn: -Math.PI / 2 }); // muzzle towards the breach

  // Santa Maria del Mar, as in the Born: the street off the left of the square comes out
  // into the church's own square, with its west front (the two towers) facing down the
  // street, and a street running along each side of it, lined with houses facing the church.
  {
    const mid = (churchStreet.from + churchStreet.to) / 2;
    const behind = -(sideFar + deepest); // the backs of the row behind the left side row
    const church = placeModel('santa_maria_del_mar', 0, mid, a.churchSize, { turn: a.churchTurn, solid: false });
    let b = new THREE.Box3().setFromObject(church);
    church.position.x += behind - a.churchSquare - b.max.x; // its front, a square's depth beyond the houses
    church.updateWorldMatrix(true, true);
    b = new THREE.Box3().setFromObject(church);
    church.traverse((o) => {
      if (o.isMesh) o.castShadow = false;
    });
    // The streets either side: houses facing the church across them, from the end of the
    // church back to the houses that close its square on the town side.
    const north = b.min.z - a.churchLane;
    const south = b.max.z + a.churchLane;
    run(b.min.x - 8, behind, (x, n, len) => house(x, north, 0, n, len));
    run(b.min.x - 8, behind, (x, n, len) => house(x, south, Math.PI, n, len));
    // The church is solid (its plan, roughly), and the far ends of its streets are closed.
    colliders.push({ minX: b.min.x + 1, maxX: b.max.x - 0.5, minZ: b.min.z + 1, maxZ: b.max.z - 1 });
    // The town side of the church square: a row of houses facing the church, with the
    // street from the main square coming through between them. (Without them, the backs of
    // the shallower houses behind left a gap you could see out of the town through.)
    const eastFace = (z, n, len) => house(behind, z, -Math.PI / 2, n, len);
    run(north, churchStreet.from, eastFace);
    run(churchStreet.to, south, eastFace);
    // Houses across the far end, behind the church, facing it: the streets end in a house front.
    run(north - deepest, south + deepest, (z, n, len) => house(b.min.x - 8, z, Math.PI / 2, n, len));
    // ...and a second row behind those, so a crack between two shows another house.
    run(north - deepest - 4, south + deepest + 4, (z, n, len) => house(b.min.x - 8 - deepest - 0.5, z, Math.PI / 2, n, len));
    // --- Behind the edges of the quarter ---
    // Wherever the hero's streets end at a row of houses, a lane and a second row stand
    // behind that row, so a crack between two houses shows another house, never sky.
    const back = deepest + lane; // from a row's fronts to the fronts of the row behind it
    const wide = b.min.x - 8 - 2 * deepest - 4; // past the far end of the church streets
    // Behind the houses along the church's north and south streets (north stops at the city wall).
    run(wide, -50, (x, n, len) => house(x, north - back, 0, n, len, true));
    run(wide, behind, (x, n, len) => house(x, south + back, Math.PI, n, len, true));
    for (const side of [-1, 1]) {
      // Behind the street beyond the barricade, from past the lane across to the far houses.
      run(crossZ + lane + deepest, far + 2 * deepest + 1, (z, n, len) => house(side * (street / 2 + back), z, -side * (Math.PI / 2), n, len, true));
      // Behind the far side of the lane across.
      run(street / 2 + back + deepest, sideFar + back, (x, n, len) => house(side * x, crossZ + lane + back, Math.PI, n, len, true));
    }
    // A row across the far end, closing the lanes behind the street beyond the barricade.
    run(-(sideFar + back + deepest), sideFar + back + deepest, (x, n, len) => house(x, far + 2 * deepest + 1, Math.PI, n, len, true));
    // Behind the outer row on the right (on the left, the church square is behind it).
    run(sideStart, crossZ + lane + back + deepest, (z, n, len) => house(sideFar + back, z, -Math.PI / 2, n, len, true));
    spots.push(
      new THREE.Vector3(behind - a.churchSquare / 2, 0, mid + 4), // the church square
      new THREE.Vector3(b.min.x + 6, 0, north + a.churchLane / 2 + 0.5), // the street along its north side
      new THREE.Vector3(b.min.x + 6, 0, south - a.churchLane / 2 - 0.5), // and its south side
    );
  }
  // The edges of the quarter: where the lanes behind the side rows reach the city wall,
  // an unseen line stops the hero (not the soldiers), so he cannot wander out of the town.
  for (const side of [-1, 1]) {
    const inner = a.width / 2, outer = sideFar + deepest + 2;
    colliders.push({ minX: side > 0 ? inner : -outer, maxX: side > 0 ? outer : -inner, minZ: wallZ - 3, maxZ: sideStart + 0.3, heroOnly: true });
  }

  // Beyond the wall: trampled, churned mud, and the besiegers' battery facing the breach.
  // Nearly flat close to the wall, where men walk; further out the plain rolls gently
  // and rises, so it does not end in a hard flat line against the sky.
  {
    const width = 220;
    const depth = 140;
    const geometry = new THREE.PlaneGeometry(width, depth, 110, 70);
    geometry.rotateX(-Math.PI / 2);
    const startZ = wallZ - a.wallThickness / 2 + 0.6; // the mud begins at the foot of the wall
    geometry.translate(0, 0, startZ - depth / 2);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const out = startZ - z; // metres out from the wall
      const swell = Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09) + 0.6 * Math.sin(x * 0.27 - z * 0.19) + 0.35 * Math.sin(x * 0.63 + z * 0.51);
      const near = Math.min(1, Math.max(0, (out - 22) / 25)); // flat out to the battery and the soldiers' start, then the ground may rise
      const far = Math.min(1, Math.max(0, (out - 40) / 60)); // the far plain swells a little, then meets the painted horizon
      p.setY(i, 0.02 + (0.08 + 0.14 * near) * (swell + 1.9) * near + far * 0.4);
    }
    geometry.computeVertexNormals();
    const earth = new THREE.Mesh(geometry, surfaceMaterial(surf.mud, { color: 0x9a8a76, relief: 1.5, repeat: [width / 4, depth / 4] }));
    earth.receiveShadow = true;
    scene.add(earth);
  }
  // The distant view: the owner's painted panorama of the plain, the Bourbon camp and
  // the sea, hung on a curved screen far out beyond the wall.
  await addPanorama(scene, wallZ);
  for (const x of [-9.5, -5.6, 5.6, 9.5]) placeModel('gabions', x, wallZ - 17, 3.4, { solid: false, turn: (rand() - 0.5) * 0.2 });
  for (const x of [-7.5, 7.5]) placeModel('cannon', x, wallZ - 19.5, 2.8, { solid: false, turn: Math.PI / 2 }); // muzzles towards the city

  // Invisible limits so the hero cannot wander off into the fog beyond the wall.
  // (These stop only him: soldiers and musket balls pass. He can come out through the
  // breach, but not as far as the besiegers' battery.)
  colliders.push({ minX: -60, maxX: 60, minZ: wallZ - 18, maxZ: wallZ - 14, heroOnly: true });
  colliders.push({ minX: -gap - 14, maxX: -gap - 10, minZ: wallZ - 16, maxZ: wallZ, heroOnly: true });
  colliders.push({ minX: gap + 10, maxX: gap + 14, minZ: wallZ - 16, maxZ: wallZ, heroOnly: true });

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
    createFire(scene, new THREE.Vector3(wallStart + 2, 0, wallZ + 8.5), 1.3, false, rand),
    createFire(scene, new THREE.Vector3(-a.width / 2 + 2.6, 0, wallZ + 13), 0.9, false, rand),
  ];

  // The wall as it stood before the mine went off: an unbroken stretch across the gap,
  // shown only for the opening moments.
  // Whole wall pieces at exactly the standing wall's scale run right across, from the
  // end of one outer piece to the other; the two inner pieces hide meanwhile. So the
  // only joins are the ordinary ones between wall pieces, and nothing is cut.
  const intact = new THREE.Group();
  {
    const pieceLen = wallLen / 2;
    const reach = wallStart + pieceLen; // where the outer pieces begin, either side
    const trim = [
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), reach),
      new THREE.Plane(new THREE.Vector3(1, 0, 0), reach),
    ];
    for (let i = -1; i <= 1; i++) {
      const name = WALLS[(i + 2) % 2];
      const size = sizeOf(name);
      const holder = new THREE.Group();
      holder.position.set(i * pieceLen, 0, wallZ + a.wallThickness / 2);
      intact.add(holder);
      const copy = modelCopy(name, pieceLen / size.x, a.wallHeight / (size.y * 0.86), a.wallThickness / size.z, holder);
      // The two end pieces reach past the outer pieces' ends; trim them there.
      copy.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.clippingPlanes = trim;
        o.material.clipShadows = true;
      });
    }
    intact.visible = false;
    scene.add(intact);
  }

  return {
    colliders,
    occluders,
    // Before the mine (false): the wall stands whole. After (true): the breach and its rubble.
    showBreach(open) {
      intact.visible = !open;
      for (const w of innerWalls) w.visible = open;
      for (const r of ruins) r.visible = open;
    },
    heroStart: new THREE.Vector3(0, 0, a.depth / 2 - 7),
    // Places deep in the streets where militia reinforcements may appear (when unseen).
    reinforcements: spots,
    breach: new THREE.Vector3(0, 0, wallZ), // the middle of the way in through the wall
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
          float east = clamp(dot(vDir, normalize(vec3(0.75, 0.0, -0.66))), 0.0, 1.0); // towards the sea, as in the panorama
          c += glow * pow(east, 3.0) * pow(1.0 - h, 6.0) * 0.6;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);
}

// A burning pile of timber: flames, rising embers and a flickering warm light.
// A fire: charred logs on a bed of embers, with flames and smoke made of many
// small soft puffs that rise, shrink and fade, plus the flickering light it casts.
// Its light casts no shadows: that needed the whole square drawn six more times
// every frame and cut the frame rate badly.
const puffVertex = `
  uniform float uScale;
  attribute float aSize;
  attribute vec4 aColor;
  varying vec4 vColor;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const puffFragment = `
  varying vec4 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float soft = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(vColor.rgb, vColor.a * soft * soft);
  }`;

function createPuffs(count, blending) {
  const geometry = new THREE.BufferGeometry();
  const position = new Float32Array(count * 3);
  const color = new Float32Array(count * 4);
  const size = new Float32Array(count);
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 4));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: puffVertex, fragmentShader: puffFragment, uniforms: { uScale: { value: 800 } },
    transparent: true, depthWrite: false, blending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, position, color, size, geometry, material };
}

function createFire(scene, position, size, castShadow, rand) {
  const c = config.fire;
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);

  // Charred logs, glowing faintly, lying across each other.
  const charred = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 1, emissive: 0x5a1a04, emissiveIntensity: 0.12 });
  for (let i = 0; i < 6; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.15 * size, 7), charred);
    log.position.set((rand() - 0.5) * 0.4 * size, 0.1 + i * 0.05, (rand() - 0.5) * 0.4 * size);
    log.rotation.set(Math.PI / 2 + (rand() - 0.5) * 0.35, 0, rand() * Math.PI);
    log.castShadow = true;
    group.add(log);
  }
  // The bed of embers under them.
  const bed = new THREE.Mesh(
    new THREE.CircleGeometry(0.55 * size, 16),
    new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0.55, fog: false, depthWrite: false }),
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = 0.04;
  group.add(bed);

  const flames = createPuffs(70, THREE.AdditiveBlending);
  const smoke = createPuffs(26, THREE.NormalBlending);
  smoke.points.renderOrder = 3;
  flames.points.renderOrder = 4;
  group.add(smoke.points, flames.points);
  const flame = [];
  for (let i = 0; i < 70; i++) flame.push({ life: rand(), span: 0.55 + rand() * 0.5, x: 0, z: 0, rise: 0, seed: rand() * 10 });
  const puff = [];
  for (let i = 0; i < 26; i++) puff.push({ life: rand(), span: 2.6 + rand() * 1.6, x: 0, z: 0, seed: rand() * 10 });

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
  const count = 40;
  const positions = new Float32Array(count * 3);
  const ember = [];
  for (let i = 0; i < count; i++) ember.push({ life: rand() * 3, speed: 0.8 + rand() * 1.4, dx: rand() - 0.5, dz: rand() - 0.5 });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xffa040, size: 0.05, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false,
  }));
  points.frustumCulled = false;
  group.add(points);

  return {
    update(dt, time) {
      const flicker = 0.8 + 0.12 * Math.sin(time * 11 + position.x) + 0.08 * Math.sin(time * 23.7 + position.z);
      light.intensity = c.intensity * size * flicker;
      bed.material.opacity = 0.4 + 0.2 * flicker;
      const scale = window.innerHeight * 0.96 * Math.min(window.devicePixelRatio, config.render.maxPixelRatio);
      flames.material.uniforms.uScale.value = scale;
      smoke.material.uniforms.uScale.value = scale;

      // Flames: born low and wide, they rise, draw together, shrink and cool from yellow to red.
      for (let i = 0; i < flame.length; i++) {
        const f = flame[i];
        f.life += dt / f.span;
        if (f.life >= 1) {
          f.life = 0;
          const r = Math.sqrt(Math.random()) * 0.38 * size;
          const angle = Math.random() * Math.PI * 2;
          f.x = Math.cos(angle) * r;
          f.z = Math.sin(angle) * r;
          f.rise = (1.5 + Math.random() * 1.3) * size;
        }
        const k = f.life;
        const draw = 1 - 0.75 * k; // drawn in towards the middle as it rises
        flames.position[i * 3] = f.x * draw + Math.sin(time * 6 + f.seed) * 0.05 * k;
        flames.position[i * 3 + 1] = 0.12 + f.rise * k * f.span;
        flames.position[i * 3 + 2] = f.z * draw + Math.cos(time * 5 + f.seed) * 0.05 * k;
        flames.size[i] = size * (0.3 + 0.55 * Math.sin(Math.PI * Math.min(1, k * 1.6) * 0.5)) * (1 - 0.7 * k);
        flames.color[i * 4] = 1;
        flames.color[i * 4 + 1] = 0.78 - 0.62 * k;
        flames.color[i * 4 + 2] = 0.32 * (1 - k) * (1 - k);
        flames.color[i * 4 + 3] = 0.42 * Math.sin(Math.PI * k);
      }
      // Smoke: dark puffs that leave the top of the flames, swell and drift downwind.
      for (let i = 0; i < puff.length; i++) {
        const p = puff[i];
        p.life += dt / p.span;
        if (p.life >= 1) {
          p.life = 0;
          p.x = (Math.random() - 0.5) * 0.3 * size;
          p.z = (Math.random() - 0.5) * 0.3 * size;
        }
        const k = p.life;
        smoke.position[i * 3] = p.x + k * 1.1 + Math.sin(time * 0.9 + p.seed) * 0.25 * k;
        smoke.position[i * 3 + 1] = 1.1 * size + k * 4.2;
        smoke.position[i * 3 + 2] = p.z + Math.cos(time * 0.7 + p.seed) * 0.25 * k;
        smoke.size[i] = size * (0.7 + 1.9 * k);
        smoke.color[i * 4] = 0.07;
        smoke.color[i * 4 + 1] = 0.065;
        smoke.color[i * 4 + 2] = 0.065;
        smoke.color[i * 4 + 3] = 0.3 * Math.min(1, k * 5) * (1 - k);
      }
      for (const set of [flames, smoke]) {
        set.geometry.attributes.position.needsUpdate = true;
        set.geometry.attributes.aColor.needsUpdate = true;
        set.geometry.attributes.aSize.needsUpdate = true;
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

// A painted panorama on the inside of a curved screen, centred on the breach and
// facing the city: the far plain, the enemy camp, hills and sea. Its lower part is
// the ground and stays solid; its sky fades out into the game's own sky.
async function addPanorama(scene, wallZ) {
  const c = config.panorama;
  const texture = await new THREE.TextureLoader().loadAsync('assets/textures/panorama.jpg');
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const arc = c.spread * c.radius; // the picture's width laid round the curve
  const height = arc * (texture.image.height / texture.image.width); // keeps the picture's proportions
  // Theta 0 points along +z; centre the screen on -z, out beyond the wall.
  const geometry = new THREE.CylinderGeometry(c.radius, c.radius, height, 64, 1, true, Math.PI - c.spread / 2, c.spread);
  const screen = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { map: { value: texture }, brightness: { value: c.brightness }, fadeFrom: { value: c.skyFadeFrom } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform float brightness; uniform float fadeFrom; varying vec2 vUv;
      void main(){
        // Seen from inside, the curve runs right to left, so read the picture the other way.
        vec4 t = texture2D(map, vec2(1.0 - vUv.x, vUv.y));
        // Fade the sky out above the horizon, and the two ends of the screen out at the sides.
        float a = 1.0 - smoothstep(fadeFrom, 1.0, vUv.y);
        float side = min(vUv.x, 1.0 - vUv.x);
        a *= smoothstep(0.0, 0.06, side);
        gl_FragColor = vec4(t.rgb * brightness, a);
        #include <colorspace_fragment>
      }`,
  }));
  // Place the painted horizon at about eye level.
  screen.position.set(0, c.horizonHeight - c.horizonInPicture * height + height / 2, wallZ);
  screen.renderOrder = 0;
  scene.add(screen);
}
