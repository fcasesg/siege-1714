import * as THREE from 'three';
import { config } from './config.js';
import { loadCharacter, addContactShadow, addLowDetail } from './character.js';
import { loadMusket, holdInBothHands } from './weapons.js';
import { rayToBox, lineBlocked, collidersIn } from './geometry.js';
import { crowdKind, crowdShadow } from './crowd.js';

// The Bourbon line infantryman (off-white coat, red cuffs, black tricorn).
// He advances on the hero, stops, draws back and lunges with the bayonet.
const GUARD = 'Rifle_Turn_Left'; // its first moment is a two-handed low guard
const ADVANCE = 'Running_with_musket'; // made at load: legs of Running, arms of Run_and_Shoot
const RUN_SPEED = 2.8; // metres per second the Running animation's legs cover at normal speed
const LUNGE = 'Rifle_Charge'; // the bayonet charge
const AIM = 'Rifle_Aim_Turn_Right'; // its first moment has the musket at the shoulder
const RELOAD = 'Standing_Reload';
const RETREAT = 'Walk_Backward_While_Shooting'; // stepping back with the musket up

// Push a round body back out of any solid box it has walked into.
const nearBoxes = [];
const wallBoxes = [];
function pushOut(position, radius, colliders) {
  for (const box of collidersIn(colliders, position.x - radius, position.z - radius, position.x + radius, position.z + radius, nearBoxes)) {
    if (box.heroOnly) continue;
    const nx = Math.max(box.minX, Math.min(position.x, box.maxX));
    const nz = Math.max(box.minZ, Math.min(position.z, box.maxZ));
    const ox = position.x - nx;
    const oz = position.z - nz;
    const d = Math.hypot(ox, oz);
    if (d >= radius || d < 1e-6) continue;
    position.x = nx + (ox / d) * radius;
    position.z = nz + (oz / d) * radius;
  }
}


// side: 'bourbon' (the attackers) or 'coronela' (the city's militia, on the hero's side).
// Where the player's hero is, set by the game each frame: soldiers near him are drawn in full detail.
export const viewer = new THREE.Vector3();

