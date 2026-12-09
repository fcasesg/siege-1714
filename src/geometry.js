// Small bits of flat (top-down) geometry shared by the hero and the soldiers.

// Where a level line (from x, z in direction dx, dz) enters and leaves a box, as
// distances along the line; null if it never meets it. `grow` widens the box.
// The answer is reused from call to call (read it straight away): making a new one
// for every test, hundreds of soldiers many times a frame, kept the browser busy clearing up.
const hit = { near: 0, far: 0 };
export function rayToBox(x, z, dx, dz, box, grow = 0) {
  let near = 0;
  let far = Infinity;
  const minX = box.minX - grow;
  const maxX = box.maxX + grow;
  if (Math.abs(dx) < 1e-6) {
    if (x < minX || x > maxX) return null;
  } else {
    const a = (minX - x) / dx;
    const b = (maxX - x) / dx;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  const minZ = box.minZ - grow;
  const maxZ = box.maxZ + grow;
  if (Math.abs(dz) < 1e-6) {
    if (z < minZ || z > maxZ) return null;
  } else {
    const a = (minZ - z) / dz;
    const b = (maxZ - z) / dz;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  if (near > far) return null;
  hit.near = near;
  hit.far = far;
  return hit;
}

// The solid boxes are sorted once into a grid of 4 m squares, so a man only tests
// the few boxes near him instead of all of them (there are hundreds of houses).
const CELL = 4;
const grids = new WeakMap();
function gridFor(colliders) {
  let g = grids.get(colliders);
  if (g && g.n === colliders.length) return g;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const b of colliders) {
    minX = Math.min(minX, b.minX);
    minZ = Math.min(minZ, b.minZ);
    maxX = Math.max(maxX, b.maxX);
    maxZ = Math.max(maxZ, b.maxZ);
  }
  const W = Math.max(1, Math.ceil((maxX - minX) / CELL));
  const H = Math.max(1, Math.ceil((maxZ - minZ) / CELL));
  const cells = Array.from({ length: W * H }, () => []);
  for (const b of colliders) {
    const i0 = Math.max(0, Math.floor((b.minX - minX) / CELL)), i1 = Math.min(W - 1, Math.floor((b.maxX - minX) / CELL));
    const j0 = Math.max(0, Math.floor((b.minZ - minZ) / CELL)), j1 = Math.min(H - 1, Math.floor((b.maxZ - minZ) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * W + i].push(b);
  }
  g = { n: colliders.length, minX, minZ, W, H, cells };
  grids.set(colliders, g);
  return g;
}
let stamp = 0;
// The boxes that may touch the area from (x0, z0) to (x1, z1), into `out`.
export function collidersIn(colliders, x0, z0, x1, z1, out) {
  out.length = 0;
  if (colliders.length < 24) {
    for (const b of colliders) out.push(b);
    return out;
  }
  const g = gridFor(colliders);
  stamp++;
  const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - g.minX) / CELL)), i1 = Math.min(g.W - 1, Math.floor((Math.max(x0, x1) - g.minX) / CELL));
  const j0 = Math.max(0, Math.floor((Math.min(z0, z1) - g.minZ) / CELL)), j1 = Math.min(g.H - 1, Math.floor((Math.max(z0, z1) - g.minZ) / CELL));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      for (const b of g.cells[j * g.W + i]) {
        if (b._stamp === stamp) continue;
        b._stamp = stamp;
        out.push(b);
      }
    }
  }
  return out;
}

// Is anything solid (a wall, a house, or low cover like a barricade) on the straight
// line between two men? Used so that no blade or bayonet reaches across cover.
const lineBoxes = [];
export function lineBlocked(ax, az, bx, bz, colliders) {
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return false;
  for (const box of collidersIn(colliders, ax, az, bx, bz, lineBoxes)) {
    if (box.heroOnly || box.stone) continue; // a loose stone on the ground stops feet, not blades
    const cut = rayToBox(ax, az, dx / length, dz / length, box);
    if (cut && cut.near < length) return true;
  }
  return false;
}
