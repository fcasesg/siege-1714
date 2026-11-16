import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Loads an animated character file and gives simple controls for it:
// play an animation by name, blending smoothly from the previous one.
const loader = new GLTFLoader();

export async function loadCharacter(url) {
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false; // the body moves away from its resting box when animated
  });

  // The animations move the hips forward as he steps. The game moves the
  // character itself, so keep the hips on the spot (up and down is kept).
  for (const clip of gltf.animations) {
    for (const track of clip.tracks) {
      if (!/Hips\.position$/.test(track.name)) continue;
      const v = track.values;
      for (let i = 3; i < v.length; i += 3) {
        v[i] = v[0];
        v[i + 2] = v[2];
      }
    }
  }

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);

  let current = null;
  const character = {
    model,
    mixer,
    actions,
    names: Object.keys(actions),
    current: () => current,
    // Find a bone by the end of its name, e.g. bone('RightHand').
    bone(name) {
      let found = null;
      model.traverse((o) => {
        if (o.isBone && o.name.endsWith(name)) found = o;
      });
      return found;
    },
    // loop: repeat forever (idle, run). Otherwise play once and hold the last pose.
    play(name, { fade = 0.15, loop = true, speed = 1 } = {}) {
      const next = actions[name];
      if (!next) {
        console.warn(`No animation called ${name}`);
        return null;
      }
      if (current === next && loop) return next;
      next.reset();
      next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      next.clampWhenFinished = !loop;
      next.timeScale = speed;
      if (current && current !== next) next.crossFadeFrom(current, fade, false);
      next.play();
      current = next;
      return next;
    },
    update(dt) {
      mixer.update(dt);
    },
  };
  return character;
}
