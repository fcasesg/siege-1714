import * as THREE from 'three';
import { config } from './config.js';
import { loadCharacter, addContactShadow } from './character.js';
import { loadSickle, attachToHand } from './weapons.js';

// The Segador: the animated character the player controls.
export async function createHero(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const character = await loadCharacter('/assets/models/segador.glb');
  character.model.rotation.y = Math.PI; // the file faces the other way from the game's "forward"
  group.add(character.model);
  character.play('Idle_4');
  const sickle = await loadSickle();
  const sickleHolder = attachToHand(character, sickle);

  const contactShadow = addContactShadow(scene, character);

  let attack = null; // the combo in progress: { action, step, queued, landed }

  // Push the hero back out of anything solid: walls (boxes) and soldiers (circles).
  function resolveCollisions(colliders, enemies) {
    const r = config.hero.radius;
    for (const box of colliders) {
      const nx = Math.max(box.minX, Math.min(hero.position.x, box.maxX));
      const nz = Math.max(box.minZ, Math.min(hero.position.z, box.maxZ));
      const ox = hero.position.x - nx;
      const oz = hero.position.z - nz;
      const d = Math.hypot(ox, oz);
      if (d >= r) continue;
      if (d > 1e-6) {
        hero.position.x = nx + (ox / d) * r;
        hero.position.z = nz + (oz / d) * r;
      } else {
        // Centre is inside the box: leave by the nearest side.
        const exit = [
          [hero.position.x - box.minX, -1, 0], [box.maxX - hero.position.x, 1, 0],
          [hero.position.z - box.minZ, 0, -1], [box.maxZ - hero.position.z, 0, 1],
        ].sort((p, q) => p[0] - q[0])[0];
        hero.position.x += exit[1] * (exit[0] + r);
        hero.position.z += exit[2] * (exit[0] + r);
      }
    }
    for (const e of enemies) {
      if (!e.alive) continue;
      const ox = hero.position.x - e.position.x;
      const oz = hero.position.z - e.position.z;
      const d = Math.hypot(ox, oz);
      const min = r + e.radius;
      if (d >= min || d < 1e-6) continue;
      hero.position.x = e.position.x + (ox / d) * min;
      hero.position.z = e.position.z + (oz / d) * min;
    }
  }

  // Angle from the hero to a point, in the same terms as hero.facing.
  const angleTo = (x, z) => Math.atan2(hero.position.x - x, hero.position.z - z);
  const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  function turnToward(want, dt, speed = config.hero.turnSpeed) {
    hero.facing += angleDiff(want, hero.facing) * (1 - Math.exp(-speed * dt));
    group.rotation.y = hero.facing;
  }

  // The living soldier nearest to the hero within a distance, or null.
  function nearestEnemy(enemies, within) {
    let best = null;
    let bestD = within;
    for (const e of enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.position.x - hero.position.x, e.position.z - hero.position.z);
      if (d < bestD) {
        best = e;
        bestD = d;
      }
    }
    return best;
  }

  function startCut(step) {
    const c = config.combo;
    if (step === 0) {
      const action = character.play(c.clip, { loop: false, fade: 0.08, speed: c.speed });
      action.time = c.cuts[0].start;
      attack = { action, step, queued: false, landed: false };
    } else {
      attack.step = step;
      attack.queued = false;
      attack.landed = false;
    }
  }

  function landCut(enemies) {
    const c = config.combo;
    for (const e of enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.position.x - hero.position.x, e.position.z - hero.position.z);
      if (d > c.range + e.radius) continue;
      if (Math.abs(angleDiff(angleTo(e.position.x, e.position.z), hero.facing)) > c.arc) continue;
      const finisher = attack.step === c.cuts.length - 1;
      e.hit(c.damage, hero.position.x, hero.position.z, finisher ? config.feel.finisherKnockback : c.knockback);
      hero.hits++;
      if (hero.onHit) hero.onHit(e, finisher);
    }
  }

  function updateAttack(dt, input, colliders, enemies) {
    const c = config.combo;
    const cut = c.cuts[attack.step];
    const t = attack.action.time;
    if (input.attackPressed) attack.queued = true;

    // Face the nearest soldier, and step into the cut just before it lands.
    const target = nearestEnemy(enemies, c.aimAssist);
    if (target && !attack.landed) turnToward(angleTo(target.position.x, target.position.z), dt, 20);
    if (!attack.landed && t > cut.hit - 0.25) {
      const tooClose = target && Math.hypot(target.position.x - hero.position.x, target.position.z - hero.position.z) < 1.1;
      if (!tooClose) {
        hero.position.x -= Math.sin(hero.facing) * c.lunge * dt;
        hero.position.z -= Math.cos(hero.facing) * c.lunge * dt;
        resolveCollisions(colliders, enemies);
      }
    }
    if (!attack.landed && t >= cut.hit) {
      attack.landed = true;
      landCut(enemies);
    }
    if (t >= cut.end || !attack.action.isRunning()) {
      if (attack.queued && attack.step < c.cuts.length - 1) startCut(attack.step + 1);
      else attack = null; // combo over; the normal idle/run takes over with a blend
    }
  }

  const hero = {
    group,
    character,
    sickle,
    sickleHolder,
    position: group.position,
    facing: 0, // which way he faces, as an angle
    hits: 0, // cuts that have landed (handy for testing)
    onHit: null, // set by the game: called with (soldier, isFinisher) each time a cut lands
    attacking: () => attack !== null,
    update(dt, input, cameraYaw, colliders = [], enemies = []) {
      hero.step(dt, input, cameraYaw, colliders, enemies);
      contactShadow.update();
    },
    step(dt, input, cameraYaw, colliders, enemies) {
      character.update(dt);

      if (!attack && input.attackPressed) startCut(0);
      if (attack) {
        updateAttack(dt, input, colliders, enemies);
        if (attack) return;
      }

      const move = input.moveAxis();
      character.play(move.active ? 'Running' : 'Idle_4', { fade: 0.22 });
      if (!move.active) return;

      // Turn the key direction into a world direction, relative to the camera.
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      const dx = move.x * cos - move.y * sin;
      const dz = -move.x * sin - move.y * cos;
      hero.position.x += dx * config.hero.runSpeed * dt;
      hero.position.z += dz * config.hero.runSpeed * dt;
      resolveCollisions(colliders, enemies);

      // Turn smoothly toward the direction of travel.
      turnToward(Math.atan2(-dx, -dz), dt);
    },
  };
  return hero;
}
