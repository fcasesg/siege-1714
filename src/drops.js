import * as THREE from 'three';
import { config } from './config.js';
import { loadModel } from './models.js';

// Things a fallen Bourbon may leave behind, all from Catalan life: a porró of wine
// (heals), a pair of espardenyes (light feet for a while), a woodcutter's destral and a
// trabuc (weapons for a while). They lie where he fell, turning slowly, until picked up
// by walking over them, or until they are lost in the fight.
// The shapes are simple stand-ins made in code; real models can replace them later.

const mat = {
  glass: new THREE.MeshStandardMaterial({ color: 0x9fb89a, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.55 }),
  wine: new THREE.MeshStandardMaterial({ color: 0x4a0d14, roughness: 0.4 }),
  jute: new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 1 }),
  canvas: new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 1 }),
  ribbon: new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 0.9 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 0.8 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.45, metalness: 0.35 }),
  brass: new THREE.MeshStandardMaterial({ color: 0x8a6a2c, roughness: 0.4, metalness: 0.35 }),
};
const mesh = (geometry, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
};

// The owner's models (Meshy) for the porró, destral and trabuc. The destral and trabuc
// files lie along their length with the head or muzzle at one end; they are stood up so
// the handle runs up from a grip at the origin, the same layout as the sickle, so they
// fit the same hand hold. `gripFrom` is how far down from the top end the hand holds it.
async function heldModel(name, length, gripFrom, turn = -Math.PI / 2) {
  const m = await loadModel(name);
  m.rotation.z = turn; // head or muzzle up, blade or lock facing out
  const g = new THREE.Group();
  g.add(m);
  g.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(m);
  m.scale.setScalar(length / (b.max.y - b.min.y));
  g.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(m);
  m.position.set(-(b.min.x + b.max.x) / 2, -(b.max.y - gripFrom * (b.max.y - b.min.y)), -(b.min.z + b.max.z) / 2);
  return g;
}
export const makeDestral = () => heldModel('destral', 0.8, 0.85);
// Muzzle up (+y), lock towards +x; held at the wrist of the stock.
export const makeTrabuc = () => heldModel('trabuc', 0.75, 0.72);
export async function makePorro() {
  const m = await loadModel('porro');
  const g = new THREE.Group();
  g.add(m);
  const b = new THREE.Box3().setFromObject(m);
  m.scale.setScalar(0.32 / (b.max.y - b.min.y)); // a porró stands about a hand and a half tall
  g.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(m);
  m.position.set(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2);
  return g;
}

// Stand-in shapes made in code, still used for the espardenyes until their model is remeshed.
// A porró: round glass belly, long neck, and the thin spout that pours the wine.
export function makeCodePorro() {
  const g = new THREE.Group();
  const profile = [[0, 0], [0.07, 0.005], [0.1, 0.05], [0.09, 0.1], [0.03, 0.15], [0.022, 0.26], [0.03, 0.28]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(mesh(new THREE.LatheGeometry(profile, 16), mat.glass));
  g.add(mesh(new THREE.SphereGeometry(0.075, 12, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), mat.wine, 0, 0.07, 0));
  const spout = mesh(new THREE.CylinderGeometry(0.006, 0.016, 0.2, 8), mat.glass, 0.09, 0.12, 0);
  spout.rotation.z = -0.9;
  g.add(spout);
  return g;
}

// Espardenyes: two rope soles with canvas uppers and black ribbons.
export function makeEspardenyes() {
  const g = new THREE.Group();
  for (const side of [-1, 1]) {
    const shoe = new THREE.Group();
    const sole = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 14), mat.jute, 0, 0.012, 0);
    sole.scale.set(1, 1, 2.6);
    shoe.add(sole);
    const upper = mesh(new THREE.SphereGeometry(0.045, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat.canvas, 0, 0.022, 0.05);
    upper.scale.set(1, 0.7, 1.3);
    shoe.add(upper);
    const ribbon = mesh(new THREE.TorusGeometry(0.05, 0.006, 6, 16), mat.ribbon, 0, 0.05, -0.04);
    ribbon.rotation.x = Math.PI / 2;
    shoe.add(ribbon);
    shoe.position.x = side * 0.06;
    shoe.rotation.y = side * 0.15;
    g.add(shoe);
  }
  return g;
}

