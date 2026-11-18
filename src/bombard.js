import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from './config.js';

// A soft round dot, for dust and the shadow of the falling ball.
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// The bombardment: every so often a heavy ball from the besiegers' guns lands in
// the square. A growing shadow on the ground shows where it will fall; then a
// burst of dust and stone, a scorched patch left behind, and anyone close is hurt,
// soldiers as well as the hero. It comes more often as the assault goes on.
// `colliders` is the game's list of solid things: a stone big enough to trip over
// is added to it when it comes to rest, so nobody walks through it.
export function createBombardment(scene, area, colliders = []) {
  const c = config.bombard;
  const dot = dotTexture();

  // The warning: the shadow of the ball, darkening and drawing in as it falls.
  const warning = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, map: dot, transparent: true, opacity: 0, depthWrite: false }),
  );
  warning.renderOrder = 3;
  scene.add(warning);

  // Dust and smoke: large soft puffs that billow out, rise and settle.
  const dust = [];
  for (let i = 0; i < 90; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0x5e554c, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(sprite);
    dust.push({ sprite, life: 0, span: 1, vx: 0, vy: 0, vz: 0, grow: 1, thick: 0.32, base: 0.6 });
  }
  // Stones thrown into the air. They come down, roll to a stop and stay where they
  // fall until the next stand. A lumpy, uneven rock shape in the wall's own sandstone,
  // each one stretched differently so no two look alike.
  // Corners are shared, so the surface stays whole and shades smoothly.
  const stoneGeometry = mergeVertices(new THREE.IcosahedronGeometry(1, 2).deleteAttribute('normal').deleteAttribute('uv'));
  {
    const p = stoneGeometry.attributes.position;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      // Knock the round shape about: broad lumps plus a few flat broken faces.
      const k = 0.78 + 0.16 * Math.sin(x * 3.1 + 1) * Math.cos(z * 2.7) + 0.1 * Math.sin(y * 5.3 + x * 2) + (x > 0.55 ? -(x - 0.55) * 0.6 : 0);
      p.setXYZ(i, x * k, y * k * 0.72, z * k);
      uv[i * 2] = (x + z) * 0.35 + 0.5;
      uv[i * 2 + 1] = y * 0.35 + 0.5;
    }
    stoneGeometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    stoneGeometry.computeVertexNormals();
  }
  // The wall's own pale sandstone (a darker stone photo rendered the rocks black in this light).
  const stoneTexture = new THREE.TextureLoader().load('/assets/textures/large_sandstone_blocks_01_diff.jpg');
  stoneTexture.colorSpace = THREE.SRGBColorSpace;
  const stoneMaterial = new THREE.MeshStandardMaterial({ map: stoneTexture, color: 0xe6d8c0, roughness: 0.95 });
  const MAX_STONES = 220;
  const stones = new THREE.InstancedMesh(stoneGeometry, stoneMaterial, MAX_STONES);
  stones.frustumCulled = false;
  stones.castShadow = false;
  stones.receiveShadow = true;
  scene.add(stones);
  const stone = [];
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX_STONES; i++) {
    stone.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, spin: 0, flying: false, used: false, sx: 1, sy: 1, sz: 1, box: null });
    stones.setMatrixAt(i, hidden);
  }
  // Scorched patches where shots have landed; they stay until the next stand.
  const scorches = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x0b0806, map: dot, transparent: true, opacity: 0.85, depthWrite: false }),
    24,
  );
  scorches.frustumCulled = false;
  scorches.renderOrder = 2;
  for (let i = 0; i < 24; i++) scorches.setMatrixAt(i, hidden);
  scene.add(scorches);
  let nextScorch = 0;
  // A flash of light on the square at the moment of impact (always present, so adding it never costs a pause).
  const light = new THREE.PointLight(0xffb070, 0, 22, 1.4);
  scene.add(light);
  let glow = 0;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);

  // A stone at rest: solid if it is big enough to stop a man. None may block the narrow
  // way through the breach: one that lands there is shifted to the side of it.
  function settle(s) {
    s.flying = false;
    const half = Math.max(s.sx, s.sz) * 0.8;
    if (half < c.solidStone) return;
    const inWay = Math.abs(s.x) < area.wayHalf + half && Math.abs(s.z - area.breachZ) < 5;
    if (inWay) s.x = Math.sign(s.x || 1) * (area.wayHalf + half + 0.05);
    s.box = { minX: s.x - half, maxX: s.x + half, minZ: s.z - half, maxZ: s.z + half, stone: true };
    colliders.push(s.box);
  }
  function unsettle(s) {
    if (!s.box) return;
    const i = colliders.indexOf(s.box);
    if (i >= 0) colliders.splice(i, 1);
    s.box = null;
  }

  let wait = c.firstAfter;
  let incoming = null; // { x, z, t } the shot in the air: where it lands and time left
  let nextDust = 0;
  let nextStone = 0;

  // Dust, stones and a flash, without the harm. `big` scales it up: 1 for a cannonball,
  // about 3 for the mine that brings the wall down.
  function burst(x, y, z, big = 1) {
    glow = big;
    light.position.set(x, y + 1.2, z);
    for (let n = 0; n < Math.round(16 * big * 1.4); n++) {
      const p = dust[nextDust];
      nextDust = (nextDust + 1) % dust.length;
      const a = Math.random() * Math.PI * 2;
      const out = (1 + Math.random() * 4) * Math.sqrt(big);
      // A big blast fills the whole width of the wall with dust, from the ground to the top.
      p.sprite.position.set(x + (Math.random() - 0.5) * big * 4.6, y * 0.2 + 0.3 + Math.random() * y * 2.6, z + (big > 1 ? big * 1.4 : 0) + (Math.random() - 0.5) * big * 2); // the mine's cloud rolls forward into the square, over the fallen stone
      p.base = big > 1 ? 4.5 + Math.random() * 3 : 0.6; // the mine's cloud is big from the first instant
      p.thick = big > 1 ? 0.95 : 0.32;
      p.sprite.material.color.setHex(big > 1 ? 0xa39582 : 0x5e554c); // the mine's dust is pale, lit by the blast and the fires
      p.vx = Math.cos(a) * out;
      p.vz = Math.sin(a) * out;
      p.vy = (1 + Math.random() * 3.5) * Math.sqrt(big);
      p.span = (3 + Math.random() * 3) * (big > 1 ? 1.6 : 1);
      p.life = p.span;
      p.grow = (2 + Math.random() * 2.5) * (big > 1 ? 2.6 : 1);
    }
    for (let n = 0; n < Math.round((big > 1 ? 34 : 12) * Math.sqrt(big)); n++) {
      const s = stone[nextStone];
      nextStone = (nextStone + 1) % stone.length;
      unsettle(s); // the oldest stone is taken up to be thrown again
      const a = Math.random() * Math.PI * 2;
      const out = (2 + Math.random() * 6) * Math.sqrt(big);
      // Small stones from a cannonball; from the mine, blocks of the wall itself.
      const size = big > 1 ? 0.12 + Math.random() * Math.random() * 0.45 : 0.04 + Math.random() * 0.1;
      Object.assign(s, {
        x: x + (Math.random() - 0.5) * big * 2, y: y + Math.random() * y * 2, z: z + (big > 1 ? Math.random() * 2 : 0),
        // The mine throws most of the wall forward, into the square.
        vx: Math.cos(a) * out, vz: big > 1 ? Math.abs(Math.sin(a)) * out * 0.9 : Math.sin(a) * out, vy: (3 + Math.random() * 6) * Math.sqrt(big),
        rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, spin: 4 + Math.random() * 8,
        flying: true, used: true,
        sx: size * (0.8 + Math.random() * 0.6), sy: size * (0.6 + Math.random() * 0.5), sz: size * (0.8 + Math.random() * 0.6),
      });
    }
  }

  function land(x, z, hero, soldiers, onImpact) {
    burst(x, 0, z);
    m.compose(v.set(x, 0.035, z), q.identity(), one.clone().set(c.radius * 1.3, 1, c.radius * 1.3));
    scorches.setMatrixAt(nextScorch, m);
    nextScorch = (nextScorch + 1) % 24;
    scorches.instanceMatrix.needsUpdate = true;

    // Anyone close is hurt: worst at the middle, nothing at the edge.
    const harm = (px, pz) => {
      const d = Math.hypot(px - x, pz - z);
      return d < c.radius ? 1 - d / c.radius : 0;
    };
    const heroHarm = harm(hero.position.x, hero.position.z);
    if (heroHarm > 0 && hero.takeHit) hero.takeHit(Math.round(c.heroDamage * (0.35 + 0.65 * heroHarm)), x, z);
    for (const s of soldiers) {
      if (!s.active || !s.alive) continue;
      const h = harm(s.position.x, s.position.z);
      if (h > 0) s.hit(Math.ceil(c.soldierDamage * (0.4 + 0.6 * h)), x, z, 1.5 * h);
    }
    if (onImpact) onImpact(x, z, Math.hypot(hero.position.x - x, hero.position.z - z));
  }

  return {
    burst,
    reset() {
      wait = c.firstAfter;
      incoming = null;
      warning.material.opacity = 0;
      for (let i = 0; i < 24; i++) scorches.setMatrixAt(i, hidden);
      scorches.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < MAX_STONES; i++) {
        unsettle(stone[i]);
        stone[i].used = false;
        stone[i].flying = false;
        stones.setMatrixAt(i, hidden);
      }
      stones.instanceMatrix.needsUpdate = true;
    },
    // time: how long the assault has lasted (shots come more often as it grows).
    update(dt, time, hero, soldiers, onImpact, firing = true) {
      // When the next shot comes.
      if (firing && !incoming && hero.alive) {
        wait -= dt;
        if (wait <= 0) {
          const k = Math.min(1, time / c.fastestBy);
          const gap = c.every[0] + (c.every[1] - c.every[0]) * k;
          wait = gap * (0.7 + Math.random() * 0.6);
          // Half the shots fall near the hero; the rest anywhere in the square.
          let x;
          let z;
          if (Math.random() < c.aimAtHero) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * c.nearHero;
            x = hero.position.x + Math.cos(a) * r;
            z = hero.position.z + Math.sin(a) * r;
          } else {
            x = area.minX + Math.random() * (area.maxX - area.minX);
            z = area.minZ + Math.random() * (area.maxZ - area.minZ);
          }
          x = Math.max(area.minX, Math.min(area.maxX, x));
          z = Math.max(area.minZ, Math.min(area.maxZ, z));
          incoming = { x, z, t: c.warning };
        }
      }
      if (incoming) {
        incoming.t -= dt;
        const k = 1 - incoming.t / c.warning; // 0 as it is fired, 1 as it lands
        warning.position.set(incoming.x, 0.04, incoming.z);
        warning.scale.setScalar(c.radius * (2.6 - 1.2 * k));
        warning.material.opacity = 0.15 + 0.6 * k * k;
        if (incoming.t <= 0) {
          land(incoming.x, incoming.z, hero, soldiers, onImpact);
          incoming = null;
          warning.material.opacity = 0;
        }
      }

      glow = Math.max(0, glow - dt * 5 * Math.max(1, glow));
      light.intensity = glow * 120;
      for (const p of dust) {
        if (p.life <= 0) continue;
        p.life -= dt;
        const age = 1 - p.life / p.span;
        const slow = Math.exp(-2.5 * dt);
        p.vx *= slow;
        p.vz *= slow;
        p.vy *= slow;
        p.sprite.position.x += p.vx * dt + 0.2 * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        p.sprite.scale.setScalar(p.base + p.grow * Math.sqrt(age) * 1.3);
        p.sprite.material.opacity = p.life <= 0 ? 0 : p.thick * Math.min(1, age * (p.base > 1 ? 300 : 14)) * (1 - age) * (1 - age * 0.5);
      }
      let moved = false;
      for (let i = 0; i < stone.length; i++) {
        const s = stone[i];
        if (!s.flying) continue;
        moved = true;
        s.vy -= 9.8 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        const rest = s.sy * 0.55; // resting on the ground, partly bedded in
        if (s.y < rest) {
          // It hits the ground: a short bounce, then it rolls and drags to a stop.
          s.y = rest;
          s.vy = Math.abs(s.vy) * 0.2;
          s.vx *= 0.55;
          s.vz *= 0.55;
          s.spin *= 0.5;
          if (Math.hypot(s.vx, s.vz) < 0.25 && s.vy < 0.4) settle(s); // still: it stays here
        }
        s.rx += s.spin * dt;
        s.rz += s.spin * 0.6 * dt;
        e.set(s.rx, s.ry, s.rz);
        m.compose(v.set(s.x, s.y, s.z), q.setFromEuler(e), one.clone().set(s.sx, s.sy, s.sz));
        stones.setMatrixAt(i, m);
      }
      if (moved) stones.instanceMatrix.needsUpdate = true;
    },
  };
}
