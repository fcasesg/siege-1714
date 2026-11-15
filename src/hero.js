import * as THREE from 'three';
import { config } from './config.js';

// The Segador. For now a stand-in figure (a capsule with a red cap) until the
// downloaded animated body is added.
export function createHero(scene) {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 1.0, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: 0.9 }),
  );
  body.position.y = 0.82;
  body.castShadow = true;
  group.add(body);

  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.32, 10),
    new THREE.MeshStandardMaterial({ color: 0xa81e1e, roughness: 0.8 }),
  );
  cap.position.y = 1.78;
  cap.castShadow = true;
  group.add(cap);

  // A small nose so you can see which way he faces.
  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.1, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x5c5040 }),
  );
  nose.position.set(0, 1.3, -0.34);
  group.add(nose);

  scene.add(group);

  const hero = {
    group,
    position: group.position,
    facing: 0, // which way he faces, as an angle
    update(dt, input, cameraYaw) {
      const move = input.moveAxis();
      if (!move.active) return;
      // Turn the key direction into a world direction, relative to the camera.
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      const dx = move.x * cos - move.y * sin;
      const dz = -move.x * sin - move.y * cos;
      hero.position.x += dx * config.hero.runSpeed * dt;
      hero.position.z += dz * config.hero.runSpeed * dt;

      // Turn smoothly toward the direction of travel.
      const want = Math.atan2(-dx, -dz);
      let diff = want - hero.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      hero.facing += diff * (1 - Math.exp(-config.hero.turnSpeed * dt));
      group.rotation.y = hero.facing;
    },
  };
  return hero;
}
