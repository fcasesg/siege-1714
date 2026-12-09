import * as THREE from 'three';
import { config } from './config.js';
import { createInput } from './input.js';
import { createFollowCamera } from './camera.js';
import { createHero } from './hero.js';
import { createArena } from './arena.js';
import { createWaves } from './waves.js';
import { createBlood, createGunfire } from './effects.js';
import { createPanel } from './panel.js';
import { createBombardment } from './bombard.js';
import { createAllies } from './allies.js';
import { createDrops } from './drops.js';
import { loadModel } from './models.js';
import { createMusic } from './music.js';
import { createPickupFx } from './pickupfx.js';
import { createNav } from './nav.js';
import { viewer } from './soldier.js';
import { crowdBegin, crowdEnd, rankCrowd } from './crowd.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.render.maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true; // lets the opening's whole wall be trimmed to fit the gap
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const arena = await createArena(scene);
const hero = await createHero(scene);
hero.position.copy(arena.heroStart);
// The soldiers, who keep coming through the breach.
const waves = await createWaves(scene, arena.breach);
const enemies = waves.soldiers;
// The Coronela militia, on the hero's side.
const allies = await createAllies(scene, enemies, arena.reinforcements);
// The way through the streets: Bourbons chasing the hero go round the houses to reach
// him, and militia coming up from the streets find their way to the square.
const nav = createNav(arena.colliders, config.nav.bounds);
const toHero = nav.live();
const toSquare = nav.fixed(0, 8);
for (const e of enemies) e.nav = (x, z, foe) => (foe === hero ? toHero.heading(x, z) : null);
for (const s of allies.soldiers) s.navHome = (x, z) => toSquare.heading(x, z);
allies.home = toSquare;
waves.friends = allies.soldiers;
allies.restart(waves.strength());
const everyone = [...enemies, ...allies.soldiers]; // all who can be caught by a cannonball
const ranked = [...everyone, ...waves.sentries]; // everyone drawn on the field, nearest first
const rig = createFollowCamera();
allies.camera = rig.camera; // fresh militia appear only where it is not looking
rig.snapTo(hero.position);
const input = createInput(renderer.domElement);
const blood = createBlood(scene);
const gunfire = createGunfire(scene);
for (const e of [...enemies, ...waves.sentries, ...allies.soldiers]) e.onFire = (muzzle, dirX, dirZ) => gunfire.fire(muzzle.x, muzzle.y, muzzle.z, dirX, dirZ);
createPanel(config);
// The trabuc's blast: smoke and flash from the muzzle, and a jolt.
hero.onShoot = (x, y, z, dirX, dirZ) => {
  gunfire.fire(x, y, z, dirX, dirZ);
  rig.shake(0.18);
};
// The besiegers' guns, firing into the square.
const bombard = createBombardment(scene, {
  minX: -config.arena.width / 2 + 2, maxX: config.arena.width / 2 - 2,
  minZ: arena.breach.z + 4, maxZ: config.arena.depth / 2 - 3,
  breachZ: arena.breach.z, wayHalf: config.arena.breachPath / 2,
}, arena.colliders);
const onImpact = (x, z, distance) => rig.shake(Math.max(0.04, 0.45 - distance * 0.025));

// Words shown large for a moment: commands shouted across the square, Fury, the quatre barres.
const callEl = document.getElementById('call');
let callFor = 0;
function showCall(text) {
  callEl.textContent = text;
  callFor = 1.6;
}

// "Desperta ferro!" (Fury in the code): kills come close together, he is lifted for a few seconds. Shown by the yellow
// bar above his health: it fills with the kill streak and drains while Fury lasts.
const furyEl = document.getElementById('fury');
const furyFill = document.getElementById('furybar').appendChild(document.createElement('i'));
let recentKills = []; // when his recent kills happened
// Battle-hardened: the quatre barres beside the bars.
const hard = { bars: 0, kills: 0, armed: true };
const senyeraBars = [...document.querySelectorAll('#senyera i')];
function countKill() {
  const f = config.fury;
  const now = waves.time;
  recentKills = recentKills.filter((t) => now - t < f.within);
  recentKills.push(now);
  if (hero.fury === 0 && recentKills.length >= f.kills) {
    hero.fury = f.lasts;
    recentKills = [];
    showCall('Desperta ferro!');
  }
  if (hard.bars < 4 && ++hard.kills >= config.hardened.killsPerBar) {
    hard.kills = 0;
    hard.bars++;
    showCall(hard.bars === 4 ? 'Les quatre barres!' : 'Una barra més');
  }
}
function updateFury() {
  const f = config.fury;
  recentKills = recentKills.filter((t) => waves.time - t < f.within);
  const fill = hero.fury > 0 ? hero.fury / f.lasts : recentKills.length / f.kills;
  furyFill.style.width = `${Math.min(1, fill) * 100}%`;
  furyFill.style.background = hero.fury > 0 ? '#f0cc3a' : '#8f7a2c';
  furyEl.style.opacity = hero.fury > 0 ? 1 : 0;
  // Badly hurt: a bar is lost (once, until he has healed well again).
  const h = config.hardened;
  const share = hero.health / config.hero.health;
  if (hero.alive && hard.armed && hard.bars > 0 && share < h.loseBelow) {
    hard.bars--;
    hard.kills = 0;
    hard.armed = false;
    showCall('Has perdut una barra');
  }
  if (!hard.armed && share > h.rearmAbove) hard.armed = true;
  hero.hardened = 1 + hard.bars * h.speedPerBar;
  senyeraBars.forEach((el, i) => el.classList.toggle('on', i < hard.bars));
}

