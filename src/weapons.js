import * as THREE from 'three';
import { config } from './config.js';

// A simple sickle built from basic shapes: wooden handle and a curved iron blade.
// Stand-in until the owner's generated sickle model arrives.
export function createSickle() {
  const sickle = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3d24, roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.35, metalness: 0.9 });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.17, 8), wood);
  handle.position.y = 0.01;
  sickle.add(handle);

  const r = 0.15; // how wide the hook of the blade is
  const blade = new THREE.Mesh(new THREE.TorusGeometry(r, 0.02, 6, 24, Math.PI + 0.5), iron);
  blade.position.set(r, 0.095, 0);
  blade.rotation.z = -0.5;
  blade.scale.z = 0.2; // flatten the ring into a blade
  sickle.add(blade);

  sickle.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return sickle;
}

// Fix an object into a character's hand so it follows every animation.
export function attachToHand(character, object, grip = config.sickle) {
  const hand = character.bone('RightHand');
  if (!hand) return null;
  // The character file is built in centimetres; cancel that so the weapon keeps its real size.
  character.model.updateWorldMatrix(true, true);
  const s = hand.getWorldScale(new THREE.Vector3()).x;
  const holder = new THREE.Group();
  holder.scale.setScalar(1 / s);
  holder.position.fromArray(grip.offset).divideScalar(s);
  holder.rotation.fromArray(grip.rotation);
  holder.add(object);
  hand.add(holder);
  return holder;
}
