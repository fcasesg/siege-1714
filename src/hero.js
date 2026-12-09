import * as THREE from 'three';
import { config } from './config.js';
import { loadCharacter, addContactShadow } from './character.js';
import { loadSickle, attachToHand } from './weapons.js';
import { lineBlocked } from './geometry.js';
import { makeTrabuc } from './drops.js';
import { loadModel } from './models.js';

// The Segador: the animated character the player controls.
export async function createHero(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const character = await loadCharacter('assets/models/segador.glb');

  // Always draw him: the off-screen test uses a bound around his resting pose, and when the

  // camera is as close as in the opening shot it can wrongly skip his body while his sickles still show.

  character.model.traverse((o) => {

    if (o.isSkinnedMesh) o.frustumCulled = false;

  });
  character.model.rotation.y = Math.PI; // the file faces the other way from the game's "forward"
  group.add(character.model);
  character.play('Idle_4');
  const sickle = await loadSickle();
  const sickleHolder = attachToHand(character, sickle);
  // A second sickle in his left hand.
  const leftSickle = await loadSickle();
  attachToHand(character, leftSickle, config.leftSickle, 'LeftHand');
  // Weapons picked up in the fight, held in the right hand in place of the sickles.
  const held = { destral: await loadModel('destral'), trabuc: await makeTrabuc() };
  // Put a model into a pose's moment: freeze the hero there to measure him, then
  // give back what the hand and forearm look like at that instant.
  function measurePose(pose, time) {
    const action = character.actions[pose];
    character.mixer.stopAllAction();
    action.reset().play();
    action.paused = true;
    const at = (t) => {
      action.time = t;
      character.mixer.update(0);
      character.model.updateWorldMatrix(true, true);
      return {
        hand: character.bone('RightHand').getWorldPosition(new THREE.Vector3()),
        elbow: character.bone('RightForeArm').getWorldPosition(new THREE.Vector3()),
      };
    };
    const before = at(time - 0.05);
    const after = at(time + 0.05);
    const now = at(time);
    action.paused = false;
    return { now, motion: after.hand.clone().sub(before.hand), done: () => {
      character.mixer.stopAllAction();
      character.actions.Idle_4.reset().play(); // back to standing (play() would think he still is)
    } };
  }
  // The destral: the file lies on a diagonal. Its handle runs from the butt up to the head
  // along (-0.876, 0.482, 0), and the blade sticks out from the head along (-0.482, -0.876, 0).
  // He holds it near the butt, the handle running out of his fist along the forearm, the
  // edge leading the swing at the moment the blow lands.
  {
    const c = config.destral;
    const axe = held.destral;
    const along = new THREE.Vector3(-0.876, 0.482, 0);
    const edge = new THREE.Vector3(-0.482, -0.876, 0);
    const butt = new THREE.Vector3(0.95, -0.47, 0);
    const k = c.length / 1.9; // the file is 1.9 long
    axe.scale.setScalar(k);
    axe.position.copy(butt.clone().addScaledVector(along, c.gripFromButt).multiplyScalar(-k)); // the grip at the origin
    const pivot = new THREE.Group();
    pivot.add(axe);
    const holder = attachToHand(character, null, { offset: [0, 0.07, -0.02], rotation: [0, 0, 0] });
    const m = measurePose(c.clip, c.hit);
    const d = m.now.hand.clone().sub(m.now.elbow).normalize(); // forearm, elbow to fist
    const e = m.motion.clone().addScaledVector(d, -m.motion.dot(d)).normalize(); // which way the blow travels
    const fromFile = new THREE.Matrix4().makeBasis(edge, along, edge.clone().cross(along));
    const inWorld = new THREE.Matrix4().makeBasis(e, d, e.clone().cross(d));
    const want = new THREE.Quaternion().setFromRotationMatrix(inWorld.multiply(fromFile.transpose()));
    pivot.quaternion.copy(holder.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want));
    holder.add(pivot);
    m.done();
  }
  // The trabuc is gripped so that, in the firing pose, its muzzle points straight
  // ahead along his aim with the lock on top (worked out once, from that pose).
  {
    const c = config.trabuc;
    const holder = attachToHand(character, null, { offset: [0, 0.06, -0.02], rotation: [0, 0, 0] });
    const action = character.actions[c.pose];
    character.mixer.stopAllAction();
    action.reset().play();
    action.time = c.poseAt;
    action.paused = true;
    character.mixer.update(0);
    character.model.updateWorldMatrix(true, true);
    const forward = character.model.getWorldDirection(new THREE.Vector3()).setY(0).normalize(); // where he faces
    const up = new THREE.Vector3(0, 1, 0);
    // Muzzle (+y of the gun) forward, lock (+x) up.
    const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up, forward, up.clone().cross(forward)));
    const holderTurn = holder.getWorldQuaternion(new THREE.Quaternion());
    held.trabuc.quaternion.copy(holderTurn.invert().multiply(want));
    holder.add(held.trabuc);
    action.paused = false;
    character.mixer.stopAllAction();
    character.actions.Idle_4.reset().play(); // back to standing (play() would think he still is)
  }
  for (const w of Object.values(held)) w.visible = false;
  function showWeapon(kind) {
    sickle.visible = !kind;
    leftSickle.visible = !kind;
    for (const [k, w] of Object.entries(held)) w.visible = k === kind;
  }
  let swing = null; // a destral blow in progress: { action, landed }
  let shooting = 0; // time left holding the trabuc out after a shot

  const contactShadow = addContactShadow(scene, character);

  let attack = null; // the combo in progress: { action, step, queued, landed }
  let heavy = null; // the spin in progress: { action, next, from, dirX, dirZ }
  let dodge = null; // the roll in progress: { action, dirX, dirZ }
  let dodgeRest = 0; // time left before he can roll again

  // Push the hero back out of anything solid: walls (boxes) and soldiers (circles).
  let friends = []; // the militia: he cannot walk through them, nor cut them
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
    for (const e of friends.length ? [...enemies, ...friends] : enemies) {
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
    const cut = c.cuts[step];
    // Each cut is its own short stretch of animation, blended in from the last one.
    const name = cut.left ? character.mirrored(c.clip) : c.clip;
    const action = character.play(name, { loop: false, fade: 0.12, speed: c.speed * boost() });
    action.time = cut.start;
    attack = { action, step, queued: false, landed: false };
  }

  // In Fury he is faster and his blows land harder. Battle-hardened (the quatre barres)
  // and the espardenyes make him faster too.
  const boost = () => (hero.fury > 0 ? config.fury.speed : 1) * (hero.hardened || 1) * (hero.sandals > 0 ? config.espardenyes.speed : 1);
  const might = () => (hero.fury > 0 ? config.fury.damage : 1);

  // No blade reaches through a barricade, gabions or a wall.
  const behindCover = (e, colliders) => lineBlocked(hero.position.x, hero.position.z, e.position.x, e.position.z, colliders);

  function landCut(enemies, colliders) {
    const c = config.combo;
    for (const e of enemies) {
      if (!e.alive || behindCover(e, colliders)) continue;
      const d = Math.hypot(e.position.x - hero.position.x, e.position.z - hero.position.z);
      if (d > c.range + e.radius) continue;
      if (Math.abs(angleDiff(angleTo(e.position.x, e.position.z), hero.facing)) > c.arc) continue;
      const finisher = attack.step === c.cuts.length - 1;
      e.hit(c.damage * might(), hero.position.x, hero.position.z, finisher ? config.feel.finisherKnockback : c.knockback);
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
      landCut(enemies, colliders);
    }
    if (t >= cut.end || !attack.action.isRunning()) {
      if (attack.queued && attack.step < c.cuts.length - 1) startCut(attack.step + 1);
      else attack = null; // combo over; the normal idle/run takes over with a blend
    }
  }

  function startHeavy(enemies) {
    const c = config.heavy;
    attack = null;
    // Face the nearest soldier first: the spin then carries him towards it.
    const target = nearestEnemy(enemies, config.combo.aimAssist);
    if (target) hero.facing = angleTo(target.position.x, target.position.z);
    const action = character.play(c.clip, { loop: false, fade: 0.1, speed: c.speed * boost() });
    action.time = c.start;
    heavy = {
      action,
      next: 0, // which of the spin's blows comes next
      from: hero.facing - character.turnProgress(c.clip, c.start) * character.turns[c.clip].total,
      dirX: -Math.sin(hero.facing),
      dirZ: -Math.cos(hero.facing),
    };
  }

  function updateHeavy(dt, colliders, enemies) {
    const c = config.heavy;
    const t = heavy.action.time;
    // The game turns his whole body by the animation's spin, so he really goes round.
    hero.facing = heavy.from + character.turnProgress(c.clip, t) * character.turns[c.clip].total;
    group.rotation.y = hero.facing;
    // He travels forward while the blades are flying.
    const last = c.hits[c.hits.length - 1].at;
    if (t > c.hits[0].at - 0.3 && t < last) {
      hero.position.x += heavy.dirX * c.travel * dt;
      hero.position.z += heavy.dirZ * c.travel * dt;
      resolveCollisions(colliders, enemies);
    }
    // Each time a blade comes round, everyone within reach is cut.
    while (heavy.next < c.hits.length && t >= c.hits[heavy.next].at) {
      const blow = c.hits[heavy.next];
      heavy.next++;
      const finisher = heavy.next === c.hits.length;
      for (const e of enemies) {
        if (!e.alive || behindCover(e, colliders)) continue;
        const d = Math.hypot(e.position.x - hero.position.x, e.position.z - hero.position.z);
        if (d > c.range + e.radius) continue;
        e.hit(blow.damage * might(), hero.position.x, hero.position.z, finisher ? c.knockback : c.knockback * 0.3);
        hero.hits++;
        if (hero.onHit) hero.onHit(e, finisher);
      }
    }
    heavy.landed = heavy.next === c.hits.length;
    if (t >= c.end || !heavy.action.isRunning()) endHeavy();
  }

  // The destral: one heavy overhand chop, slow to come down, cleaving whoever is in front.
  function startSwing(enemies) {
    const c = config.destral;
    const target = nearestEnemy(enemies, config.combo.aimAssist);
    if (target) hero.facing = angleTo(target.position.x, target.position.z);
    group.rotation.y = hero.facing;
    const action = character.play(c.clip, { loop: false, fade: 0.1, speed: c.speed * boost() });
    action.time = c.start;
    swing = { action, landed: false };
  }
  function updateSwing(dt, colliders, enemies) {
    const c = config.destral;
    const t = swing.action.time;
    if (!swing.landed && t >= c.hit) {
      swing.landed = true;
      for (const e of enemies) {
        if (!e.alive || behindCover(e, colliders)) continue;
        const d = Math.hypot(e.position.x - hero.position.x, e.position.z - hero.position.z);
        if (d > c.range + e.radius) continue;
        if (Math.abs(angleDiff(angleTo(e.position.x, e.position.z), hero.facing)) > c.arc) continue;
        e.hit(c.damage * might(), hero.position.x, hero.position.z, c.knockback);
        hero.hits++;
        if (hero.onHit) hero.onHit(e, true);
      }
    }
    if (t >= c.end || !swing.action.isRunning()) {
      swing = null;
      if (hero.weapon && hero.weapon.time <= 0) hero.disarm();
    }
  }
  // The trabuc: a blast of shot in a wide cone in front, knocking down everyone it reaches.
  function fireTrabuc(enemies, colliders) {
    const c = config.trabuc;
    const target = nearestEnemy(enemies, c.range);
    if (target) hero.facing = angleTo(target.position.x, target.position.z);
    group.rotation.y = hero.facing;
    character.hold(c.pose, c.poseAt, 0.08); // arm out, the gun levelled (a borrowed pose until a firing animation exists)
    shooting = c.hold;
    hero.weapon.shots--;
    const dirX = -Math.sin(hero.facing);
    const dirZ = -Math.cos(hero.facing);
    for (const e of enemies) {
      if (!e.alive || behindCover(e, colliders)) continue;
      const d = Math.hypot(e.position.x - hero.position.x, e.position.z - hero.position.z);
      if (d > c.range) continue;
      if (Math.abs(angleDiff(angleTo(e.position.x, e.position.z), hero.facing)) > c.arc) continue;
      e.hit(c.damage, hero.position.x, hero.position.z, c.knockback * (1 - d / c.range) + 0.3);
      hero.hits++;
      if (hero.onHit) hero.onHit(e, true);
    }
    if (hero.onShoot) hero.onShoot(hero.position.x + dirX * 0.7, 1.35, hero.position.z + dirZ * 0.7, dirX, dirZ);
  }

  function endHeavy() {
    heavy = null;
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

  let sinceHit = 99; // seconds since he was last wounded
  let hurt = 0; // time left staggering after a wound
  let shield = 0; // time left in which he cannot be wounded again

  const hero = {
    group,
    health: config.hero.health,
    alive: true,
    fury: 0, // seconds of Fury left
    crouching: false, // down behind cover: musket balls pass over him
    onHurt: null, // set by the game: called when he is wounded
    // A soldier's blow. Returns true if it wounded him (false if he rolled through it).
    takeHit(damage, fromX, fromZ) {
      if (!hero.alive || hero.invulnerable || shield > 0) return false;
      hero.health -= damage;
      sinceHit = 0;
      hero.crouching = false;
      attack = null;
      heavy = null;
      dodge = null;
      shield = config.hero.hurtShield;
      // Knocked a short way back from the blow.
      const dx = hero.position.x - fromX;
      const dz = hero.position.z - fromZ;
      const d = Math.hypot(dx, dz) || 1;
      hero.position.x += (dx / d) * 0.5;
      hero.position.z += (dz / d) * 0.5;
      if (hero.health <= 0) {
        hero.alive = false;
        character.play('Dead', { loop: false, fade: 0.1 });
      } else {
        hurt = config.hero.hurtTime;
        character.play('Hit_Reaction_1', { loop: false, fade: 0.06, speed: 1.8 });
      }
      if (hero.onHurt) hero.onHurt(fromX, fromZ);
      return true;
    },
    // Back on his feet at a given spot, unhurt.
    reset(position) {
      hero.health = config.hero.health;
      sinceHit = 99;
      hero.alive = true;
      hero.invulnerable = false;
      hero.position.copy(position);
      attack = null;
      heavy = null;
      dodge = null;
      hurt = 0;
      shield = 0;
      hero.fury = 0;
      hero.sandals = 0;
      hero.disarm();
      hero.crouching = false;
      character.stand();
      character.play('Idle_4', { fade: 0 });
    },
    character,
    sickle,
    sickleHolder,
    position: group.position,
    facing: 0, // which way he faces, as an angle
    hits: 0, // cuts that have landed (handy for testing)
    onHit: null, // set by the game: called with (soldier, isFinisher) each time a cut lands
    invulnerable: false, // true while rolling: blows pass through him
    leftSickle,
    attacking: () => attack !== null || heavy !== null || swing !== null || shooting > 0,
    sandals: 0, // seconds left wearing espardenyes
    weapon: null, // a weapon picked up: { kind: 'destral', time } or { kind: 'trabuc', shots }
    onShoot: null, // set by the game: called with the muzzle position and direction when the trabuc fires
    // Picking up a weapon: it replaces the sickles until it is spent.
    arm(kind) {
      attack = null;
      heavy = null;
      swing = null;
      hero.weapon = kind === 'destral' ? { kind, time: config.destral.lasts } : { kind, shots: config.trabuc.shots };
      showWeapon(kind);
    },
    disarm() {
      hero.weapon = null;
      swing = null;
      shooting = 0;
      showWeapon(null);
    },
    // A long drink from the porró.
    heal(amount) {
      hero.health = Math.min(config.hero.health, hero.health + amount);
    },
    dodging: () => dodge !== null,
    update(dt, input, cameraYaw, colliders = [], enemies = [], allies = []) {
      friends = allies;
      hero.step(dt, input, cameraYaw, colliders, enemies);
      contactShadow.update();
    },
    step(dt, input, cameraYaw, colliders, enemies) {
      character.update(dt);
      hero.fury = Math.max(0, hero.fury - dt);
      hero.sandals = Math.max(0, hero.sandals - dt);
      if (hero.weapon && hero.weapon.kind === 'destral') {
        hero.weapon.time -= dt;
        if (hero.weapon.time <= 0 && !swing) hero.disarm();
      }
      shield = Math.max(0, shield - dt);
      // Left alone for a few seconds, he gets his strength back.
      sinceHit += dt;
      if (hero.alive && sinceHit > config.hero.regenDelay) hero.health = Math.min(config.hero.health, hero.health + config.hero.regenRate * dt);
      if (!hero.alive) {
        character.settle(dt);
        return;
      }
      if (hurt > 0) {
        hurt -= dt;
        resolveCollisions(colliders, enemies);
        return;
      }

      if (attack || heavy || dodge) hero.crouching = false;
      dodgeRest = Math.max(0, dodgeRest - dt);
      // A roll can interrupt the sickle combo, but not the heavy swing.
      // The heavy swing is a commitment: once it starts he cannot roll until the blade has come through.
      const committed = heavy && !heavy.landed;
      if (input.dodgePressed && !dodge && dodgeRest === 0 && !committed) startDodge(input, cameraYaw);
      if (dodge) {
        updateDodge(dt, colliders, enemies);
        if (dodge) return;
      }

      // With a picked-up weapon, left click uses it (the sickle moves wait until it is spent).
      if (hero.weapon) {
        if (swing) {
          updateSwing(dt, colliders, enemies);
          if (swing) return;
        }
        if (shooting > 0) {
          shooting -= dt;
          if (shooting > 0) return;
          if (hero.weapon.kind === 'trabuc' && hero.weapon.shots <= 0) hero.disarm();
        }
        if (hero.weapon && input.attackPressed) {
          if (hero.weapon.kind === 'destral') startSwing(enemies);
          else fireTrabuc(enemies, colliders);
          return;
        }
      }

      if (!hero.weapon && !heavy && !attack && input.heavyPressed) startHeavy(enemies);
      if (heavy) {
        updateHeavy(dt, colliders, enemies);
        if (heavy) return;
      }

      if (!hero.weapon && !attack && input.attackPressed) startCut(0);
      if (attack) {
        updateAttack(dt, input, colliders, enemies);
        if (attack) return;
      }

      // Crouch (hold C or left Ctrl): he drops to one knee and stays put.
      if (input.keys.has('KeyC') || input.keys.has('ControlLeft')) {
        if (!hero.crouching) {
          hero.crouching = true;
          character.play(config.hero.crouch, { fade: 0.25 });
        }
        return;
      }
      hero.crouching = false;

      const move = input.moveAxis();
      const pace = character.play(move.active ? 'Running' : 'Idle_4', { fade: 0.22 });
      if (pace) pace.timeScale = move.active ? boost() : 1; // his legs keep up with him in Fury
      if (!move.active) return;

      // Turn the key direction into a world direction, relative to the camera.
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      const dx = move.x * cos - move.y * sin;
      const dz = -move.x * sin - move.y * cos;
      hero.position.x += dx * config.hero.runSpeed * boost() * dt;
      hero.position.z += dz * config.hero.runSpeed * boost() * dt;
      resolveCollisions(colliders, enemies);

      // Turn smoothly toward the direction of travel.
      turnToward(Math.atan2(-dx, -dz), dt);
    },
  };
  return hero;
}