export async function createSoldier(scene, { side = 'bourbon' } = {}) {
  const group = new THREE.Group();
  group.visible = false; // he waits out of sight until a wave sends him in
  scene.add(group);

  // Each side has its own model: the Bourbon line infantryman, and the owner's Coronela
  // militiaman. Both carry the same set of animations, so the same fighting code drives both.
  // The militia come in several uniforms (one model file each); each man is one of them at random.
  const looks = config.allies.models;
  const file = side === 'coronela' ? looks[Math.floor(Math.random() * looks.length)] : 'bourbon_infantryman';
  const character = await loadCharacter(`assets/models/${file}.glb`, { castShadow: false });
  character.model.rotation.y = Math.PI;
  await addLowDetail(character.model, config.crowd.lightKeep);
  // Some files name an animation with "_inplace" on the end; answer to the plain name too.
  for (const name of Object.keys(character.actions)) {
    const plain = name.replace(/_inplace$/, '');
    if (plain !== name && !character.actions[plain]) character.actions[plain] = character.actions[name];
  }
  // A real running stride (Running) with the musket held levelled (Run_and_Shoot's arms).
  character.combine(ADVANCE, 'Running', 'Run_and_Shoot');
  const materials = [];
  character.model.traverse((o) => {
    if (o.isMesh) materials.push(o.material);
  });
  group.add(character.model);
  // On guard: musket held low in both hands, bayonet forward.
  const guard = (fade) => character.hold(GUARD, 0, fade);
  guard(0);
  character.update(0);
  const musket = await loadMusket();
  musket.traverse((o) => {
    if (o.isMesh) o.castShadow = false; // like his body: a contact shadow only
  });
  holdInBothHands(character, musket);
  const musketRest = musket.position.clone(); // where it sits in his hand when not thrusting
  // Away from the hero he is drawn in the crowd (crowd.js); close to him, as himself.
  const kind = await crowdKind(file, character, musket, scene);
  let inCrowd = false;
  const crowdMatrix = new THREE.Matrix4();
  function joinCrowd(join) {
    if (join === inCrowd) return;
    inCrowd = join;
    if (join) group.remove(character.model);
    else {
      group.add(character.model);
      character.update(0);
    }
    contactShadow.setVisible(!join && group.visible);
  }
  guard(0);
  character.update(0);
  let animWait = 0; // animation time saved up while he is updated less often (out of sight)
  let thrust = 0; // how far the musket is pushed forward through his hands right now
  const muzzle = new THREE.Vector3();

  // His health, shown as a small bar over his head.
  const barCanvas = document.createElement('canvas');
  barCanvas.width = 96;
  barCanvas.height = 12;
  const barTexture = new THREE.CanvasTexture(barCanvas);
  const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: barTexture, depthWrite: false, fog: false }));
  bar.scale.set(0.75, 0.094, 1);
  bar.position.y = 2.08;
  bar.renderOrder = 5;
  group.add(bar);
  let barShows = -1;
  function drawBar() {
    if (barShows === soldier.health) return;
    barShows = soldier.health;
    const ctx = barCanvas.getContext('2d');
    ctx.clearRect(0, 0, 96, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, 0, 96, 12);
    ctx.fillStyle = side === 'coronela' ? '#3c6db0' : '#b3261a';
    ctx.fillRect(2, 2, 92 * Math.max(0, soldier.health) / config.soldier.health, 8);
    barTexture.needsUpdate = true;
  }

  const contactShadow = addContactShadow(scene, character);
  contactShadow.setVisible(false);
  const soldier = {
    group,
    character,
    side,
    position: group.position,
    foe: null, // whom he is fighting right now (the hero, or a man of the other side)
    chooseFoe: null, // set by whoever commands him: picks his foe each moment (null: he has none)
    post: null, // a spot to hold when he has no foe (militia only)
    postFacing: 0, // which way to face at his post (0: towards the wall)
    crouching: false,
    fear: 0, // seconds left running in fear (the timbal)
    feared: new THREE.Vector3(), // what he is running from
    radius: config.soldier.radius,
    health: config.soldier.health,
    alive: false,
    active: false, // false while he waits, unseen, for his wave
    inView: true, // whether the player can see him; unseen soldiers attack less often
    squad: null, // set by the wave director: decides who may strike or shoot right now
    route: [], // spots he must run through first (the way in through the breach)
    nav: null, // set by the game: (x, z, foe) => which way to head to reach the foe through the streets, or null
    navHome: null, // set by the game for the militia: (x, z) => which way to head for the square
    sentry: false, // one of the firing line outside the wall: he holds his post and only shoots
    blocked: 0, // how long something has been in his way
    detour: 0, // time left going round an obstacle
    detourSide: 1, // which way round he is trying
    deadFor: 0,
    reacting: 0, // time left in the flinch animation
    facing: 0, // which way he faces, as an angle
    turning: null, // the turn in progress while he steps round to face the hero
    state: 'guard', // guard, advance, retreat, windup, lunge, recover, aim or reload
    loaded: true, // whether his musket has a ball in it
    onFire: null, // set by the game: called with the muzzle position and direction when he shoots
    timer: 0, // time left in the current windup, lunge or recovery
    rest: 1, // time before he may attack again
    rank: Infinity, // his place in order of distance from the hero (set by the game each frame)
    struck: false, // whether this lunge has already wounded the hero
    lean: 0, // how far he is leaning back (-) or forward (+)
    flash: 0, // time left glowing pale after a hit
    shove: new THREE.Vector3(), // distance still to slide back after a hit
    // A blow or ball from a man of the other side, in the hero's terms (out of 100).
    // Returns true, as the hero's own does when a blow lands.
    takeHit(damage, fromX, fromZ) {
      if (!soldier.alive) return false;
      soldier.hit(Math.max(1, Math.round(damage / 5)), fromX, fromZ, 0.3);
      return true;
    },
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
      // A blow knocks him out of his preparation, but not out of a lunge already under way.
      if (soldier.state !== 'lunge') {
        soldier.state = 'guard';
        soldier.rest = Math.max(soldier.rest, 0.5);
      }
      if (soldier.health <= 0) {
        soldier.alive = false;
        soldier.deadFor = 0;
        character.play('Dead', { loop: false, fade: 0.1 });
      } else {
        character.play(['Hit_Reaction', 'Hit_Reaction_1', 'Hit_Reaction_to_Waist'][soldier.health % 3], { loop: false, fade: 0.06, speed: 1.6 });
        soldier.reacting = 0.6;
      }
    },
    // Send him into the fight at a given spot, fresh. `goal` is a point he runs to first.
    spawn(position, route = [], sentry = false) {
      soldier.active = true;
      soldier.alive = true;
      soldier.health = config.soldier.health;
      soldier.position.copy(position);
      soldier.shove.set(0, 0, 0);
      soldier.state = 'guard';
      soldier.rest = 1 + Math.random();
      soldier.loaded = true;
      soldier.reacting = 0;
      soldier.turning = null;
      soldier.deadFor = 0;
      soldier.furyCounted = false;
      soldier.fear = 0;
      soldier.order = null;
      soldier.wasInLine = false;
      soldier.route = route.map((p) => p.clone());
      soldier.pursuer = false;
      soldier.sentry = sentry;
      soldier.blocked = 0;
      soldier.detour = 0;
      soldier.facing = 0;
      group.rotation.y = 0;
      character.stand();
      group.visible = true;
      contactShadow.setVisible(!inCrowd);
      guard(0);
    },
    // Take him off the field (also clears away his body).
    remove() {
      soldier.active = false;
      soldier.alive = false;
      group.visible = false;
      contactShadow.setVisible(false);
    },
    update(dt, hero, colliders = []) {
      if (!soldier.active) return;
      // Whom to fight: the hero, unless his commander chooses for him. Nobody at all:
      // he holds his post (a stand-in foe that is never alive marks where it is).
      let foe = soldier.chooseFoe ? soldier.chooseFoe(hero) : hero;
      if (!foe) foe = { position: soldier.post || soldier.position, alive: false };
      soldier.foe = foe;
      soldier.step(dt, foe, colliders);
      // Lean back before the thrust and forward into it.
      const wantLean = soldier.state === 'windup' ? -0.16 : soldier.state === 'lunge' ? 0.22 : 0;
      soldier.lean += (wantLean - soldier.lean) * (1 - Math.exp(-14 * dt));
      character.model.rotation.x = -soldier.lean;
      // In the lunge he drives the musket forward through his hands; then draws it back.
      const wantThrust = soldier.state === 'lunge' ? config.soldier.thrust : soldier.state === 'windup' ? -0.12 : 0;
      thrust += (wantThrust - thrust) * (1 - Math.exp(-(soldier.state === 'lunge' ? 30 : 8) * dt));
      musket.position.copy(musketRest);
      musket.translateX(thrust);
      bar.visible = soldier.alive && !soldier.sentry && soldier.rank < config.crowd.bars;
      if (bar.visible) drawBar();
      if (!inCrowd) {
        contactShadow.update();
        return;
      }
      if (!group.visible) return;
      group.updateMatrix();
      character.model.updateMatrix();
      crowdMatrix.multiplyMatrices(group.matrix, character.model.matrix);
      const action = character.current();
      if (action) kind.push(crowdMatrix, action.getClip().name, action.time, soldier.rank > config.crowd.nearRanks);
      crowdShadow(soldier.position.x, soldier.position.z);
    },
    step(dt, hero, colliders) {
      const heroPosition = hero.position;
      // Animating a body costs time. One the player cannot see, or a body that has lain
      // still a while, is animated every third frame only, which nobody can tell.
      animWait += dt;
      const settled = !soldier.alive && soldier.deadFor > 2.5;
      // Far off (more than 22 m from the hero), every other frame is plenty too.
      const far = Math.hypot(hero.position.x - soldier.position.x, hero.position.z - soldier.position.z) > 22;
      // Full detail only close to the player's hero (the camera follows him); a lighter body beyond.
      const fromViewer = Math.hypot(viewer.x - soldier.position.x, viewer.z - soldier.position.z);
      // Only the nearest few men to the hero are drawn as themselves; the rest, in the crowd.
      joinCrowd(!(soldier.rank < config.crowd.closeUp && fromViewer < config.crowd.fullDetail));
      if (inCrowd) {
        character.advance(animWait);
        animWait = 0;
      } else if ((soldier.inView && !settled && !far) || animWait > (settled ? 0.5 : far && soldier.inView ? 0.03 : 0.045)) {
        character.update(animWait);
        animWait = 0;
      }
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
        soldier.deadFor += dt; // his body lies where it fell until the next wave
        if (!inCrowd) character.settle(dt);
        return;
      }
      if (soldier.reacting > 0) {
        soldier.reacting -= dt;
        if (soldier.reacting <= 0) guard(0.25);
      }
      if (soldier.reacting > 0) return; // no turning while he is flinching

      const c = config.soldier;
      const toHeroX = heroPosition.x - soldier.position.x;
      const toHeroZ = heroPosition.z - soldier.position.z;
      const distance = Math.hypot(toHeroX, toHeroZ);
      const want = Math.atan2(-toHeroX, -toHeroZ);
      const diff = Math.atan2(Math.sin(want - soldier.facing), Math.cos(want - soldier.facing));
      const face = (speed) => {
        soldier.facing += Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
        group.rotation.y = soldier.facing;
      };
      // Soldiers the player cannot see take much longer between attacks.
      soldier.rest = Math.max(0, soldier.rest - dt * (soldier.inView ? 1 : 0.6));
      soldier.timer -= dt;

      if (soldier.state === 'windup') {
        // Drawing back. He still follows the hero for the first half, then commits to a line.
        if (soldier.timer > c.windup * 0.5) face(3);
        if (soldier.timer <= 0) {
          soldier.state = 'lunge';
          soldier.timer = c.lungeTime;
          soldier.struck = false;
          character.play(LUNGE, { fade: 0.06, speed: 1 });
        }
        return;
      }
      if (soldier.state === 'lunge') {
        // He drives forward, but pulls up a bayonet's length short of running into the hero.
        if (distance > c.closest) {
          soldier.position.x -= Math.sin(soldier.facing) * c.lungeSpeed * dt;
          soldier.position.z -= Math.cos(soldier.facing) * c.lungeSpeed * dt;
          pushOut(soldier.position, soldier.radius, colliders);
        }
        // The bayonet wounds the hero if he is in front and within reach, unless he is rolling.
        // No bayonet reaches across a barricade or round a wall.
        if (!soldier.struck && distance < c.reach && Math.abs(diff) < c.aim && hero.takeHit
          && !lineBlocked(soldier.position.x, soldier.position.z, heroPosition.x, heroPosition.z, colliders)) {
          soldier.struck = hero.takeHit(c.damage, soldier.position.x, soldier.position.z);
        }
        if (soldier.timer <= 0) {
          soldier.state = 'recover';
          soldier.timer = c.recover;
          guard(0.2);
        }
        return;
      }
      if (soldier.state === 'aim') {
        const shot = c.shot;
        // He follows the hero with the musket until just before he fires.
        if (soldier.timer > shot.lockTime) face(4);
        if (!soldier.sentry && hero.alive !== false && distance < c.attackRange + 1.5 && !lineBlocked(soldier.position.x, soldier.position.z, heroPosition.x, heroPosition.z, colliders)) {
          soldier.state = 'guard'; // the hero has closed in: no time to shoot
          guard(0.2);
        } else if (soldier.timer <= 0) {
          soldier.loaded = false;
          // No musket shoots perfectly true: the ball strays a little from his aim,
          // more in the early waves than the later ones.
          const stray = soldier.squad ? soldier.squad.aimError(soldier) : 0;
          const line = soldier.facing + (Math.random() * 2 - 1) * stray;
          const dirX = -Math.sin(line);
          const dirZ = -Math.cos(line);
          if (inCrowd) muzzle.set(soldier.position.x + dirX * 0.9, 1.45, soldier.position.z + dirZ * 0.9);
          else {
            musket.updateWorldMatrix(true, false);
            musket.localToWorld(muzzle.set(0.53, 0.03, 0));
          }
          if (soldier.onFire) soldier.onFire(muzzle, dirX, dirZ);
          // The ball flies straight along his aim and strikes the first thing in its way:
          // a wall, another soldier (crossfire), cover the hero is crouched behind, or the hero.
          const along = toHeroX * dirX + toHeroZ * dirZ;
          const aside = Math.abs(toHeroX * dirZ - toHeroZ * dirX);
          let target = along > 0 && aside < shot.spread ? hero : null;
          let reach = target ? along : Infinity;
          for (const other of soldier.squad ? soldier.squad.soldiers : []) {
            if (other === soldier || !other.active || !other.alive) continue;
            const ox = other.position.x - soldier.position.x;
            const oz = other.position.z - soldier.position.z;
            const far = ox * dirX + oz * dirZ;
            if (far > 0.6 && far < reach && Math.abs(ox * dirZ - oz * dirX) < 0.45) {
              target = other;
              reach = far;
            }
          }
          for (const box of colliders) {
            if (box.heroOnly || box.stone) continue;
            const cut = rayToBox(soldier.position.x, soldier.position.z, dirX, dirZ, box, box.low ? 0.35 : 0);
            if (cut === null || cut.near > reach) continue;
            // A wall stops any ball. Low cover only saves a man crouched close behind it
            // (measured from the far side of the cover, however thick it is).
            const sheltered = target === hero && !!hero.crouching && reach - cut.far < 2.5;
            if (!box.low || sheltered) target = null;
          }
          if (target === hero) {
            // A militiaman's ball kills a Bourbon outright (30 is a whole soldier's health in hero terms).
            const damage = soldier.order ? config.volley.damage : soldier.side === 'coronela' ? 30 : shot.damage;
            if (hero.takeHit) hero.takeHit(damage, soldier.position.x, soldier.position.z);
          } else if (target) target.hit(3, soldier.position.x, soldier.position.z); // a ball takes half a soldier's health
          soldier.state = 'recover';
          soldier.timer = 0.7;
        }
        return;
      }
      if (soldier.state === 'reload') {
        const action = character.current();
        if (!soldier.sentry && hero.alive !== false && distance < c.shot.range * 0.7 && !lineBlocked(soldier.position.x, soldier.position.z, heroPosition.x, heroPosition.z, colliders)) {
          soldier.state = 'guard'; // the hero is coming: stop loading and meet him with the bayonet
          guard(0.2);
        } else if (!action.isRunning() || action.time >= action.getClip().duration - 0.05) {
          soldier.loaded = true;
          soldier.state = 'guard';
          guard(0.25);
        }
        return;
      }
      if (soldier.state === 'recover') {
        if (soldier.timer <= 0) {
          soldier.state = 'guard';
          soldier.rest = c.rest[0] + Math.random() * (c.rest[1] - c.rest[0]);
          guard(0.25);
        }
        return;
      }

      // A turn on the spot, once started, plays to its end.
      if (soldier.turning) {
        const turn = soldier.turning;
        const done = !turn.action.isRunning() || turn.action.time >= character.turns[turn.name].duration - 0.02;
        const progress = done ? 1 : character.turnProgress(turn.name, turn.action.time);
        soldier.facing = turn.from + turn.angle * progress;
        group.rotation.y = soldier.facing;
        if (done) {
          soldier.turning = null;
          guard(0.25);
        }
        return;
      }

      const heroAlive = hero.alive !== false;
      const squad = soldier.squad;

      // Run towards a heading. If something solid stops him, he goes round it:
      // he turns aside for a moment, and tries the other way if that fails too.
      const run = (heading, stepLength) => {
        if (soldier.detour > 0) {
          soldier.detour -= dt;
          heading += soldier.detourSide * 1.35;
        }
        const turn = Math.atan2(Math.sin(heading - soldier.facing), Math.cos(heading - soldier.facing));
        soldier.facing += Math.sign(turn) * Math.min(Math.abs(turn), 7 * dt);
        group.rotation.y = soldier.facing;
        const beforeX = soldier.position.x;
        const beforeZ = soldier.position.z;
        soldier.position.x -= Math.sin(soldier.facing) * stepLength;
        soldier.position.z -= Math.cos(soldier.facing) * stepLength;
        pushOut(soldier.position, soldier.radius, colliders);
        const moved = Math.hypot(soldier.position.x - beforeX, soldier.position.z - beforeZ);
        if (moved < stepLength * 0.45) soldier.blocked += dt;
        else soldier.blocked = Math.max(0, soldier.blocked - dt * 2);
        if (soldier.blocked > 0.2) {
          soldier.blocked = 0;
          soldier.detourSide = soldier.detour > 0 ? -soldier.detourSide : (Math.random() < 0.5 ? -1 : 1);
          soldier.detour = 1.1;
        }
      };
      const running = () => {
        if (soldier.state !== 'advance') {
          soldier.state = 'advance';
          character.play(ADVANCE, { fade: 0.2, speed: c.walkSpeed / RUN_SPEED }); // legs keep time with the ground covered
        }
      };
      // Is there a wall or a house between him and the hero? (Low cover does not count.)
      const wallBetween = () => {
        const dirX = toHeroX / (distance || 1);
        const dirZ = toHeroZ / (distance || 1);
        for (const box of collidersIn(colliders, soldier.position.x, soldier.position.z, heroPosition.x, heroPosition.z, wallBoxes)) {
          if (box.heroOnly || box.low || box.stone) continue;
          const cut = rayToBox(soldier.position.x, soldier.position.z, dirX, dirZ, box);
          if (cut && cut.near < distance) return true;
        }
        return false;
      };

      // Struck with fear (the timbal): he turns and runs from the hero until it passes.
      if (soldier.fear > 0) {
        soldier.fear -= dt;
        soldier.route.length = 0;
        if (soldier.order) soldier.order = null;
        running();
        run(Math.atan2(soldier.position.x - soldier.feared.x, soldier.position.z - soldier.feared.z) + Math.PI, c.enterSpeed * dt);
        return;
      }
      // A militiaman with nobody to fight goes back to his post and stands ready there.
      if (!heroAlive && soldier.post) {
        const px = soldier.post.x - soldier.position.x;
        const pz = soldier.post.z - soldier.position.z;
        if (Math.hypot(px, pz) > 0.8) {
          running();
          run(Math.atan2(-px, -pz), Math.min(c.walkSpeed * dt, Math.hypot(px, pz)));
          return;
        }
        if (soldier.state === 'advance') {
          soldier.state = 'guard';
          guard(0.2);
        }
        const turn = Math.atan2(Math.sin(soldier.postFacing - soldier.facing), Math.cos(soldier.postFacing - soldier.facing));
        soldier.facing += Math.sign(turn) * Math.min(Math.abs(turn), 2 * dt);
        group.rotation.y = soldier.facing;
        if (!soldier.loaded && soldier.state !== 'reload') {
          soldier.state = 'reload';
          character.play(RELOAD, { loop: false, fade: 0.25, speed: c.shot.reloadSpeed });
        }
        return;
      }

      if (soldier.sentry) {
        // The firing line outside the wall. He keeps his post and shoots only at a man who has come out past the breach.
        if (!heroAlive || !squad || !squad.trespass()) {
          if (soldier.state !== 'guard') {
            soldier.state = 'guard';
            guard(0.3);
          }
          return;
        }
        if (Math.abs(diff) > 0.3) {
          face(4);
          return;
        }
        if (soldier.rest > 0 || wallBetween()) return;
        if (soldier.loaded) {
          soldier.state = 'aim';
          soldier.timer = c.shot.aimTime * 0.8;
          character.hold(AIM, 0, 0.3);
        } else {
          soldier.state = 'reload';
          character.play(RELOAD, { loop: false, fade: 0.25, speed: c.shot.reloadSpeed });
        }
        return;
      }

      if (soldier.route.length) {
        // First get inside: run through the breach, point by point, unless the hero is right there.
        const next = soldier.route[0];
        const gx = next.x - soldier.position.x;
        const gz = next.z - soldier.position.z;
        if (Math.hypot(gx, gz) < 0.9) soldier.route.shift();
        if (distance < 3) soldier.route.length = 0;
        if (soldier.route.length) {
          // He comes in at a full run. A militiaman coming up from the streets finds his
          // way to the square round the houses, then goes straight to his spot.
          if (soldier.state !== 'enter') {
            soldier.state = 'enter';
            character.play(ADVANCE, { fade: 0.2, speed: c.enterSpeed / RUN_SPEED });
          }
          let heading = Math.atan2(-gx, -gz);
          if (soldier.navHome && lineBlocked(soldier.position.x, soldier.position.z, next.x, next.z, colliders)) {
            const h = soldier.navHome(soldier.position.x, soldier.position.z);
            if (h !== null) heading = h;
          }
          run(heading, c.enterSpeed * dt);
          return;
        }
      }
      // In a volley line: hold the spot, load, present the musket and wait for the word
      // to fire (given by the director, to the whole line at once). He breaks ranks if
      // the hero comes at him.
      if (soldier.order) {
        if (!heroAlive || distance < c.attackRange + 2) {
          soldier.order = null;
        } else {
          if (!soldier.loaded) {
            if (soldier.state !== 'reload') {
              soldier.state = 'reload';
              character.play(RELOAD, { loop: false, fade: 0.25, speed: c.shot.reloadSpeed });
            }
            return;
          }
          if (Math.abs(diff) > 0.3) {
            face(4);
            return;
          }
          soldier.state = 'aim';
          soldier.timer = 1e9; // until the word is given
          character.hold(AIM, 0, 0.3);
          return;
        }
      }
      // Cover between them (a barricade, gabions) that his bayonet cannot reach across.
      const behindCover = heroAlive && distance < c.shot.range
        && lineBlocked(soldier.position.x, soldier.position.z, heroPosition.x, heroPosition.z, colliders);
      // He shoots when the hero is too far off to charge, or when he is close but behind
      // cover: then the musket ball goes over it, unless the hero is crouched right behind.
      // Beyond a musket's real reach he does not stand and shoot: he comes after the hero.
      if (heroAlive && distance < c.shot.farthest && (distance > c.shot.range || (behindCover && soldier.loaded)) && !wallBetween()) {
        // Too far to charge: shoot if the musket is loaded, otherwise load it.
        if (Math.abs(diff) > 0.5) {
          face(4);
          return;
        }
        if (soldier.loaded && squad && !squad.mayShoot(soldier)) {
          // Someone else is taking the shot: close in instead of standing about.
        } else if (soldier.loaded) {
          soldier.state = 'aim';
          soldier.timer = c.shot.aimTime;
          character.hold(AIM, 0, 0.3);
          return;
        } else {
          soldier.state = 'reload';
          character.play(RELOAD, { loop: false, fade: 0.25, speed: c.shot.reloadSpeed });
          return;
        }
      }
      // Cover between them (the barricade, gabions): the bayonet cannot reach across,
      // so he keeps coming and goes round it rather than thrusting at the cover.
      const coverBetween = behindCover && distance < c.attackRange + 1.5;
      if (heroAlive && (distance > c.attackRange || coverBetween)) {
        // Advance on him at a run. With a house or a barricade in the way he finds his
        // way round through the streets (see nav.js), instead of pressing into the wall.
        let heading = want;
        if (soldier.nav && (coverBetween || behindCover || distance > c.shot.farthest || wallBetween())) {
          const h = soldier.nav(soldier.position.x, soldier.position.z, hero);
          if (h !== null) heading = h;
        }
        running();
        run(heading, heading !== want || coverBetween ? c.walkSpeed * dt : Math.min(c.walkSpeed * dt, distance - c.attackRange + 0.05));
        return;
      }
      if (heroAlive && distance < c.attackRange - 0.8) {
        // Too close to use the bayonet: give ground, musket up, until there is room again.
        if (soldier.state !== 'retreat') {
          soldier.state = 'retreat';
          character.play(RETREAT, { fade: 0.2, speed: c.backSpeed / 0.9 });
        }
        face(5);
        soldier.position.x += Math.sin(soldier.facing) * c.backSpeed * dt;
        soldier.position.z += Math.cos(soldier.facing) * c.backSpeed * dt;
        pushOut(soldier.position, soldier.radius, colliders);
        return;
      }
      if (soldier.state === 'advance' || soldier.state === 'retreat' || soldier.state === 'enter') {
        soldier.state = 'guard';
        guard(0.2);
      }
      // On guard at striking distance. If the hero has got well round him, step round to face him.
      if (Math.abs(diff) > c.turnStart) {
        const name = diff > 0 ? 'Rifle_Turn_Left' : 'Rifle_Aim_Turn_Right';
        const action = character.play(name, { loop: false, fade: 0.15, speed: c.turnSpeed });
        soldier.turning = { name, action, from: soldier.facing, angle: diff };
        return;
      }
      face(2.5);
      if (heroAlive && soldier.rest === 0 && Math.abs(diff) < 0.35 && (!squad || squad.mayStrike(soldier))) {
        soldier.state = 'windup';
        soldier.timer = c.windup;
        guard(0.1);
      }
    },
  };
  return soldier;
}