// What fallen Bourbons leave behind, and what picking each up does.
const drops = createDrops(scene);
const pickupFx = createPickupFx(scene);
const healthBar = document.getElementById('health');
function pickUp(kind) {
  // Shown, not written: each kind has its own effect (see pickupfx.js).
  pickupFx.play(kind, hero, { radius: config.timbal.radius });
  if (kind === 'porro') {
    healthBar.classList.remove('healed');
    void healthBar.offsetWidth; // restart the glow
    healthBar.classList.add('healed');
  }
  if (kind === 'porro') hero.heal(config.porro.heal);
  else if (kind === 'espardenyes') hero.sandals = config.espardenyes.lasts;
  else if (kind === 'timbal') {
    // The drum rolls: every Bourbon near enough turns and runs.
    for (const e of enemies) {
      if (!e.active || !e.alive) continue;
      if (Math.hypot(e.position.x - hero.position.x, e.position.z - hero.position.z) > config.timbal.radius) continue;
      e.fear = config.timbal.lasts;
      e.feared.copy(hero.position);
    }
    allies.help(config.timbal.help); // and the militia come running
    rig.shake(0.08);
  }
  else hero.arm(kind);
}

// What happens the instant a cut lands: freeze, shake, blood.
let hitStop = 0;
hero.onHit = (soldier, finisher) => {
  const f = config.feel;
  hitStop = finisher ? f.finisherHitStop : f.hitStop;
  rig.shake(finisher ? f.finisherShake : f.shake);
  const dx = soldier.position.x - hero.position.x;
  const dz = soldier.position.z - hero.position.z;
  const d = Math.hypot(dx, dz) || 1;
  blood.burst(soldier.position.x - (dx / d) * 0.2, 1.2, soldier.position.z - (dz / d) * 0.2, dx / d, dz / d, finisher ? f.blood * 2 : f.blood);
  if (!soldier.alive && !soldier.furyCounted) {
    soldier.furyCounted = true;
    countKill();
    drops.fromKill(soldier);
  }
};

