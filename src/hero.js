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
    update(dt, input, cameraYaw, colliders = []) {
      const move = input.moveAxis();
      if (!move.active) return;
      // Turn the key direction into a world direction, relative to the camera.
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      const dx = move.x * cos - move.y * sin;
      const dz = -move.x * sin - move.y * cos;
      hero.position.x += dx * config.hero.runSpeed * dt;
      hero.position.z += dz * config.hero.runSpeed * dt;

      // Push the hero back out of anything solid.
      const r = config.hero.radius;
      for (const box of colliders) {
        const nx = Math.max(box.minX, Math.min(hero.position.x, box.maxX));
        const nz = Math.max(box.minZ, Math.min(hero.position.z, box.maxZ));
        let ox = hero.position.x - nx;
        let oz = hero.position.z - nz;
        const d = Math.hypot(ox, oz);
        if (d >= r) continue;
        if (d > 1e-6) {
          hero.position.x = nx + (ox / d) * r;
          hero.position.z = nz + (oz / d) * r;
        } else {
          // Centre is inside the box: leave by the nearest side.
          const exits = [
            [hero.position.x - box.minX, -1, 0], [box.maxX - hero.position.x, 1, 0],
            [hero.position.z - box.minZ, 0, -1], [box.maxZ - hero.position.z, 0, 1],
          ].sort((p, q) => p[0] - q[0])[0];
          hero.position.x += exits[1] * (exits[0] + r);
          hero.position.z += exits[2] * (exits[0] + r);
        }
      }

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