// A destral: a woodcutter's axe (code stand-in, replaced by the owner's model).
export function makeCodeDestral() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.8, 8), mat.wood, 0, 0.25, 0));
  const head = mesh(new THREE.BoxGeometry(0.2, 0.09, 0.03), mat.iron, 0.07, 0.6, 0);
  g.add(head);
  const edge = mesh(new THREE.BoxGeometry(0.03, 0.16, 0.012), mat.iron, 0.17, 0.6, 0);
  g.add(edge);
  return g;
}

// A trabuc: the Catalan blunderbuss (code stand-in, replaced by the owner's model).
export function makeCodeTrabuc() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.3, 0.04), mat.wood, 0, -0.05, 0)); // stock
  g.add(mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.5, 10), mat.brass, 0, 0.35, 0)); // barrel
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.02, 0.1, 12, 1, true), mat.brass, 0, 0.64, 0)); // bell mouth
  return g;
}

const KINDS = {
  porro: { name: 'Porró', make: makePorro, size: 1 },
  espardenyes: { name: 'Espardenyes', make: makeEspardenyes, size: 1.8 },
  destral: { name: 'Destral', make: makeDestral, size: 1, lie: true },
  trabuc: { name: 'Trabuc', make: makeTrabuc, size: 1, lie: true },
};

export function createDrops(scene) {
  const c = config.drops;
  const items = [];

  // A faint pale patch on the ground under each, so it can be found in the dark.
  const c2 = document.createElement('canvas');
  c2.width = c2.height = 64;
  const ctx = c2.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,230,170,0.55)');
  grad.addColorStop(1, 'rgba(255,230,170,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const patch = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });

  function remove(item) {
    scene.remove(item.group);
    items.splice(items.indexOf(item), 1);
  }
  async function place(kind, x, z) {
    const k = KINDS[kind];
    const group = new THREE.Group();
    const model = new THREE.Group();
    const shape = await k.make();
    if (k.lie) {
      // Weapons lie flat on the ground, along their length.
      shape.rotation.x = Math.PI / 2;
      shape.position.y = 0.05;
    }
    model.add(shape);
    model.scale.setScalar(k.size);
    group.add(model);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), patch);
    glow.position.y = 0.03;
    glow.renderOrder = 2;
    group.add(glow);
    group.position.set(x, 0, z);
    scene.add(group);
    items.push({ kind, group, model, age: 0 });
  }

  return {
    // A Bourbon has fallen to the hero: perhaps he leaves something behind.
    fromKill(soldier) {
      const chance = soldier.wasInLine ? c.lineChance : c.chance;
      if (Math.random() > chance) return;
      if (items.length >= c.most) remove(items[0]);
      let r = Math.random() * Object.values(c.weights).reduce((a, b) => a + b, 0);
      let kind = 'porro';
      for (const [k, w] of Object.entries(c.weights)) {
        if ((r -= w) <= 0) {
          kind = k;
          break;
        }
      }
      place(kind, soldier.position.x, soldier.position.z);
    },
    reset() {
      while (items.length) remove(items[0]);
    },
    // Turn them slowly; pick up whatever the hero walks over; lose the old ones.
    update(dt, time, hero, onPickup) {
      for (const item of [...items]) {
        item.age += dt;
        item.model.rotation.y += dt * 1.2;
        // In its last seconds it flickers, to say it will soon be gone.
        item.group.visible = item.age < c.lasts - 3 || Math.sin(item.age * 14) > -0.3;
        if (item.age > c.lasts) {
          remove(item);
          continue;
        }
        if (hero.alive && Math.hypot(hero.position.x - item.group.position.x, hero.position.z - item.group.position.z) < c.reach) {
          remove(item);
          onPickup(item.kind, KINDS[item.kind].name);
        }
      }
    },
  };
}