// Health bar, the red edge that flashes when he is wounded, and the message when he falls.
const healthEl = document.getElementById('health');
const woundEl = document.getElementById('wound');
const fallenEl = document.getElementById('fallen');
const healthFill = healthEl.appendChild(document.createElement('i'));
let woundFlash = 0;
let fallenFor = 0;
hero.onHurt = (fromX, fromZ) => {
  woundFlash = 1;
  rig.shake(0.12);
  // He bleeds too: drops thrown away from the blow.
  const dx = hero.position.x - fromX;
  const dz = hero.position.z - fromZ;
  const d = Math.hypot(dx, dz) || 1;
  blood.burst(hero.position.x, 1.15, hero.position.z, dx / d, dz / d, config.feel.blood * 2);
};
waves.onCall = showCall; // words of command from the volley line
// The tally, top of the screen: how many have fallen to him and how long he has held.
const waveEl = document.getElementById('wave');
// The opening: a fixed shot of the Segador facing the wall; the mine goes off, the
// wall comes down in a cloud of dust, then the camera swings in behind him and the
// assault begins. Any key or click skips it.
const intro = { t: -1, blasted: false, jolt: 0 };
const introCamera = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
const stillInput = { keys: new Set(), lookX: 0, lookY: 0, attackPressed: false, heavyPressed: false, dodgePressed: false, moveAxis: () => ({ x: 0, y: 0, active: false }), endFrame() {} };
function startIntro() {
  intro.t = 0;
  intro.blasted = false;
  arena.showBreach(false);
  rig.yaw = 0;
  rig.pitch = config.camera.pitch;
  rig.snapTo(hero.position);
}
function endIntro() {
  if (!intro.blasted) arena.showBreach(true);
  intro.t = -1;
}
function updateIntro(dt) {
  const c = config.intro;
  intro.t += dt;
  const cam = rig.camera;
  const s = arena.heroStart;
  // A slow push in towards the wall, the hero standing in the foreground.
  const push = Math.min(intro.t, c.handover) * 0.35;
  introCamera.position.set(s.x + 1.9, 1.75, s.z + 3.6 - push);
  cam.position.copy(introCamera.position);
  cam.lookAt(0, 4.2, arena.breach.z);
  introCamera.quaternion.copy(cam.quaternion);
  if (!intro.blasted && intro.t >= c.blastAt) {
    intro.blasted = true;
    bombard.burst(0, 3, arena.breach.z, 3.2);
    arena.showBreach(true); // the swap happens behind the dust
    intro.jolt = c.shake;
  }
  // The blast's jolt, dying away.
  intro.jolt *= Math.exp(-4 * dt);
  const j = intro.jolt;
  if (intro.t >= c.handover) {
    // Swing from the opening shot to the usual view behind him.
    rig.update(dt, stillInput, hero.position, arena.occluders);
    const k = Math.min(1, (intro.t - c.handover) / c.blend);
    const e = k * k * (3 - 2 * k);
    cam.position.lerpVectors(introCamera.position, cam.position, e);
    cam.quaternion.slerpQuaternions(introCamera.quaternion, cam.quaternion, e);
    if (k >= 1) endIntro();
  }
  cam.position.x += (Math.random() - 0.5) * 2 * j;
  cam.position.y += (Math.random() - 0.5) * 2 * j;
}
const skipIntro = () => {
  if (intro.t >= 0 && intro.t < config.intro.handover) intro.t = config.intro.handover;
};
window.addEventListener('keydown', skipIntro);
window.addEventListener('mousedown', skipIntro);

function restart() {
  hero.reset(arena.heroStart);
  waves.restart();
  allies.restart(waves.strength());
  bombard.reset();
  drops.reset();
  music.restart();
  recentKills = [];
  Object.assign(hard, { bars: 0, kills: 0, armed: true });
  startIntro();
  fallenFor = 0;
  scored = false;
  fallenEl.style.opacity = 0;
}
// Pause: P, or Esc (which also frees the mouse). Everything stops until he resumes.
const pausedEl = document.getElementById('paused');
let paused = false;
function setPaused(on) {
  paused = on && hero.alive;
  pausedEl.style.display = paused ? 'flex' : 'none';
  if (paused && document.pointerLockElement) document.exitPointerLock();
}
function resume() {
  setPaused(false);
  renderer.domElement.requestPointerLock();
}
document.getElementById('resume').addEventListener('click', resume);
document.getElementById('restart').addEventListener('click', () => {
  restart();
  resume();
});
// Losing the mouse (Esc) in the middle of a fight pauses it.
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && hero.alive && waves.time > 0) setPaused(true);
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && !hero.alive && fallenFor > 1) restart();
  if (e.code === 'KeyP' && !e.repeat) {
    if (paused) resume();
    else setPaused(true);
  }
});
// The score when he falls: soldiers cut down and time held, against his best so far.
// The best is kept in this browser; if the browser will not keep it, the game carries on without.
const scoreEl = document.getElementById('score');
const clockText = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;
function readBest() {
  try {
    return JSON.parse(localStorage.getItem('siege1714.best')) || null;
  } catch {
    return null;
  }
}
function showScore() {
  const run = { kills: waves.kills, time: Math.floor(waves.time) };
  const best = readBest();
  const beaten = !best || run.kills > best.kills || (run.kills === best.kills && run.time > best.time);
  if (beaten) {
    try {
      localStorage.setItem('siege1714.best', JSON.stringify(run));
    } catch {
      // nowhere to keep it; no matter
    }
  }
  const shown = beaten ? run : best;
  scoreEl.innerHTML = `${run.kills} Bourbons fallen · held ${clockText(run.time)}`
    + `<em>${beaten && best ? 'Your best yet' : beaten ? 'First stand' : `Best: ${shown.kills} fallen · ${clockText(shown.time)}`}</em>`;
}
let scored = false;

function updateHud(dt) {
  callFor = Math.max(0, callFor - dt);
  callEl.style.opacity = callFor > 0 ? Math.min(1, callFor * 3) : 0;
  healthFill.style.width = `${Math.max(0, (hero.health / config.hero.health) * 100)}%`;
  const held = Math.floor(waves.time);
  waveEl.textContent = `${waves.kills} fallen · ${Math.floor(held / 60)}:${String(held % 60).padStart(2, '0')}`;
  woundFlash = Math.max(0, woundFlash - dt * 1.6);
  woundEl.style.opacity = hero.alive ? woundFlash * 0.7 : 0.55;
  if (!hero.alive) {
    if (!scored) {
      scored = true;
      showScore();
    }
    fallenFor += dt;
    if (fallenFor > 1) fallenEl.style.opacity = 1;
  }
}

