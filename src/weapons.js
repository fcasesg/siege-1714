import * as THREE from 'three';
import { loadModel } from './models.js';
import { config } from './config.js';

// The sickle. Returned so that its grip is at the centre, the handle runs
// "up" and the blade hooks to one side: the layout the hand attachment expects.
export async function loadSickle() {
  const model = await loadModel('sickle');
  const c = config.sickle;
  model.rotation.y = Math.PI; // the file is turned round compared with the picture
  model.position.set(-c.gripAt[0], -c.gripAt[1], 0); // move the grip to the centre
  const turned = new THREE.Group();
  turned.add(model);
  turned.rotation.z = Math.PI / 2; // handle upright
  turned.scale.setScalar(c.length / 0.95);
  const sickle = new THREE.Group();
  sickle.add(turned);
  return sickle;
}

// The scythe, laid out the same way as the sickle: grip at the centre, shaft
// running "up" towards the blade.
export async function loadScythe() {
  const model = await loadModel('scythe');
  const c = config.scythe;
  model.rotation.y = Math.PI;
  model.position.set(-c.gripAt[0], -c.gripAt[1], 0);
  const turned = new THREE.Group();
  turned.add(model);
  turned.rotation.z = Math.PI / 2;
  turned.scale.setScalar(c.length / 0.95);
  const scythe = new THREE.Group();
  scythe.add(turned);
  return scythe;
}

// A leather sling across the chest, so the scythe on his back hangs from something.
// It follows the same slant as the scythe's shaft.
export function createStrap(slant) {
  const c = config.scythe.strap;
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.035, 6, 40),
    new THREE.MeshStandardMaterial({ color: 0x3a2413, roughness: 0.85 }),
  );
  band.scale.set(c.halfLength, c.halfDepth, c.halfLength * 0.6); // a flat oval loop
  // Lay the loop round the body (front to back), then lean it to the slant of the shaft.
  const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), slant + Math.PI / 2);
  const round = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  band.quaternion.copy(lean).multiply(round);
  band.position.set(0, c.drop, c.forward);
  band.castShadow = true;
  return band;
}

// The musket with its bayonet, sized to real length. Muzzle points along +X, lock on top.
export async function loadMusket() {
  const model = await loadModel('musket');
  model.scale.setScalar(config.musket.length / 0.96);
  model.rotation.y = Math.PI; // the file has the muzzle pointing the other way
  const musket = new THREE.Group();
  musket.add(model);
  return musket;
}

// Put a long gun into a character's two hands. Call it while the character is
// standing in a gun-holding pose: the gun is lined up from the right hand to the
// left hand as they are at that moment, then fixed to the right hand.
export function holdInBothHands(character, gun, c = config.musket) {
  const right = character.bone('RightHand');
  const left = character.bone('LeftHand');
  if (!right || !left) return;
  character.model.updateWorldMatrix(true, true);
  const r = right.getWorldPosition(new THREE.Vector3());
  const l = left.getWorldPosition(new THREE.Vector3());
  const along = l.clone().sub(r).normalize();
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y).normalize();
  const side = new THREE.Vector3().crossVectors(along, up);
  gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, side));
  gun.rotateX(c.roll);
  // The right hand holds the narrow part of the stock, which is behind the gun's middle.
  gun.position.copy(r).addScaledVector(along, c.gripBehindMiddle + c.forward).addScaledVector(up, c.raise);
  gun.updateMatrixWorld(true);
  right.attach(gun); // from now on it follows the right hand
}

// Fix an object into a character's hand so it follows every animation.
export function attachToHand(character, object, grip = config.sickle, boneName = 'RightHand') {
  const hand = character.bone(boneName);
  if (!hand) return null;
  // The character file is built in centimetres; cancel that so the weapon keeps its real size.
  character.model.updateWorldMatrix(true, true);
  const s = hand.getWorldScale(new THREE.Vector3()).x;
  const holder = new THREE.Group();
  holder.scale.setScalar(1 / s);
  holder.position.fromArray(grip.offset).divideScalar(s);
  holder.rotation.fromArray(grip.rotation);
  if (object) holder.add(object);
  hand.add(holder);
  return holder;
}
