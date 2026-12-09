// Finding the way through the streets. The town is laid out on a grid of half-metre
// cells; a cell is open if a soldier can stand in it (clear of houses, walls and the
// barricades). From any target, a flood across the open cells gives each cell its
// walking distance to that target; a man finds his way by stepping downhill.
// - a fixed field, to the square: for militia coming up from the streets
// - a live field, to the hero, refreshed a few times a second: for Bourbons chasing him
import { config } from './config.js';

const CELL = 0.5;

export function createNav(colliders, bounds, radius = 0.45) {
  const { minX, maxX, minZ, maxZ } = bounds;
  const W = Math.ceil((maxX - minX) / CELL);
  const H = Math.ceil((maxZ - minZ) / CELL);
  const open = new Uint8Array(W * H);
  const cx = (i) => minX + (i + 0.5) * CELL;
  const cz = (j) => minZ + (j + 0.5) * CELL;
  const solid = colliders.filter((b) => !b.heroOnly && !b.stone);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = cx(i);
      const z = cz(j);
      let free = true;
      for (const b of solid) {
        if (x > b.minX - radius && x < b.maxX + radius && z > b.minZ - radius && z < b.maxZ + radius) {
          free = false;
          break;
        }
      }
      open[j * W + i] = free ? 1 : 0;
    }
  }
  const cellOf = (x, z) => {
    const i = Math.floor((x - minX) / CELL);
    const j = Math.floor((z - minZ) / CELL);
    if (i < 0 || j < 0 || i >= W || j >= H) return -1;
    return j * W + i;
  };
  // The nearest open cell to a spot (a man pressed against a wall may stand in a closed one).
  const nearestOpen = (x, z) => {
    const k = cellOf(x, z);
    if (k < 0) return -1;
    if (open[k]) return k;
    const i0 = k % W;
    const j0 = (k - i0) / W;
    for (let r = 1; r < 6; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          const i = i0 + di;
          const j = j0 + dj;
          if (i < 0 || j < 0 || i >= W || j >= H) continue;
          if (open[j * W + i]) return j * W + i;
        }
      }
    }
    return -1;
  };

  const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  // A breadth-first flood from the target: each cell gets how many steps it is from it
  // (diagonal steps allowed, never cutting a corner past a wall). One pass, a few ms.
  const queue = new Int32Array(W * H);
  function flood(dist, x, z) {
    dist.fill(Infinity);
    const start = nearestOpen(x, z);
    if (start < 0) return;
    dist[start] = 0;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    while (head < tail) {
      const k = queue[head++];
      const i = k % W;
      const d = dist[k] + 1;
      const right = i < W - 1;
      const left = i > 0;
      const up = k >= W;
      const down = k < W * (H - 1);
      // Straight steps.
      const e = right && open[k + 1];
      const w = left && open[k - 1];
      const n = up && open[k - W];
      const s = down && open[k + W];
      if (e && dist[k + 1] > d) { dist[k + 1] = d; queue[tail++] = k + 1; }
      if (w && dist[k - 1] > d) { dist[k - 1] = d; queue[tail++] = k - 1; }
      if (n && dist[k - W] > d) { dist[k - W] = d; queue[tail++] = k - W; }
      if (s && dist[k + W] > d) { dist[k + W] = d; queue[tail++] = k + W; }
      // Diagonal steps, only where both straight neighbours are open (no cutting corners).
      if (e && n && open[k - W + 1] && dist[k - W + 1] > d) { dist[k - W + 1] = d; queue[tail++] = k - W + 1; }
      if (e && s && open[k + W + 1] && dist[k + W + 1] > d) { dist[k + W + 1] = d; queue[tail++] = k + W + 1; }
      if (w && n && open[k - W - 1] && dist[k - W - 1] > d) { dist[k - W - 1] = d; queue[tail++] = k - W - 1; }
      if (w && s && open[k + W - 1] && dist[k + W - 1] > d) { dist[k + W - 1] = d; queue[tail++] = k + W - 1; }
    }
  }

  function makeField() {
    const dist = new Float32Array(W * H);
    return {
      dist,
      // Walking distance from a spot to the target, in metres (Infinity if no way).
      distance(x, z) {
        const k = nearestOpen(x, z);
        return k < 0 ? Infinity : dist[k] * CELL;
      },
      // Which way to head from a spot to get closer: towards the lowest cell a few
      // steps ahead, so the path is smooth. Null if there is no way.
      heading(x, z) {
        let k = nearestOpen(x, z);
        if (k < 0 || dist[k] === Infinity) return null;
        for (let n = 0; n < 4; n++) {
          const i = k % W;
          const j = (k - i) / W;
          let best = k;
          for (const [di, dj] of STEPS) {
            const a = i + di;
            const b = j + dj;
            if (a < 0 || b < 0 || a >= W || b >= H) continue;
            const m = b * W + a;
            if (dist[m] < dist[best]) best = m;
          }
          if (best === k) break;
          k = best;
        }
        const i = k % W;
        const j = (k - i) / W;
        const dx = cx(i) - x;
        const dz = cz(j) - z;
        if (Math.hypot(dx, dz) < 1e-3) return null;
        return Math.atan2(-dx, -dz); // the soldiers' heading: 0 faces -z
      },
    };
  }

  return {
    isOpen: (x, z) => {
      const k = cellOf(x, z);
      return k >= 0 && open[k] === 1;
    },
    // A field towards a fixed spot, worked out once.
    fixed(x, z) {
      const f = makeField();
      flood(f.dist, x, z);
      return f;
    },
    // A field towards a moving spot, refreshed every `every` seconds.
    live(every = config.nav.refresh) {
      const f = makeField();
      let wait = 0;
      f.update = (dt, x, z) => {
        wait -= dt;
        if (wait > 0) return;
        wait = every;
        flood(f.dist, x, z);
      };
      return f;
    },
  };
}
