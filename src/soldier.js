import * as THREE from 'three';
import { config } from './config.js';
import { loadCharacter, addContactShadow } from './character.js';

// A practice soldier who stands still and takes hits.
// Stand-in: he borrows the hero's body, lightened, with a black tricorn,
// until the Bourbon infantryman model arrives.
export async function createSoldier(scene, position) {
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);

  const character = await loadCharacter('/assets/models/segador.glb');
  character.model.rotation.y = Math.PI;
  const materials = [];
  character.model.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.material.color.setRGB(1.7, 1.65, 1.5); // washed-out, towards the off-white Bourbon coat
    o.material.emissiveMap = null;
    materials.push(o.material);
  });
  group.add(character.model);
  addTricorn(character);
  character.play('Combat_Stance');

  const contactShadow = addContactShadow(scene, character);
  const home = position.clone();
  const soldier = {
    group,
    character,
    position: group.position,
    radius: config.soldier.radius,
    health: config.soldier.health,
    alive: true,
    deadFor: 0,
    reacting: 0, // time left in the flinch animation
    flash: 0, // time left glowing pale after a hit
    shove: new THREE.Vector3(), // distance still to slide back after a hit
    // Called by the hero when a cut lands. fromX/fromZ: where the blow came from.
    hit(damage, fromX, fromZ, push = config.combo.knockback) {
      if (!soldier.alive) return;
      soldier.health -= damage;
      const dx = soldier.position.x - fromX;
      const dz = soldier.position.z - fromZ;
      const d = Math.hypot(dx, dz) || 1;
      soldier.shove.set((dx / d) * push, 0, (dz / d) * push);
      soldier.flash = config.feel.flash;
      if (soldier.health <= 0) {
        soldier.alive = false;
        soldier.deadFor = 0;
        character.play('Dead', { loop: false, fade: 0.1 });
      } else {
        character.play(soldier.health % 2 ? 'Hit_Reaction_1' : 'Hit_Reaction', { loop: false, fade: 0.06, speed: 1.6 });
        soldier.reacting = 0.6;
      }
    },
    update(dt, heroPosition) {
      soldier.step(dt, heroPosition);
      contactShadow.update();
    },
    step(dt, heroPosition) {
      character.update(dt);
      // Slide back quickly instead of jumping, so the shove reads as a push.
      const k = 1 - Math.exp(-18 * dt);
      soldier.position.x += soldier.shove.x * k;
      soldier.position.z += soldier.shove.z * k;
      soldier.shove.multiplyScalar(1 - k);
      // Pale glow that fades out.
      soldier.flash = Math.max(0, soldier.flash - dt);
      const glow = config.feel.flash > 0 ? (soldier.flash / config.feel.flash) * 0.28 : 0;
      for (const m of materials) m.emissive.setScalar(glow);
      if (!soldier.alive) {
        soldier.deadFor += dt;
        if (soldier.deadFor > config.soldier.respawnDelay) {
          soldier.alive = true;
          soldier.health = config.soldier.health;
          soldier.position.copy(home);
          soldier.shove.set(0, 0, 0);
          character.play('Combat_Stance', { fade: 0 });
        }
        return;
      }
      if (soldier.reacting > 0) {
        soldier.reacting -= dt;
        if (soldier.reacting <= 0) character.play('Combat_Stance', { fade: 0.25 });
      }
      // Keep facing the hero.
      group.rotation.y = Math.atan2(soldier.position.x - heroPosition.x, soldier.position.z - heroPosition.z);
    },
  };
  return soldier;
}

function addTricorn(character) {
  const head = character.bone('Head');
  if (!head) return;
  character.model.updateWorldMatrix(true, true);
  const s = head.getWorldScale(new THREE.Vector3()).x;
  const felt = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.95 });
  const hat = new THREE.Group();
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.08, 12), felt);
  crown.position.y = 0.04;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.035, 3), felt); // three-cornered
  brim.position.y = 0.015;
  hat.add(crown, brim);
  hat.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  hat.scale.setScalar(1 / s);
  hat.position.set(0, 0.15 / s, 0.01 / s);
  head.add(hat);
}
