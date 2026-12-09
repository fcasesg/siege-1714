// What picking something up looks like, instead of its name written on the screen:
// - porró: a spray of wine arcing up and a warm glow rising round him
// - espardenyes: puffs of dust kicked up at his heels while they last
// - destral and trabuc: a bright flash and ring where the weapon appears in his hand
// - timbal: three drum beats, each a ring of dust racing out across the square
import * as THREE from 'three';

function softDot(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createPickupFx(scene) {
  const dot = softDot('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  const bits = []; // short-lived sprites: { sprite, vel, life, age, grow, gravity, fade }
  const rings = []; // flat expanding rings on the ground: { mesh, life, age, from, to }

  function bit(x, y, z, { color, size, vel, life, grow = 0, gravity = 0, additive = true, opacity = 1 }) {
    const mat = new THREE.SpriteMaterial({
      map: dot, color, transparent: true, opacity, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(size);
    scene.add(sprite);
    bits.push({ sprite, vel, life, age: 0, grow, gravity, opacity, size });
  }
  function ring(x, z, { color, from, to, life, opacity = 0.7, width = 0.18 }) {
    const geo = new THREE.RingGeometry(1 - width, 1, 64).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.06, z);
    mesh.scale.setScalar(from);
    scene.add(mesh);
    rings.push({ mesh, life, age: 0, from, to, opacity });
  }

  const beats = []; // timbal beats still to come: { at, x, z, radius }
  let dustTimer = 0;
  let lastX = 0, lastZ = 0;

  return {
    play(kind, hero, opts = {}) {
      const { x, z } = hero.position;
      if (kind === 'porro') {
        // Wine arcing up from the porró and falling, and a warm glow rising round him.
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2;
          const s = 0.6 + Math.random() * 1.2;
          bit(x, 1.5, z, {
            color: new THREE.Color().setHSL(0.99, 0.9, 0.18 + Math.random() * 0.1), size: 0.07 + Math.random() * 0.06,
            vel: new THREE.Vector3(Math.cos(a) * s, 2.2 + Math.random() * 1.6, Math.sin(a) * s), life: 0.9, gravity: 7, additive: false,
          });
        }
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          bit(x + Math.cos(a) * 0.55, 0.2, z + Math.sin(a) * 0.55, {
            color: 0xffb070, size: 0.35, vel: new THREE.Vector3(0, 1.2 + Math.random() * 0.6, 0), life: 1.1, grow: -0.2, opacity: 0.55,
          });
        }
        ring(x, z, { color: 0xff9a50, from: 0.3, to: 1.4, life: 0.6, opacity: 0.5 });
      } else if (kind === 'destral' || kind === 'trabuc') {
        // A flash where the weapon appears, and a bright ring at his feet.
        const hand = opts.hand || new THREE.Vector3(x, 1.2, z);
        bit(hand.x, hand.y, hand.z, { color: 0xfff0c8, size: 0.4, vel: new THREE.Vector3(), life: 0.3, grow: 4 });
        for (let i = 0; i < 16; i++) {
          const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(2 + Math.random() * 2);
          bit(hand.x, hand.y, hand.z, { color: 0xffd890, size: 0.06, vel: v, life: 0.35 });
        }
        ring(x, z, { color: 0xffe0a0, from: 0.2, to: 1.8, life: 0.45, opacity: 0.6 });
      } else if (kind === 'timbal') {
        // Three beats of the drum, each a ring of dust racing out across the square.
        const radius = opts.radius || 12;
        for (let i = 0; i < 3; i++) beats.push({ at: i * 0.32, x, z, radius });
      }
    },
    update(dt, hero, sandals) {
      for (const b of beats) b.at -= dt;
      for (let i = beats.length - 1; i >= 0; i--) {
        const b = beats[i];
        if (b.at > 0) continue;
        beats.splice(i, 1);
        ring(b.x, b.z, { color: 0xc8a878, from: 0.5, to: b.radius, life: 0.7, opacity: 0.32, width: 0.1 });
        for (let k = 0; k < 18; k++) {
          const a = (k / 18) * Math.PI * 2;
          bit(b.x + Math.cos(a) * 0.6, 0.25, b.z + Math.sin(a) * 0.6, {
            color: 0x9a8a72, size: 0.5, vel: new THREE.Vector3(Math.cos(a) * 6, 0.4, Math.sin(a) * 6), life: 0.6, grow: 1.5, additive: false, opacity: 0.35,
          });
        }
      }
      // Espardenyes: dust kicked up at his heels as he runs.
      const moved = Math.hypot(hero.position.x - lastX, hero.position.z - lastZ);
      lastX = hero.position.x;
      lastZ = hero.position.z;
      if (sandals > 0 && moved > 0.02) {
        dustTimer -= dt;
        if (dustTimer <= 0) {
          dustTimer = 0.06;
          bit(hero.position.x + (Math.random() - 0.5) * 0.3, 0.12, hero.position.z + (Math.random() - 0.5) * 0.3, {
            color: 0xa89878, size: 0.3, vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.35, (Math.random() - 0.5) * 0.4),
            life: 0.7, grow: 1.2, additive: false, opacity: 0.4,
          });
        }
      }

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.age += dt;
        if (b.age >= b.life) {
          scene.remove(b.sprite);
          b.sprite.material.dispose();
          bits.splice(i, 1);
          continue;
        }
        b.vel.y -= b.gravity * dt;
        b.sprite.position.addScaledVector(b.vel, dt);
        b.sprite.scale.setScalar(Math.max(0.01, b.size * (1 + b.grow * b.age)));
        b.sprite.material.opacity = b.opacity * (1 - b.age / b.life);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.age += dt;
        const k = r.age / r.life;
        if (k >= 1) {
          scene.remove(r.mesh);
          r.mesh.geometry.dispose();
          r.mesh.material.dispose();
          rings.splice(i, 1);
          continue;
        }
        r.mesh.scale.setScalar(r.from + (r.to - r.from) * (1 - (1 - k) * (1 - k)));
        r.mesh.material.opacity = r.opacity * (1 - k);
      }
    },
  };
}
