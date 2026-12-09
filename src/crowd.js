import * as THREE from 'three';
import { config } from './config.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

// The crowd: every soldier who is not close to the hero is drawn here, all the men of
// one uniform in a single batch, instead of each as his own animated figure.
//
// How: when the first man of a uniform is made, every one of his animations is played
// through once and the pose of each bone, frame by frame, is written into a picture
// (a texture: one row per frame). The graphics card then poses each man in the batch
// by reading his row, so no bones are worked out on the computer for distant men.
// His musket is recorded the same way, as one extra "bone" that holds it.
//
// Each frame the game calls begin(), each distant soldier adds himself with push(),
// and end() sends the lot to the graphics card.

const FPS = 30; // poses recorded per second of animation (each man shows the nearest one)
const kinds = new Map(); // model file -> its recorded animations and batches
let blobs = null; // one batch of soft ground shadows for the whole crowd
let blobCount = 0;

// Record a uniform's animations, using the first man made in it. Call once his musket
// is in his hands. Returns the uniform's batch (the same for every later man of it).
export async function crowdKind(file, character, musket, scene) {
  if (!kinds.has(file)) kinds.set(file, MeshoptSimplifier.ready.then(() => record(character, musket, scene)));
  if (!blobs) makeBlobs(scene);
  return kinds.get(file);
}
const ready = []; // the uniforms recorded so far, for begin() and end()

// Rank everyone on the field by distance from the hero: only the nearest few are drawn
// as themselves (and carry a health bar); everyone else is drawn in the crowd.
const ranking = [];
export function rankCrowd(soldiers, x, z) {
  ranking.length = 0;
  for (const s of soldiers) {
    s.rank = Infinity;
    if (s.active && s.group.visible) {
      s.distance = (s.position.x - x) ** 2 + (s.position.z - z) ** 2;
      ranking.push(s);
    }
  }
  ranking.sort((a, b) => a.distance - b.distance);
  ranking.forEach((s, i) => (s.rank = i));
}

export function crowdBegin() {
  for (const kind of ready) for (const tier of kind.tiers) tier.count = 0;
  blobCount = 0;
}

export function crowdEnd() {
  for (const kind of ready) {
    for (const tier of kind.tiers) {
      for (const { mesh, frames } of tier.meshes) {
        mesh.count = tier.count;
        mesh.instanceMatrix.needsUpdate = true;
        frames.needsUpdate = true;
      }
    }
  }
  if (blobs) {
    blobs.count = blobCount;
    blobs.instanceMatrix.needsUpdate = true;
  }
}

// A soft dark patch on the ground under a distant man.
const blobMatrix = new THREE.Matrix4();
export function crowdShadow(x, z) {
  if (!blobs || blobCount >= blobs.instanceMatrix.count) return;
  blobMatrix.makeTranslation(x, 0.02, z);
  blobs.setMatrixAt(blobCount++, blobMatrix);
}

