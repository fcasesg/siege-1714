import * as THREE from 'three';
import { loadModel } from './models.js';
import { config } from './config.js';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';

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

// The musket file has far more detail (about 10,600 triangles) than a gun in a
// soldier's hands needs, and with dozens of soldiers that adds up. Each of its
// shapes is simplified once, to about a sixth, and every musket shares the result.
const lighter = new Map();
function simplified(geometry) {
  if (!lighter.has(geometry.uuid)) {
    const count = geometry.attributes.position.count;
    lighter.set(geometry.uuid, new SimplifyModifier().modify(geometry, Math.floor(count * config.musket.simplify)).then((light) => {
      light.computeVertexNormals();
      return light;
    }));
  }
  return lighter.get(geometry.uuid);
}

// The musket with its bayonet, sized to real length. Muzzle points along +X, lock on top.
export async function loadMusket() {
  const model = await loadModel('musket');
  const meshes = [];
  model.traverse((o) => {
    if (o.isMesh) meshes.push(o);
  });
  for (const o of meshes) o.geometry = await simplified(o.geometry);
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
