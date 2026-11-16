import * as THREE from 'three';
import { config } from './config.js';
import { createInput } from './input.js';
import { createFollowCamera } from './camera.js';
import { createHero } from './hero.js';
import { createArena } from './arena.js';
import { createWaves } from './waves.js';
import { createBlood, createGunfire } from './effects.js';
import { createPanel } from './panel.js';
import { loadModel } from './models.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.render.maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const arena = await createArena(scene);
const hero = await createHero(scene);
hero.position.copy(arena.heroStart);
// The soldiers, who come through the breach in waves.
const waves = await createWaves(scene, arena.breach);
const enemies = waves.soldiers;
const rig = createFollowCamera();
rig.snapTo(hero.position);
const input = createInput(renderer.domElement);
const blood = createBlood(scene);
const gunfire = createGunfire(scene);
for (const e of [...enemies, ...waves.sentries]) e.onFire = (muzzle, dirX, dirZ) => gunfire.fire(muzzle.x, muzzle.y, muzzle.z, dirX, dirZ);
createPanel(config);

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
};

// Health bar, the red edge that flashes when he is wounded, and the message when he falls.
const healthEl = document.getElementById('health');
const woundEl = document.getElementById('wound');
const fallenEl = document.getElementById('fallen');
for (let i = 0; i < config.hero.health; i++) healthEl.appendChild(document.createElement('i'));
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
// Wave announcements, top of the screen.
const waveEl = document.getElementById('wave');
let waveShown = 0;
waves.onWave = (n) => {
  waveEl.textContent = `Wave ${n}`;
  waveShown = 3;
};
waves.onCleared = () => {
  hero.health = Math.min(config.hero.health, hero.health + config.waves.healBetween);
  waveEl.textContent = 'The breach holds';
  waveShown = 3;
};
function restart() {
  hero.reset(arena.heroStart);
  waves.restart();
  fallenFor = 0;
  fallenEl.style.opacity = 0;
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && !hero.alive && fallenFor > 1) restart();
});
function updateHud(dt) {
  [...healthEl.children].forEach((pip, i) => pip.classList.toggle('lost', i >= hero.health));
  waveShown = Math.max(0, waveShown - dt);
  waveEl.style.opacity = Math.min(1, waveShown);
  woundFlash = Math.max(0, woundFlash - dt * 1.6);
  woundEl.style.opacity = hero.alive ? woundFlash * 0.7 : 0.55;
  if (!hero.alive) {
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

  elapsed += dt;
  // During a hit freeze the fighters almost stop; the camera and the world carry on.
  const fightDt = hitStop > 0 ? dt * 0.04 : dt;
  hitStop -= dt;
  hero.update(fightDt, input, rig.yaw, arena.colliders, enemies);
  waves.update(fightDt, hero, rig.camera);
  for (const e of enemies) e.update(fightDt, hero, arena.colliders);
  for (const e of waves.sentries) e.update(fightDt, hero, arena.colliders);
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
    fpsEl.textContent = `${Math.round(frames / fpsTimer)} fps`;
    frames = 0;
    fpsTimer = 0;
  }
}
frame();

// Handy for debugging from the browser console.
window.game = { scene, hero, rig, config, arena, renderer, enemies, input, blood, loadModel, restart, waves };
