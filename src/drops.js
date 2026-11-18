import * as THREE from 'three';
import { config } from './config.js';
import { loadModel } from './models.js';

// Things a fallen Bourbon may leave behind, all from Catalan life: a porró of wine
// (heals), a pair of espardenyes (light feet for a while), a woodcutter's destral and a
// trabuc (weapons for a while). They lie where he fell, turning slowly, until picked up
// by walking over them, or until they are lost in the fight.
// All five are the owner's models, made in Meshy.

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
// The axe file's blade faces the other way from the sickle's edge, so it is turned half
// round its handle: the cutting edge leads.
export async function makeDestral() {
  const axe = await heldModel('destral', 0.8, 0.85);
  const g = new THREE.Group();
  g.add(axe);
  axe.rotation.y = Math.PI;
  return g;
}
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

// The timbal: the drum of the Timbaler del Bruc legend, standing on the ground.
export async function makeTimbal() {
  const m = await loadModel('timbal');
  const g = new THREE.Group();
  g.add(m);
  const b = new THREE.Box3().setFromObject(m);
  m.scale.setScalar(0.5 / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z));
  g.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(m);
  m.position.set(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2);
  return g;
}

// The espardenyes: a pair of rope-soled sandals, lying on the ground.
export async function makeEspardenyesModel() {
  const m = await loadModel('espardenyes');
  const g = new THREE.Group();
  g.add(m);
  const b = new THREE.Box3().setFromObject(m);
  m.scale.setScalar(0.32 / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)); // a pair, about a foot long
  g.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(m);
  m.position.set(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2);
  return g;
}

const KINDS = {
  porro: { name: 'Porró', make: makePorro, size: 1 },
  espardenyes: { name: 'Espardenyes', make: makeEspardenyesModel, size: 1 },
  destral: { name: 'Destral', make: makeDestral, size: 1, lie: true },
  trabuc: { name: 'Trabuc', make: makeTrabuc, size: 1, lie: true },
  timbal: { name: 'El timbal del Bruc!', make: makeTimbal, size: 1 },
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