function record(character, musket, scene) {
  const model = character.model;
  const mixer = character.mixer;
  const skinned = [];
  model.traverse((o) => {
    if (o.isSkinnedMesh) skinned.push(o);
  });
  const rigid = [];
  musket.traverse((o) => {
    if (o.isMesh) rigid.push(o);
  });

  // Where each animation starts in the recording, and how long it is.
  const actions = [...new Set(Object.values(character.actions))];
  const table = new Map();
  let rows = 0;
  for (const action of actions) {
    const clip = action.getClip();
    if (table.has(clip.name)) continue;
    const frames = Math.max(1, Math.ceil(clip.duration * FPS) + 1);
    table.set(clip.name, { start: rows, frames, duration: clip.duration, action });
    rows += frames;
  }

  const parts = [
    ...skinned.map((mesh) => ({ mesh, source: mesh, bones: mesh.skeleton.bones.length, rigid: false })),
    ...rigid.map((mesh) => ({ mesh, source: mesh, bones: 1, rigid: true })),
  ];
  for (const part of parts) part.data = new Float32Array(part.bones * 16 * rows);

  const toModel = new THREE.Matrix4();
  const bone = new THREE.Matrix4();
  const out = new THREE.Matrix4();
  mixer.stopAllAction();
  for (const { start, frames, duration, action } of table.values()) {
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = 1;
    action.setEffectiveWeight(1);
    action.play();
    for (let f = 0; f < frames; f++) {
      action.time = Math.min(duration, f / FPS);
      action.paused = false;
      mixer.update(0);
      model.updateMatrixWorld(true);
      toModel.copy(model.matrixWorld).invert();
      for (const part of parts) {
        if (part.rigid) {
          out.multiplyMatrices(toModel, part.mesh.matrixWorld);
          out.toArray(part.data, (start + f) * 16);
          continue;
        }
        const m = part.mesh;
        m.skeleton.update();
        for (let i = 0; i < part.bones; i++) {
          bone.fromArray(m.skeleton.boneMatrices, i * 16);
          // Exactly what the usual skinning does, expressed in the man's own space.
          out.multiplyMatrices(toModel, m.matrixWorld).multiply(m.bindMatrixInverse).multiply(bone).multiply(m.bindMatrix);
          out.toArray(part.data, ((start + f) * part.bones + i) * 16);
        }
      }
    }
    action.stop();
  }
  mixer.stopAllAction();

  const capacity = config.crowd.capacity;
  // Two batches of each uniform: men up to `farFrom` away, thinned a little; and men
  // beyond, thinned a lot (at that distance a man is a few dozen pixels tall).
  const c = config.crowd;
  // (The nearer batch uses the careful lighter body made for each man, which keeps the
  // seams of his picture intact; the fast thinning smudges a detailed uniform up close.)
  const settings = [
    { body: 0, musket: c.musketTriangles, error: c.thinError },
    { body: c.farBodyTriangles, musket: c.farMusketTriangles, error: c.farThinError },
  ];
  const tiers = settings.map(() => ({ count: 0, meshes: [] }));
  for (const part of parts) {
    const texture = new THREE.DataTexture(part.data, part.bones * 4, rows, THREE.RGBAFormat, THREE.FloatType);
    texture.needsUpdate = true;
    const material = Array.isArray(part.source.material)
      ? part.source.material.map((m) => crowdMaterial(m, texture, part.rigid))
      : crowdMaterial(part.source.material, texture, part.rigid);
    tiers.forEach((tier, n) => {
      const set = settings[n];
      const geometry = !part.rigid && !set.body
        ? shareOf(part.source.userData.light || part.source.geometry)
        : lighter(part.source.geometry, part.rigid ? set.musket : set.body, set.error);
      const frames = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      frames.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('crowdFrame', frames);
      const mesh = new THREE.InstancedMesh(geometry, material, capacity);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      tier.meshes.push({ mesh, frames });
    });
    delete part.data;
  }

  const fallback = table.values().next().value;
  const matrix = new THREE.Matrix4();
  const kind = {
    tiers,
    table,
    // Add one man: where he stands (his body's place and turn in the world), the
    // animation he is in, at what moment, and whether he is far off.
    push(world, clipName, time, far) {
      const tier = tiers[far ? 1 : 0];
      if (tier.count >= capacity) return;
      const e = table.get(clipName) || fallback;
      const t = Math.min(Math.max(time, 0), e.duration) * FPS;
      const f = Math.min(e.frames - 1, Math.floor(t));
      const a = e.start + f;
      const b = e.start + Math.min(e.frames - 1, f + 1);
      const k = t - f;
      const i = tier.count++;
      for (const { mesh, frames } of tier.meshes) {
        mesh.setMatrixAt(i, world);
        frames.setXYZ(i, a, b, k);
      }
    },
  };
  kind.matrix = matrix;
  ready.push(kind);
  return kind;
}

