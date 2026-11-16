import * as THREE from 'three';
import { config } from './config.js';
import { loadCharacter } from './character.js';

// The Segador: the animated character the player controls.
export async function createHero(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const character = await loadCharacter('/assets/models/segador.glb');
  character.model.rotation.y = Math.PI; // the file faces the other way from the game's "forward"
  group.add(character.model);
  character.play('Idle_4');

  const hero = {
    group,
    character,
    position: group.position,
    facing: 0, // which way he faces, as an angle
    update(dt, input, cameraYaw, colliders = []) {
      const move = input.moveAxis();
      character.play(move.active ? 'Running' : 'Idle_4', { fade: 0.18 });
      character.update(dt);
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
