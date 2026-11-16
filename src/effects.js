import * as THREE from 'three';

// A small soft round dot, used for droplets in the air and stains on the ground.
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// Blood, kept restrained: a few small dark drops thrown along the line of the
// cut, which leave stains on the cobbles where they land. Fixed pools, reused.
export function createBlood(scene, max = 120, maxStains = 150) {
  const dot = dotTexture();

  const positions = new Float32Array(max * 3).fill(-100);
  const velocity = new Float32Array(max * 3);
  const life = new Float32Array(max);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0x3a0505, size: 0.028, sizeAttenuation: true, map: dot, transparent: true, alphaTest: 0.3 }),
  );
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;

  // Stains: flat dark dots lying on the ground. The oldest is reused when the pool is full.
  const stains = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x1c0303, map: dot, transparent: true, opacity: 0.8, depthWrite: false }),
    maxStains,
  );
  stains.frustumCulled = false;
  stains.renderOrder = 2;
  const m = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < maxStains; i++) stains.setMatrixAt(i, hidden);
  scene.add(stains);
  let nextStain = 0;

  function addStain(x, z) {
    const size = 0.03 + Math.random() * Math.random() * 0.14;
    m.makeScale(size * (0.7 + Math.random() * 0.9), 1, size);
    m.setPosition(x, 0.03, z);
    stains.setMatrixAt(nextStain, m);
    nextStain = (nextStain + 1) % maxStains;
    stains.instanceMatrix.needsUpdate = true;
  }

  return {
    // Throw drops from a point, along the direction (dirX, dirZ).
    burst(x, y, z, dirX, dirZ, count) {
      for (let n = 0; n < count; n++) {
        const i = next;
        next = (next + 1) % max;
        positions[i * 3] = x + (Math.random() - 0.5) * 0.1;
        positions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.25;
        positions[i * 3 + 2] = z + (Math.random() - 0.5) * 0.1;
        const speed = 1 + Math.random() * 2.2;
        velocity[i * 3] = dirX * speed + (Math.random() - 0.5) * 0.9;
        velocity[i * 3 + 1] = Math.random() * 1.6;
        velocity[i * 3 + 2] = dirZ * speed + (Math.random() - 0.5) * 0.9;
        life[i] = 1.5;
      }
    },
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        velocity[i * 3 + 1] -= 9.8 * dt;
        positions[i * 3] += velocity[i * 3] * dt;
        positions[i * 3 + 1] += velocity[i * 3 + 1] * dt;
        positions[i * 3 + 2] += velocity[i * 3 + 2] * dt;
        const landed = positions[i * 3 + 1] < 0.02;
        if (landed) addStain(positions[i * 3], positions[i * 3 + 2]);
        if (landed || life[i] <= 0) {
          life[i] = 0;
          positions[i * 3 + 1] = -100; // park it out of sight
        }
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

// Musket fire: a brief flash at the muzzle, a jet of powder smoke that hangs and
// drifts, and a short burst of light on everything nearby.
export function createGunfire(scene, shots = 4, puffsPerShot = 7) {
  const dot = dotTexture();
  const light = new THREE.PointLight(0xffc27a, 0, 14, 1.6);
  scene.add(light);
  const flashes = [];
  const puffs = [];
  for (let i = 0; i < shots; i++) {
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: dot, color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    scene.add(flash);
    flashes.push({ sprite: flash, life: 0 });
  }
  for (let i = 0; i < shots * puffsPerShot; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0x8d8a86, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(sprite);
    puffs.push({ sprite, life: 0, span: 1, vx: 0, vy: 0, vz: 0, grow: 1 });
  }
  let nextFlash = 0;
  let nextPuff = 0;
  let glow = 0;

  return {
    fire(x, y, z, dirX, dirZ) {
      const f = flashes[nextFlash];
      nextFlash = (nextFlash + 1) % flashes.length;
      f.sprite.position.set(x + dirX * 0.15, y, z + dirZ * 0.15);
      f.life = 0.07;
      light.position.set(x, y + 0.2, z);
      glow = 1;
      for (let n = 0; n < puffsPerShot; n++) {
        const p = puffs[nextPuff];
        nextPuff = (nextPuff + 1) % puffs.length;
        const forward = 0.5 + Math.random() * 3.5;
        p.sprite.position.set(x, y, z);
        p.vx = dirX * forward + (Math.random() - 0.5) * 0.6;
        p.vy = 0.15 + Math.random() * 0.4;
        p.vz = dirZ * forward + (Math.random() - 0.5) * 0.6;
        p.span = 2.2 + Math.random() * 1.8;
        p.life = p.span;
        p.grow = 0.9 + Math.random() * 0.9;
      }
    },
    update(dt) {
      glow = Math.max(0, glow - dt * 9);
      light.intensity = glow * 60;
      for (const f of flashes) {
        f.life = Math.max(0, f.life - dt);
        f.sprite.material.opacity = f.life > 0 ? 1 : 0;
        f.sprite.scale.setScalar(0.9);
      }
      for (const p of puffs) {
        if (p.life <= 0) continue;
        p.life -= dt;
        const age = 1 - p.life / p.span; // 0 just fired, 1 gone
        const slow = Math.exp(-3.5 * dt); // the jet loses its speed quickly, then just drifts
        p.vx *= slow;
        p.vz *= slow;
        p.sprite.position.x += p.vx * dt + 0.12 * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        p.sprite.scale.setScalar(0.25 + p.grow * age * 1.6);
        p.sprite.material.opacity = p.life <= 0 ? 0 : 0.42 * Math.min(1, age * 12) * (1 - age);
      }
    },
  };
}