// A much lighter copy of a shape for distant men. The model files are made of loose
// triangles, which careful simplifying cannot thin out, so nearby corners are merged
// regardless; but only within one body part (the bone that mostly moves it) and one patch
// of its picture, so nothing is ever stitched across a joint or across two patches of
// cloth, which would tear when he moves or smear the paint.
function lighter(src, triangles, error) {
  const pos = src.attributes.position;
  const positions = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    positions[i * 3] = pos.getX(i);
    positions[i * 3 + 1] = pos.getY(i);
    positions[i * 3 + 2] = pos.getZ(i);
  }
  const index = src.index ? src.index.array : Uint32Array.from({ length: pos.count }, (_, i) => i);
  const total = index.length / 3;
  if (total <= triangles) return src;
  const skinIndex = src.attributes.skinIndex;
  const skinWeight = src.attributes.skinWeight;
  const uv = src.attributes.uv;
  const groupOf = (v) => {
    let bone = 0;
    if (skinIndex) {
      let best = -1;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(v, k);
        if (w > best) {
          best = w;
          bone = skinIndex.getComponent(v, k);
        }
      }
    }
    const cell = uv ? Math.min(3, Math.floor(uv.getX(v) * 4)) + 4 * Math.min(3, Math.floor(uv.getY(v) * 4)) : 0;
    return bone * 16 + cell;
  };
  const groups = new Map();
  const mixed = []; // triangles across two parts or two patches: kept just as they are
  for (let t = 0; t < total; t++) {
    const key = groupOf(index[t * 3]);
    if (key !== groupOf(index[t * 3 + 1]) || key !== groupOf(index[t * 3 + 2])) {
      mixed.push(index[t * 3], index[t * 3 + 1], index[t * 3 + 2]);
      continue;
    }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(index[t * 3], index[t * 3 + 1], index[t * 3 + 2]);
  }
  const keep = Math.max(0.02, (triangles - mixed.length / 3) / (total - mixed.length / 3));
  const parts = [Uint32Array.from(mixed)];
  for (const list of groups.values()) {
    const part = Uint32Array.from(list);
    const target = Math.max(3, Math.round((part.length / 3) * keep)) * 3;
    parts.push(target >= part.length ? part : MeshoptSimplifier.simplifySloppy(part, positions, 3, null, target, error)[0]);
  }
  const kept = new Uint32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    kept.set(p, at);
    at += p.length;
  }
  const [remap, unique] = MeshoptSimplifier.compactMesh(kept);
  const geometry = new THREE.BufferGeometry();
  for (const name of Object.keys(src.attributes)) {
    const a = src.attributes[name];
    const out = new THREE.BufferAttribute(new a.array.constructor(unique * a.itemSize), a.itemSize, a.normalized);
    for (let i = 0; i < remap.length; i++) {
      const to = remap[i];
      if (to === 0xffffffff) continue;
      for (let k = 0; k < a.itemSize; k++) out.setComponent(to, k, a.getComponent(i, k));
    }
    geometry.setAttribute(name, out);
  }
  geometry.setIndex(new THREE.BufferAttribute(kept, 1));
  return geometry;
}

// The man's own material, posed from the recording instead of from live bones.
function crowdMaterial(source, texture, rigid) {
  const m = source.clone();
  m.onBeforeCompile = (shader) => {
    shader.uniforms.crowdBones = { value: texture };
    const weights = rigid
      ? 'return crowdBone(row, 0);'
      : `return crowdBone(row, int(skinIndex.x)) * skinWeight.x + crowdBone(row, int(skinIndex.y)) * skinWeight.y
          + crowdBone(row, int(skinIndex.z)) * skinWeight.z + crowdBone(row, int(skinIndex.w)) * skinWeight.w;`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform highp sampler2D crowdBones;
attribute vec3 crowdFrame;
${rigid ? '' : 'attribute vec4 skinIndex;\nattribute vec4 skinWeight;'}
mat4 crowdBone(int row, int i) {
  return mat4(texelFetch(crowdBones, ivec2(i * 4, row), 0), texelFetch(crowdBones, ivec2(i * 4 + 1, row), 0),
              texelFetch(crowdBones, ivec2(i * 4 + 2, row), 0), texelFetch(crowdBones, ivec2(i * 4 + 3, row), 0));
}
mat4 crowdPose(int row) {
  ${weights}
}`)
      .replace('#include <skinbase_vertex>', 'mat4 crowdSkin = crowdPose(int(crowdFrame.z < 0.5 ? crowdFrame.x : crowdFrame.y));')
      .replace('#include <skinnormal_vertex>', 'objectNormal = mat3(crowdSkin) * objectNormal;')
      .replace('#include <skinning_vertex>', 'transformed = (crowdSkin * vec4(transformed, 1.0)).xyz;');
  };
  m.customProgramCacheKey = () => (rigid ? 'crowd-rigid' : 'crowd-skin');
  return m;
}

function makeBlobs(scene) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const geometry = new THREE.PlaneGeometry(1.3, 1.3);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.55, depthWrite: false, fog: false });
  blobs = new THREE.InstancedMesh(geometry, material, config.crowd.capacity * 2);
  blobs.count = 0;
  blobs.frustumCulled = false;
  blobs.renderOrder = 1;
  blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(blobs);
}

// A new shape using the same data (so the batch can add its own per-man attribute).
function shareOf(src) {
  const geometry = new THREE.BufferGeometry();
  for (const name of Object.keys(src.attributes)) geometry.setAttribute(name, src.attributes[name]);
  geometry.setIndex(src.index);
  return geometry;
}
