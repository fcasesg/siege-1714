import * as THREE from 'three';
import { config } from './config.js';
import { createInput } from './input.js';
import { createFollowCamera } from './camera.js';
import { createHero } from './hero.js';
import { createArena } from './arena.js';
import { createSoldier } from './soldier.js';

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
// One practice soldier, a few steps in front of the hero.
const enemies = [await createSoldier(scene, arena.heroStart.clone().add(new THREE.Vector3(0, 0, -5)))];
const rig = createFollowCamera();
rig.snapTo(hero.position);
const input = createInput(renderer.domElement);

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
  const dt = Math.min(clock.getDelta(), 0.05); // never simulate more than 1/20 s at once

  elapsed += dt;
  hero.update(dt, input, rig.yaw, arena.colliders, enemies);
  for (const e of enemies) e.update(dt, hero.position);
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
  requestAnimationFrame(frame);
}
frame();

// Handy for debugging from the browser console.
window.game = { scene, hero, rig, config, arena, renderer, enemies, input };
