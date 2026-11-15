import * as THREE from 'three';

// Surfaces painted by code onto small images, so nothing needs downloading.

function makeCanvas(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return { canvas, ctx: canvas.getContext('2d'), size };
}

function speckle(ctx, size, count, alpha, seedRand) {
  for (let i = 0; i < count; i++) {
    const v = Math.floor(seedRand() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    const s = 1 + seedRand() * 3;
    ctx.fillRect(seedRand() * size, seedRand() * size, s, s);
  }
}

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function finish(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Rows of cut stone blocks, for the city wall.
export function stoneTexture() {
  const { canvas, ctx, size } = makeCanvas();
  const rand = seeded(11);
  ctx.fillStyle = '#3a3630';
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -40 : 0;
    while (x < size) {
      const w = 70 + rand() * 70;
      const shade = 95 + rand() * 50;
      ctx.fillStyle = `rgb(${shade + 3},${shade + 2},${shade - 3})`;
      ctx.fillRect(x + 2, r * rowH + 2, w - 4, rowH - 4);
      x += w;
    }
  }
  speckle(ctx, size, 9000, 0.06, rand);
  return finish(canvas);
}

// Trodden earth and scattered cobbles, for the ground.
export function groundTexture() {
  const { canvas, ctx, size } = makeCanvas();
  const rand = seeded(23);
  ctx.fillStyle = '#5a5246';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const shade = 70 + rand() * 50;
    ctx.fillStyle = `rgba(${shade + 6},${shade},${shade - 8},0.55)`;
    ctx.beginPath();
    ctx.ellipse(rand() * size, rand() * size, 6 + rand() * 16, 5 + rand() * 12, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  speckle(ctx, size, 14000, 0.07, rand);
  return finish(canvas);
}

// Stained plaster, for house fronts.
export function plasterTexture() {
  const { canvas, ctx, size } = makeCanvas();
  const rand = seeded(37);
  ctx.fillStyle = '#9a8e7a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 60; i++) {
    const shade = 90 + rand() * 60;
    ctx.fillStyle = `rgba(${shade},${shade - 6},${shade - 20},0.18)`;
    ctx.beginPath();
    ctx.ellipse(rand() * size, rand() * size, 30 + rand() * 80, 20 + rand() * 60, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rain streaks running down the wall.
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(40,34,28,0.12)';
    ctx.fillRect(rand() * size, 0, 2 + rand() * 6, size * (0.3 + rand() * 0.7));
  }
  speckle(ctx, size, 8000, 0.05, rand);
  return finish(canvas);
}

// A copy of a texture that repeats a given number of times across a surface.
export function tiled(texture, repeatX, repeatY) {
  const t = texture.clone();
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}
