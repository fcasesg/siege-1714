import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';

// Loads an animated character file and gives simple controls for it:
// play an animation by name, blending smoothly from the previous one.
const loader = new GLTFLoader();
const files = new Map(); // each character file is read and prepared once, however many copies are made

// castShadow: whether the body throws a real shadow from the dawn light. Only the hero
// does; drawing every soldier into the shadow map again each frame costs too much,
// and their soft contact shadows on the ground are enough.
export async function loadCharacter(url, { castShadow = true } = {}) {
  if (!files.has(url)) files.set(url, loader.loadAsync(url).then(prepare));
  const { gltf, turns } = await files.get(url);
  // Every character gets its own copy of the body and skeleton; the heavy data is shared.
  const model = cloneSkinned(gltf.scene);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = castShadow;
    o.receiveShadow = true;
    // Skip drawing him when he is off screen. The body moves about as it is animated,
    // so the round bound used for that test is made generously larger than his resting pose.
    if (o.isSkinnedMesh) {
      o.computeBoundingSphere();
      o.boundingSphere.radius *= 1.8;
      o.frustumCulled = true;
    } else {
      o.frustumCulled = false;
    }
  });
  return makeCharacter(gltf, turns, model);
}

// One-off work on a character file's animations.
function prepare(gltf) {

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

  // Turning and spinning animations swing the hips round. Take that swing out of the
  // animation and remember it, so the game can turn the whole character by the
  // same amount at the same moments: the feet then step round without sliding.
  const turns = {};
  for (const clip of gltf.animations) {
    if (!/Turn|Spin/.test(clip.name)) continue;
    const track = clip.tracks.find((t) => /Hips\.quaternion$/.test(t.name));
    if (!track) continue;
    const v = track.values;
    const angles = [];
    const q = new THREE.Quaternion();
    const undo = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    let first = 0;
    let previous = 0;
    for (let i = 0; i < v.length; i += 4) {
      q.fromArray(v, i);
      let yaw = 2 * Math.atan2(q.y, q.w);
      if (i === 0) first = yaw;
      else while (yaw - previous > Math.PI) yaw -= 2 * Math.PI;
      if (i > 0) while (yaw - previous < -Math.PI) yaw += 2 * Math.PI;
      previous = yaw;
      angles.push(yaw - first);
      undo.setFromAxisAngle(up, -(yaw - first));
      q.premultiply(undo).toArray(v, i);
    }
    turns[clip.name] = { times: Array.from(track.times), angles, total: angles[angles.length - 1], duration: clip.duration };
  }
  return { gltf, turns };
}

