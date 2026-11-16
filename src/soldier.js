import * as THREE from 'three';
import { config } from './config.js';
import { loadCharacter, addContactShadow } from './character.js';
import { loadMusket, holdInBothHands } from './weapons.js';

// A practice soldier who stands still and takes hits: the Bourbon line
// infantryman (off-white coat, red cuffs, black tricorn).
const GUARD = 'Rifle_Turn_Left'; // its first moment is a two-handed low guard

export async function createSoldier(scene, position) {
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);

  const character = await loadCharacter('/assets/models/bourbon_infantryman.glb');
  character.model.rotation.y = Math.PI;
  const materials = [];
  character.model.traverse((o) => {
    if (o.isMesh) materials.push(o.material);
  });
  group.add(character.model);
  // On guard: musket held low in both hands, bayonet forward.
  const guard = (fade) => character.hold(GUARD, 0, fade);
  guard(0);
  character.update(0);
  holdInBothHands(character, await loadMusket());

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
    facing: 0, // which way he faces, as an angle
    turning: null, // the turn in progress while he steps round to face the hero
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
      soldier.turning = null;
      if (soldier.health <= 0) {
        soldier.alive = false;
        soldier.deadFor = 0;
        character.play('Dead', { loop: false, fade: 0.1 });
      } else {
        character.play(['Hit_Reaction', 'Hit_Reaction_1', 'Hit_Reaction_to_Waist'][soldier.health % 3], { loop: false, fade: 0.06, speed: 1.6 });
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
          guard(0);
        }
        return;
      }
      if (soldier.reacting > 0) {
        soldier.reacting -= dt;
        if (soldier.reacting <= 0) guard(0.25);
      }
      if (soldier.reacting > 0) return; // no turning while he is flinching

      // Face the hero the way a man does: ignore small changes; when the hero has
      // moved well round him, step round with a turning animation.
      if (!soldier.turning) {
        const want = Math.atan2(soldier.position.x - heroPosition.x, soldier.position.z - heroPosition.z);
        const diff = Math.atan2(Math.sin(want - soldier.facing), Math.cos(want - soldier.facing));
        if (Math.abs(diff) > config.soldier.turnStart) {
          const name = diff > 0 ? 'Rifle_Turn_Left' : 'Rifle_Aim_Turn_Right';
          const action = character.play(name, { loop: false, fade: 0.15, speed: config.soldier.turnSpeed });
          soldier.turning = { name, action, from: soldier.facing, angle: diff };
        }
      } else {
        const turn = soldier.turning;
        const done = !turn.action.isRunning() || turn.action.time >= character.turns[turn.name].duration - 0.02;
        const progress = done ? 1 : character.turnProgress(turn.name, turn.action.time);
        soldier.facing = turn.from + turn.angle * progress;
        group.rotation.y = soldier.facing;
        if (done) {
          soldier.turning = null;
          guard(0.25);
        }
      }
    },
  };
  return soldier;
}
