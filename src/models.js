import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Loads the objects made in Meshy (buildings, wall pieces, weapons). Each file
// is read once; asking for the same one again gives a copy that shares its data.
const loader = new GLTFLoader();
const cache = new Map();

export async function loadModel(name) {
  if (!cache.has(name)) {
    cache.set(name, loader.loadAsync(`/assets/models/${name}.glb`).then((gltf) => {
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        // Fully metallic surfaces show only reflections, and this scene has nothing
        // to reflect, so they would come out black. Keep them mostly matte instead.
        o.material.metalness = Math.min(o.material.metalness, 0.35);
      });
      const box = new THREE.Box3().setFromObject(gltf.scene);
      return { scene: gltf.scene, box };
    }));
  }
  const { scene, box } = await cache.get(name);
  const copy = scene.clone();
  copy.userData.box = box.clone(); // its size as it comes in the file (about 1 unit long)
  return copy;
}
