import * as THREE from 'three';
import { config } from './config.js';

// The sickle, built to the outline of the owner's concept picture
// (assets-src/concepts/sickle.png): stubby wooden handle, iron collar, and a
// wide crescent blade that tapers to a point. Stand-in until the generated model arrives.
export function createSickle() {
  const sickle = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4526, roughness: 0.85 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: 0.55, metalness: 0.3 });

  // Handle: rounded at the butt, slightly narrower towards the blade.
  const profile = [[0, -0.062], [0.014, -0.06], [0.021, -0.048], [0.022, -0.03], [0.02, 0.01], [0.017, 0.056]];
  const handle = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 10), wood);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.026, 10), iron);
  collar.position.y = 0.066;
  sickle.add(handle, collar);

  // Blade outline traced from the picture (pixels), then scaled to metres.
  const px = ([x, y]) => new THREE.Vector2((y - 300) * 0.00029, (x - 260) * 0.00029);
  const outer = [[540, 255], [700, 170], [900, 105], [1100, 110], [1300, 220], [1440, 420], [1480, 620], [1440, 800], [1350, 935]];
  const inner = [[1392, 780], [1372, 600], [1285, 430], [1150, 305], [950, 235], [750, 262], [545, 345]];
  const shape = new THREE.Shape();
  shape.moveTo(px(outer[0]).x, px(outer[0]).y);
  shape.splineThru(outer.slice(1).map(px));
  shape.splineThru(inner.map(px));
  shape.closePath();
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: false, curveSegments: 24 }), iron);
  blade.position.z = -0.002;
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