function makeCharacter(gltf, turns, model) {
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);

  // A left-handed copy of an animation: every left bone does what the right one
  // did and the other way round, as if seen in a mirror. Made the first time it is asked for.
  function mirrored(name) {
    const key = `${name}_mirror`;
    if (actions[key]) return key;
    const source = gltf.animations.find((clip) => clip.name === name);
    if (!source) return null;
    const clip = source.clone();
    clip.name = key;
    for (const track of clip.tracks) {
      const dot = track.name.lastIndexOf('.');
      const bone = track.name.slice(0, dot).replace(/Left|Right/, (side) => (side === 'Left' ? 'Right' : 'Left'));
      track.name = bone + track.name.slice(dot);
      const v = track.values;
      if (track.name.endsWith('.quaternion')) {
        for (let i = 0; i < v.length; i += 4) {
          v[i + 1] = -v[i + 1];
          v[i + 2] = -v[i + 2];
        }
      } else if (track.name.endsWith('.position')) {
        for (let i = 0; i < v.length; i += 3) v[i] = -v[i];
      }
    }
    actions[key] = mixer.clipAction(clip);
    return key;
  }

  // A new animation made of two others: the body, legs and head of one, the arms
  // of the other, stretched to the same length so the two keep time.
  // E.g. a real running stride, head up, with the arms still holding a musket levelled.
  function combine(key, legsFrom, armsFrom) {
    if (actions[key]) return key;
    const legs = gltf.animations.find((clip) => clip.name === legsFrom);
    const arms = gltf.animations.find((clip) => clip.name === armsFrom);
    if (!legs || !arms) return null;
    const isLeg = (track) => !/(Shoulder|Arm|Hand)[^.]*\./.test(track.name); // everything but the arms
    const stretch = legs.duration / arms.duration;
    const tracks = [
      ...legs.tracks.filter(isLeg).map((t) => t.clone()),
      ...arms.tracks.filter((t) => !isLeg(t)).map((t) => {
        const c = t.clone();
        c.times = c.times.map((time) => time * stretch);
        return c;
      }),
    ];
    actions[key] = mixer.clipAction(new THREE.AnimationClip(key, legs.duration, tracks));
    return key;
  }

  const probe = new THREE.Vector3();
  const restBones = [];
  model.traverse((o) => {
    if (o.isBone && /(Hips|Spine2|Head|LeftHand|RightHand|LeftFoot|RightFoot|LeftLeg|RightLeg)$/.test(o.name)) restBones.push(o);
  });

  let current = null;
  const character = {
    model,
    mixer,
    actions,
    names: Object.keys(actions),
    mirrored,
    combine,
    turns,
    // How far through its turn a turning animation is at a given moment, from 0 to 1.
    turnProgress(name, time) {
      const t = turns[name];
      if (!t) return 1;
      let i = 1;
      while (i < t.times.length - 1 && t.times[i] < time) i++;
      const span = t.times[i] - t.times[i - 1] || 1;
      const k = Math.min(1, Math.max(0, (time - t.times[i - 1]) / span));
      return (t.angles[i - 1] + (t.angles[i] - t.angles[i - 1]) * k) / t.total;
    },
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
    // A fallen body: ease it down (or up) until its lowest part rests on the ground.
    // The falling animations end with the body hanging a little in the air.
    settle(dt) {
      let lowest = Infinity;
      for (const bone of restBones) {
        bone.getWorldPosition(probe);
        lowest = Math.min(lowest, probe.y);
      }
      model.position.y -= (lowest - 0.1) * Math.min(1, dt * 6);
    },
    stand() {
      model.position.y = 0;
    },
    // Freeze on one moment of an animation and stay there (a held pose).
    hold(name, time = 0, fade = 0.2) {
      const action = character.play(name, { loop: false, fade, speed: 0 });
      if (action) action.time = time;
      return action;
    },
    update(dt) {
      mixer.update(dt);
    },
    // Move the current animation on in time without posing the bones: for a man drawn
    // in the crowd, whose pose is read from the recording instead.
    advance(dt) {
      const a = current;
      if (!a || !a.enabled || a.paused || !a.timeScale) return;
      const d = a.getClip().duration;
      a.time += dt * a.timeScale;
      if (a.loop === THREE.LoopOnce) {
        if (a.time >= d) {
          a.time = d;
          if (a.clampWhenFinished) a.paused = true;
          else a.enabled = false;
        }
      } else if (d > 0) a.time = ((a.time % d) + d) % d;
    },
  };
  return character;
}

// Soft dark patches on the ground under a character's body and feet.
// Without them a figure standing in shade looks like it is floating.
let blobTexture = null;
function getBlobTexture() {
  if (blobTexture) return blobTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  blobTexture = new THREE.CanvasTexture(c);
  return blobTexture;
}

export function addContactShadow(scene, character) {
  const make = (size, strength) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: getBlobTexture(), transparent: true, opacity: strength, depthWrite: false, fog: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 1;
    mesh.userData.strength = strength;
    scene.add(mesh);
    return mesh;
  };
  const body = make(1.3, 0.5);
  const feet = ['LeftFoot', 'RightFoot'].map((n) => ({ bone: character.bone(n), blob: make(0.5, 0.75) }));
  const hips = character.bone('Hips');
  const p = new THREE.Vector3();
  return {
    setVisible(visible) {
      body.visible = visible;
      for (const f of feet) f.blob.visible = visible;
    },
    update() {
      hips.getWorldPosition(p);
      body.position.set(p.x, 0.02, p.z);
      for (const f of feet) {
        if (!f.bone) continue;
        f.bone.getWorldPosition(p);
        f.blob.position.set(p.x, 0.025, p.z);
        // The ankle sits about 10 cm up when the foot is planted; fade the patch as the foot lifts.
        const lift = Math.max(0, p.y - 0.11);
        f.blob.material.opacity = f.blob.userData.strength * Math.max(0, 1 - lift / 0.3);
      }
    },
  };
}

// A lighter body for when a character is not close to the camera: the same skeleton and
// skin, with about a tenth of the triangles (worked out once per file and shared).
// `setDetail(model, true)` switches back to the full body.
const lightBodies = new Map();
export async function addLowDetail(model, keep) {
  const meshes = [];
  model.traverse((o) => {
    if (o.isSkinnedMesh) meshes.push(o);
  });
  for (const o of meshes) {
    const g = o.geometry;
    if (!lightBodies.has(g.uuid)) {
      const count = g.attributes.position.count;
      lightBodies.set(g.uuid, new SimplifyModifier().modify(g, Math.floor(count * (1 - keep))));
    }
    o.userData.full = g;
    o.userData.light = await lightBodies.get(g.uuid);
  }
  model.userData.detailMeshes = meshes;
  model.userData.detail = true;
}
export function setDetail(model, full) {
  if (model.userData.detail === full || !model.userData.detailMeshes) return;
  model.userData.detail = full;
  for (const o of model.userData.detailMeshes) o.geometry = full ? o.userData.full : o.userData.light;
}
