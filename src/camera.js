import * as THREE from 'three';
import { config } from './config.js';

// Third-person camera: sits behind and above the hero, turned by the mouse.
export function createFollowCamera() {
  const c = config.camera;
  const camera = new THREE.PerspectiveCamera(c.fov, window.innerWidth / window.innerHeight, 0.1, 300);
  const focus = new THREE.Vector3(); // smoothed point on the hero that the camera looks at
  const rig = {
    camera,
    yaw: 0, // left/right turn
    pitch: c.pitch, // up/down tilt
    update(dt, input, heroPosition) {
      rig.yaw -= input.lookX * c.mouseSensitivity;
      rig.pitch += input.lookY * c.mouseSensitivity;
      rig.pitch = Math.min(c.maxPitch, Math.max(c.minPitch, rig.pitch));

      const target = new THREE.Vector3(heroPosition.x, heroPosition.y + c.height, heroPosition.z);
      focus.lerp(target, 1 - Math.exp(-c.followLag * dt));

      const horizontal = Math.cos(rig.pitch) * c.distance;
      camera.position.set(
        focus.x + Math.sin(rig.yaw) * horizontal,
        Math.max(0.3, focus.y + Math.sin(rig.pitch) * c.distance),
        focus.z + Math.cos(rig.yaw) * horizontal,
      );
      camera.lookAt(focus);
    },
    snapTo(heroPosition) {
      focus.set(heroPosition.x, heroPosition.y + c.height, heroPosition.z);
    },
  };
  return rig;
}