window.addEventListener('resize', () => {
  rig.camera.aspect = window.innerWidth / window.innerHeight;
  rig.camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Frame-rate counter, refreshed twice a second.
const fpsEl = document.getElementById('fps');
let frames = 0;
let fpsTimer = 0;

// Sharpness follows the frame rate: when the game cannot keep up it draws fewer
// pixels (a slightly softer picture), and sharpens again once there is room.
const sharpest = Math.min(window.devicePixelRatio, config.render.maxPixelRatio);
let sharpness = sharpest;
let slowFor = 0;
let quickFor = 0;
function adaptSharpness(fps) {
  slowFor = fps < 50 ? slowFor + 1 : 0;
  quickFor = fps > 58 ? quickFor + 1 : 0;
  let next = sharpness;
  if (slowFor >= 2) next = Math.max(config.render.minPixelRatio, sharpness - 0.125);
  if (quickFor >= 6) next = Math.min(sharpest, sharpness + 0.125);
  if (next === sharpness) return;
  sharpness = next;
  slowFor = 0;
  quickFor = 0;
  renderer.setPixelRatio(sharpness);
}

const clock = new THREE.Clock();
let elapsed = 0;
function frame() {
  // If anything goes wrong in one frame, say so in the console and carry on,
  // rather than leaving the game frozen.
  try {
    step();
  } catch (error) {
    console.error(error);
  }
  requestAnimationFrame(frame);
}
function step() {
  const dt = Math.min(clock.getDelta(), 0.05); // never simulate more than 1/20 s at once

  music.update(dt, { playing: !paused && intro.t < 0 && hero.alive });
  if (paused) {
    input.endFrame(); // clicks and keys pressed while paused do not carry into the fight
    renderer.render(scene, rig.camera);
    return;
  }
  elapsed += dt;
  // During a hit freeze the fighters almost stop; the camera and the world carry on.
  const fightDt = hitStop > 0 ? dt * 0.04 : dt;
  hitStop -= dt;
  if (intro.t >= 0) {
    // The opening plays: nobody fights yet.
    hero.update(dt, stillInput, rig.yaw, arena.colliders, enemies, allies.soldiers);
    viewer.copy(hero.position);
    rankCrowd(ranked, hero.position.x, hero.position.z);
    crowdBegin();
    for (const e of waves.sentries) e.update(dt, hero, arena.colliders);
    allies.update(dt, 0, hero, arena.colliders, waves.strength());
    crowdEnd();
    bombard.update(dt, 0, hero, enemies, onImpact, false);
    updateIntro(dt);
    input.endFrame();
    arena.update(dt, elapsed);
    renderer.render(scene, rig.camera);
    return;
  }
  hero.update(fightDt, input, rig.yaw, arena.colliders, enemies, allies.soldiers);
  toHero.update(dt, hero.position.x, hero.position.z);
  viewer.copy(hero.position);
  rankCrowd(ranked, hero.position.x, hero.position.z);
  crowdBegin();
  waves.update(fightDt, hero, rig.camera);
  for (const e of enemies) e.update(fightDt, hero, arena.colliders);
  for (const e of waves.sentries) e.update(fightDt, hero, arena.colliders);
  allies.update(fightDt, waves.time, hero, arena.colliders, waves.strength());
  crowdEnd();
  bombard.update(fightDt, waves.time, hero, everyone, onImpact);
  drops.update(fightDt, waves.time, hero, pickUp);
  pickupFx.update(dt, hero, hero.sandals);
  updateFury();
  updateHud(dt);
  blood.update(dt);
  gunfire.update(dt);
  rig.update(dt, input, hero.position, arena.occluders);
  arena.update(dt, elapsed);
  input.endFrame();
  renderer.render(scene, rig.camera);

  frames++;
  fpsTimer += dt;
  if (fpsTimer >= 0.5) {
    adaptSharpness(frames / fpsTimer);
    fpsEl.textContent = `${Math.round(frames / fpsTimer)} fps`;
    frames = 0;
    fpsTimer = 0;
  }
}
const music = createMusic();
startIntro();
frame();

// Handy for debugging from the browser console.
document.getElementById('loading')?.remove();
window.game = { scene, hero, rig, config, arena, renderer, enemies, input, blood, loadModel, restart, waves, setPaused, intro, bombard, allies, drops, pickUp, music, nav, toHero };
