// Small bits of flat (top-down) geometry shared by the hero and the soldiers.

// Where a level line (from x, z in direction dx, dz) enters and leaves a box, as
// distances along the line; null if it never meets it. `grow` widens the box.
export function rayToBox(x, z, dx, dz, box, grow = 0) {
  let near = 0;
  let far = Infinity;
  for (const [origin, dir, min, max] of [[x, dx, box.minX - grow, box.maxX + grow], [z, dz, box.minZ - grow, box.maxZ + grow]]) {
    if (Math.abs(dir) < 1e-6) {
      if (origin < min || origin > max) return null;
      continue;
    }
    const a = (min - origin) / dir;
    const b = (max - origin) / dir;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? { near, far } : null;
}

// Is anything solid (a wall, a house, or low cover like a barricade) on the straight
// line between two men? Used so that no blade or bayonet reaches across cover.
export function lineBlocked(ax, az, bx, bz, colliders) {
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return false;
  for (const box of colliders) {
    if (box.heroOnly || box.stone) continue; // a loose stone on the ground stops feet, not blades
    const cut = rayToBox(ax, az, dx / length, dz / length, box);
    if (cut && cut.near < length) return true;
  }
  return false;
}
