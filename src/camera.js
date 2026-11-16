import * as THREE from 'three';
import { config } from './config.js';

// Third-person camera: sits behind and above the hero, turned by the mouse.
export function createFollowCamera() {
  const c = config.camera;
  const camera = new THREE.PerspectiveCamera(c.fov, window.innerWidth / window.innerHeight, 0.1, 300);
  const focus = new THREE.Vector3(); // smoothed point on the hero that the camera looks at
  const dir = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  let distance = c.distance;
  let jolt = 0; // camera shake still to play out, in metres
  const rig = {
    camera,
    yaw: 0, // left/right turn
    pitch: c.pitch, // up/down tilt
    update(dt, input, heroPosition, occluders = []) {
      rig.yaw -= input.lookX * c.mouseSensitivity;
      rig.pitch += input.lookY * c.mouseSensitivity;
      rig.pitch = Math.min(c.maxPitch, Math.max(c.minPitch, rig.pitch));

      const target = new THREE.Vector3(heroPosition.x, heroPosition.y + c.height, heroPosition.z);
      focus.lerp(target, 1 - Math.exp(-c.followLag * dt));

      // Direction from the hero out to where the camera wants to be.
      dir.set(Math.sin(rig.yaw) * Math.cos(rig.pitch), Math.sin(rig.pitch), Math.cos(rig.yaw) * Math.cos(rig.pitch));

      // If a wall is in the way, pull the camera in so it never ends up inside it.
      let wanted = c.distance;
      if (occluders.length) {
        ray.set(focus, dir);
        ray.far = c.distance + 0.3;
        const hit = ray.intersectObjects(occluders, false)[0];
        if (hit) wanted = Math.max(0.8, hit.distance - 0.3);
      }
      // Pull in instantly, ease back out slowly.
      distance = wanted < distance ? wanted : distance + (wanted - distance) * (1 - Math.exp(-4 * dt));

      camera.position.copy(focus).addScaledVector(dir, distance);
      camera.position.y = Math.max(0.3, camera.position.y);
      camera.lookAt(focus);

      // Shake: nudge the camera a random small amount that dies away fast.
      if (jolt > 0.001) {
        camera.position.x += (Math.random() - 0.5) * 2 * jolt;
        camera.position.y += (Math.random() - 0.5) * 2 * jolt;
        camera.position.z += (Math.random() - 0.5) * 2 * jolt;
        jolt *= Math.exp(-14 * dt);
      }
    },
    shake(amount) {
      jolt = Math.max(jolt, amount);
    },
    snapTo(heroPosition) {
      focus.set(heroPosition.x, heroPosition.y + c.height, heroPosition.z);
    },
  };
  return rig;
}
