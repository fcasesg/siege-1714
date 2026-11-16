import * as THREE from 'three';
import { config } from './config.js';
import { loadCharacter, addContactShadow } from './character.js';
import { loadSickle, loadScythe, attachToHand } from './weapons.js';
import { reachWithArm } from './ik.js';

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
  // The scythe hangs across his back until the heavy attack, when it moves to his hand.
  const scythe = await loadScythe();
  const scytheOnBack = attachToHand(character, scythe, config.scythe.back, 'Spine2');
  scythe.position.copy(scythe.userData.backShift);
  const scytheInHand = attachToHand(character, null, config.scythe);
  // In the heavy sweep he holds the scythe by its two handle bars. The shaft is
  // kept level, pointing straight out from his body, with the blade lying flat and
  // leading the swing; his left arm is bent so that hand reaches the other handle.
  const handBone = character.bone('RightHand');
  const leftArm = [character.bone('LeftArm'), character.bone('LeftForeArm'), character.bone('LeftHand')];
  const rightShoulder = character.bone('RightArm');
  const gripRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(...config.scythe.rotation));
  const lastHand = new THREE.Vector3();
  let sweepSide = 1; // which way round the swing is going
  const tmp = {
    hand: new THREE.Vector3(), out: new THREE.Vector3(), lead: new THREE.Vector3(), flat: new THREE.Vector3(),
    basis: new THREE.Matrix4(), level: new THREE.Quaternion(), handQ: new THREE.Quaternion(), other: new THREE.Vector3(),
  };
  const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  function holdScythe(t) {
    const c = config.heavy;
    const weight = smooth((t - (c.hit - 0.6)) / 0.25) * (1 - smooth((t - (c.hit + 0.4)) / 0.3));
    group.updateWorldMatrix(true, true);
    handBone.getWorldPosition(tmp.hand);
    // The shaft runs from just outside his left side through his right hand, so it
    // passes beside his body instead of through it.
    leftArm[0].getWorldPosition(tmp.other);
    rightShoulder.getWorldPosition(tmp.flat);
    tmp.other.addScaledVector(tmp.flat.sub(tmp.other), -0.6);
    tmp.out.set(tmp.hand.x - tmp.other.x, 0, tmp.hand.z - tmp.other.z);
    if (tmp.out.lengthSq() < 0.01) tmp.out.set(-Math.sin(hero.facing), 0, -Math.cos(hero.facing));
    tmp.out.normalize();
    tmp.lead.set(-tmp.out.z, 0, tmp.out.x); // level, at right angles to the shaft
    const going = (tmp.hand.x - lastHand.x) * tmp.lead.x + (tmp.hand.z - lastHand.z) * tmp.lead.z;
    if (Math.abs(going) > 0.004) sweepSide = Math.sign(going);
    lastHand.copy(tmp.hand);
    tmp.lead.multiplyScalar(sweepSide);
    tmp.flat.crossVectors(tmp.lead, tmp.out);
    tmp.level.setFromRotationMatrix(tmp.basis.makeBasis(tmp.lead, tmp.out, tmp.flat));
    handBone.getWorldQuaternion(tmp.handQ);
    tmp.level.premultiply(tmp.handQ.invert());
    scytheInHand.quaternion.copy(gripRotation).slerp(tmp.level, weight * c.level);
    // Left hand onto the second handle bar, further back along the shaft.
    scytheInHand.updateWorldMatrix(false, true);
    scythe.localToWorld(tmp.other.set(0, -config.scythe.handleGap, 0));
    reachWithArm(leftArm[0], leftArm[1], leftArm[2], tmp.other, weight);
  }

  function wieldScythe(inHand) {
    (inHand ? scytheInHand : scytheOnBack).add(scythe);
    if (inHand) scythe.position.set(0, 0, 0);
    else scythe.position.copy(scythe.userData.backShift);
    sickle.visible = !inHand;
  }

  const contactShadow = addContactShadow(scene, character);

  let attack = null; // the combo in progress: { action, step, queued, landed }
  let heavy = null; // the scythe sweep in progress: { action, landed }
  let dodge = null; // the roll in progress: { action, dirX, dirZ }
  let dodgeRest = 0; // time left before he can roll again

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

  function startHeavy() {
    const c = config.heavy;
    attack = null;
    wieldScythe(true);
    const action = character.play(c.clip, { loop: false, fade: 0.1, speed: c.speed });
    action.time = c.start;
    heavy = { action, landed: false };
  }

  function updateHeavy(dt, colliders, enemies) {
    const c = config.heavy;
    const t = heavy.action.time;
    holdScythe(t);
    const target = nearestEnemy(enemies, config.combo.aimAssist);
    if (target && !heavy.landed) turnToward(angleTo(target.position.x, target.position.z), dt, 12);
    if (!heavy.landed && t > c.hit - 0.3) {
      const tooClose = target && Math.hypot(target.position.x - hero.position.x, target.position.z - hero.position.z) < 1.6;
      if (!tooClose) {
        hero.position.x -= Math.sin(hero.facing) * c.lunge * dt;
        hero.position.z -= Math.cos(hero.facing) * c.lunge * dt;
        resolveCollisions(colliders, enemies);
      }
    }
    if (!heavy.landed && t >= c.hit) {
      heavy.landed = true;
      for (const e of enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.position.x - hero.position.x, e.position.z - hero.position.z);
        if (d > c.range + e.radius) continue;
        if (Math.abs(angleDiff(angleTo(e.position.x, e.position.z), hero.facing)) > c.arc) continue;
        e.hit(c.damage, hero.position.x, hero.position.z, c.knockback);
        hero.hits++;
        if (hero.onHit) hero.onHit(e, true);
      }
    }
    if (t >= c.end || !heavy.action.isRunning()) endHeavy();
  }

  function endHeavy() {
    heavy = null;
    wieldScythe(false);
  }

  function startDodge(input, cameraYaw) {
    const c = config.dodge;
    attack = null;
    if (heavy) endHeavy();
    // Roll the way the keys point; with no key held, roll forwards.
    const move = input.moveAxis();
    let dirX = -Math.sin(hero.facing);
    let dirZ = -Math.cos(hero.facing);
    if (move.active) {
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      dirX = move.x * cos - move.y * sin;
      dirZ = -move.x * sin - move.y * cos;
    }
    hero.facing = Math.atan2(-dirX, -dirZ);
    group.rotation.y = hero.facing;
    const action = character.play(c.clip, { loop: false, fade: 0.08, speed: c.speed });
    action.time = c.start;
    dodge = { action, dirX, dirZ };
    hero.invulnerable = true;
  }

  function updateDodge(dt, colliders, enemies) {
    const c = config.dodge;
    const speed = (c.distance * c.speed) / (c.end - c.start);
    hero.position.x += dodge.dirX * speed * dt;
    hero.position.z += dodge.dirZ * speed * dt;
    resolveCollisions(colliders, enemies);
    if (dodge.action.time >= c.end || !dodge.action.isRunning()) {
      dodge = null;
      dodgeRest = c.cooldown;
      hero.invulnerable = false;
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
    invulnerable: false, // true while rolling: blows pass through him
    scythe,
    attacking: () => attack !== null || heavy !== null,
    dodging: () => dodge !== null,
    update(dt, input, cameraYaw, colliders = [], enemies = []) {
      hero.step(dt, input, cameraYaw, colliders, enemies);
      contactShadow.update();
    },
    step(dt, input, cameraYaw, colliders, enemies) {
      character.update(dt);

      dodgeRest = Math.max(0, dodgeRest - dt);
      // A roll can interrupt the sickle combo, but not the heavy swing.
      // The heavy swing is a commitment: once it starts he cannot roll until the blade has come through.
      const committed = heavy && !heavy.landed;
      if (input.dodgePressed && !dodge && dodgeRest === 0 && !committed) startDodge(input, cameraYaw);
      if (dodge) {
        updateDodge(dt, colliders, enemies);
        if (dodge) return;
      }

      if (!heavy && !attack && input.heavyPressed) startHeavy();
      if (heavy) {
        updateHeavy(dt, colliders, enemies);
        if (heavy) return;
      }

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
