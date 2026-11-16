import * as THREE from 'three';

// Blood: a fixed pool of small dark droplets, reused for every hit.
export function createBlood(scene, max = 160) {
  const positions = new Float32Array(max * 3).fill(-100);
  const velocity = new Float32Array(max * 3);
  const life = new Float32Array(max);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0x9a1010, size: 0.07, sizeAttenuation: true }),
  );
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;

  return {
    // Spray droplets from a point, mostly in the direction (dirX, dirZ).
    burst(x, y, z, dirX, dirZ, count) {
      for (let n = 0; n < count; n++) {
        const i = next;
        next = (next + 1) % max;
        positions[i * 3] = x + (Math.random() - 0.5) * 0.2;
        positions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.4;
        positions[i * 3 + 2] = z + (Math.random() - 0.5) * 0.2;
        const speed = 1.5 + Math.random() * 3;
        velocity[i * 3] = dirX * speed + (Math.random() - 0.5) * 2.5;
        velocity[i * 3 + 1] = 1 + Math.random() * 2.5;
        velocity[i * 3 + 2] = dirZ * speed + (Math.random() - 0.5) * 2.5;
        life[i] = 0.5 + Math.random() * 0.4;
      }
    },
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        velocity[i * 3 + 1] -= 9.8 * dt;
        positions[i * 3] += velocity[i * 3] * dt;
        positions[i * 3 + 1] += velocity[i * 3 + 1] * dt;
        positions[i * 3 + 2] += velocity[i * 3 + 2] * dt;
        if (life[i] <= 0 || positions[i * 3 + 1] < 0) {
          life[i] = 0;
          positions[i * 3 + 1] = -100; // park it out of sight
        }
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}
