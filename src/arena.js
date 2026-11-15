import * as THREE from 'three';
import { config } from './config.js';

// The place. For now: dark ground, cold dawn light, fog, and a few stone
// blocks so movement is visible. The breach itself comes in a later step.
export function createArena(scene) {
  const w = config.world;
  scene.background = new THREE.Color(w.fogColor);
  scene.fog = new THREE.FogExp2(w.fogColor, w.fogDensity);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(w.groundSize, w.groundSize),
    new THREE.MeshStandardMaterial({ color: 0x4a443a, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Cold light from the sky, a little warm bounce from the ground.
  scene.add(new THREE.HemisphereLight(0x6f84ad, 0x2a2018, 2.2));

  // Low dawn light from one side; this is the light that casts shadows.
  const dawn = new THREE.DirectionalLight(0xa9bfe8, 3.0);
  dawn.position.set(-18, 14, -10);
  dawn.castShadow = true;
  dawn.shadow.mapSize.set(2048, 2048);
  const s = 25;
  Object.assign(dawn.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 60 });
  dawn.shadow.bias = -0.0005;
  scene.add(dawn);

  // Placeholder stone blocks.
  const stone = new THREE.MeshStandardMaterial({ color: 0x7a746a, roughness: 0.95 });
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) {
    const size = 0.4 + rand() * 1.6;
    const block = new THREE.Mesh(new THREE.BoxGeometry(size, size * (0.5 + rand()), size), stone);
    const angle = rand() * Math.PI * 2;
    const dist = 5 + rand() * 30;
    block.position.set(Math.cos(angle) * dist, block.geometry.parameters.height / 2, Math.sin(angle) * dist);
    block.rotation.y = rand() * Math.PI;
    block.castShadow = true;
    block.receiveShadow = true;
    scene.add(block);
  }
}
