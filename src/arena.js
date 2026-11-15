import * as THREE from 'three';
import { config } from './config.js';
import { stoneTexture, groundTexture, plasterTexture, tiled } from './textures.js';

// The Santa Clara breach, seen from inside the city.
// North (negative z) is the broken city wall; enemies will come through the gap.
// East and west are house fronts; south is a street barricade.
export function createArena(scene) {
  const w = config.world;
  const a = config.arena;
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const colliders = []; // flat boxes the hero cannot walk through
  const occluders = []; // solid things the camera must not pass through

  scene.fog = new THREE.FogExp2(w.fogColor, w.fogDensity);
  scene.background = new THREE.Color(w.fogColor);
  addSky(scene);

  const stoneTex = stoneTexture();
  const plasterTex = plasterTexture();

  // A solid block that blocks both the hero and the camera.
  function solid(wd, h, d, x, z, material, { y = h / 2, rotY = 0, collide = true } = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wd, h, d), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    occluders.push(mesh);
    if (collide) colliders.push({ minX: x - wd / 2, maxX: x + wd / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    return mesh;
  }
  const stoneMat = (rx, ry) =>
    new THREE.MeshStandardMaterial({ map: tiled(stoneTex, rx, ry), color: 0xa8acb0, roughness: 0.95 });

  // Ground.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(w.groundSize, w.groundSize),
    new THREE.MeshStandardMaterial({ map: tiled(groundTexture(), 30, 30), color: 0x8a8274, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // --- The city wall with its breach -------------------------------------
  const wallZ = -a.depth / 2;
  const gap = a.breachWidth / 2;
  const wallLen = 40;
  for (const side of [-1, 1]) {
    const cx = side * (gap + wallLen / 2);
    solid(wallLen, a.wallHeight, a.wallThickness, cx, wallZ, stoneMat(wallLen / 4, a.wallHeight / 4));
    // Broken, stepped edge where the wall was blown away.
    for (let i = 0; i < 5; i++) {
      const h = a.wallHeight * (0.85 - i * 0.16) * (0.85 + rand() * 0.3);
      const bw = 1.1 + rand() * 0.6;
      solid(bw, h, a.wallThickness * (0.7 + rand() * 0.4), side * (gap - 0.5 - i * 0.9), wallZ + (rand() - 0.5) * 0.6,
        stoneMat(0.4, h / 4), { rotY: (rand() - 0.5) * 0.3, collide: i < 2 });
    }
  }

  // Rubble spilling out of the breach into the city.
  const rubbleMat = new THREE.MeshStandardMaterial({ map: tiled(stoneTex, 0.3, 0.3), color: 0x9a948a, roughness: 1 });
  for (let i = 0; i < 160; i++) {
    const spread = Math.pow(rand(), 0.7);
    const x = (rand() - 0.5) * (a.breachWidth + 8) * (0.4 + spread);
    const z = wallZ - 3 + spread * 13 * rand() + rand() * 2;
    let size = 0.15 + Math.pow(rand(), 2) * 0.9;
    if (Math.abs(x) < 3 && size > 0.5) size = 0.3; // keep a clear path through the middle of the breach
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), rubbleMat);
    rock.position.set(x, size * 0.35, z);
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rock.scale.y = 0.6 + rand() * 0.5;
    rock.castShadow = size > 0.4;
    rock.receiveShadow = true;
    scene.add(rock);
    if (size > 0.75) {
      occluders.push(rock);
      colliders.push({ minX: x - size * 0.7, maxX: x + size * 0.7, minZ: z - size * 0.7, maxZ: z + size * 0.7 });
    }
  }
  // Fallen wall chunks.
  for (let i = 0; i < 7; i++) {
    const s = 1 + rand() * 1.2;
    const x = (rand() - 0.5) * 22;
    const z = wallZ + 3 + rand() * 7;
    if (Math.abs(x) < 2.5) continue; // keep the middle of the breach open
    const chunk = solid(s * 1.4, s * 0.8, s, x, z, stoneMat(0.5, 0.3), { y: s * 0.3, rotY: rand() * 3 });
    chunk.rotation.z = (rand() - 0.5) * 0.5;
  }

  // --- House fronts on both sides ------------------------------------------
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4a2f26, roughness: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: 1 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 });
  const tints = [0xb8a88c, 0xa89880, 0xc0b49c, 0x9c8c78, 0xb09c84];
  for (const side of [-1, 1]) {
    let z = wallZ + a.wallThickness / 2 + 0.5;
    while (z < a.depth / 2) {
      const len = 5 + rand() * 3;
      const h = 6.5 + rand() * 4;
      const deep = 7;
      const x = side * (a.width / 2 + deep / 2);
      const mat = new THREE.MeshStandardMaterial({
        map: tiled(plasterTex, len / 5, h / 5), color: tints[Math.floor(rand() * tints.length)], roughness: 0.95,
      });
      solid(deep, h, len, x, z + len / 2, mat);

      // Pitched roof.
      const shape = new THREE.Shape([
        new THREE.Vector2(-deep / 2 - 0.3, 0), new THREE.Vector2(deep / 2 + 0.3, 0), new THREE.Vector2(0, 2.2),
      ]);
      const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false }), roofMat);
      roof.position.set(x, h, z);
      roof.castShadow = true;
      scene.add(roof);

      // Dark windows and a door on the face that looks onto the square.
      const faceX = side * (a.width / 2) - side * 0.03;
      const floors = Math.floor((h - 2.6) / 2.4);
      for (let f = 0; f < floors; f++) {
        for (const off of [-len / 4, len / 4]) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.85), darkMat);
          win.position.set(faceX, 3.6 + f * 2.4, z + len / 2 + off);
          scene.add(win);
          if (rand() < 0.6) {
            const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.42), woodMat);
            shutter.position.set(faceX - side * 0.06, 3.6 + f * 2.4, z + len / 2 + off + 0.66);
            scene.add(shutter);
          }
        }
      }
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 1.2), woodMat);
      door.position.set(faceX, 1.1, z + len / 2 + (rand() - 0.5) * (len / 3));
      scene.add(door);

      z += len;
    }
  }

  // --- Street barricade at the back ----------------------------------------
  const backZ = a.depth / 2;
  colliders.push({ minX: -a.width / 2, maxX: a.width / 2, minZ: backZ - 0.8, maxZ: backZ + 2 });
  for (let i = 0; i < 26; i++) {
    const x = -a.width / 2 + rand() * a.width;
    const tier = rand() < 0.35 ? 1 : 0;
    if (rand() < 0.5) {
      const s = 0.8 + rand() * 0.5;
      solid(s, s, s, x, backZ + (rand() - 0.5) * 0.8, woodMat, { y: s / 2 + tier * 0.9, rotY: rand(), collide: false });
    } else {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 1.0, 10), woodMat);
      barrel.position.set(x, 0.5 + tier * 0.95, backZ + (rand() - 0.5) * 0.8);
      barrel.castShadow = true;
      scene.add(barrel);
      occluders.push(barrel);
    }
  }
  for (let i = 0; i < 6; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5 + rand() * 3, 0.22, 0.22), woodMat);
    beam.position.set((rand() - 0.5) * a.width * 0.8, 1.0 + rand() * 1.1, backZ - 0.5 + rand() * 0.4);
    beam.rotation.set(0, (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.5);
    beam.castShadow = true;
    scene.add(beam);
  }

  // Invisible limits so the hero cannot wander off into the fog beyond the wall.
  colliders.push({ minX: -60, maxX: 60, minZ: wallZ - 16, maxZ: wallZ - 12 });
  colliders.push({ minX: -gap - 12, maxX: -gap - 8, minZ: wallZ - 14, maxZ: wallZ });
  colliders.push({ minX: gap + 8, maxX: gap + 12, minZ: wallZ - 14, maxZ: wallZ });

  // --- Light ---------------------------------------------------------------
  scene.add(new THREE.HemisphereLight(0x6f84ad, 0x241c16, a.skyLight));
  const dawn = new THREE.DirectionalLight(0xa9bfe8, a.dawnLight);
  dawn.position.set(-20, 16, -26); // low, from beyond the wall
  dawn.castShadow = true;
  dawn.shadow.mapSize.set(2048, 2048);
  const s = 28;
  Object.assign(dawn.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
  dawn.shadow.bias = -0.0006;
  scene.add(dawn);

  // --- Fires ---------------------------------------------------------------
  const fires = [
    createFire(scene, new THREE.Vector3(gap + 2.5, 0, wallZ + 4.5), 1.3, true, woodMat, rand),
    createFire(scene, new THREE.Vector3(-a.width / 2 + 2.2, 0, wallZ + 12), 0.9, false, woodMat, rand),
  ];

  return {
    colliders,
    occluders,
    heroStart: new THREE.Vector3(0, 0, a.depth / 2 - 6),
    update(dt, time) {
      for (const fire of fires) fire.update(dt, time);
    },
  };
}

// A dome painted with a pre-dawn gradient: paler at the horizon, dark overhead.
function addSky(scene) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(200, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x0a111c) },
        horizon: { value: new THREE.Color(0x56708f) },
        glow: { value: new THREE.Color(0xc07a50) },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        varying vec3 vDir; uniform vec3 top; uniform vec3 horizon; uniform vec3 glow;
        void main(){
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 c = mix(horizon, top, pow(h, 0.45));
          // a faint warm band low in the sky beyond the wall, where the sun will rise
          float east = clamp(-vDir.z, 0.0, 1.0);
          c += glow * pow(east, 3.0) * pow(1.0 - h, 6.0) * 0.6;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);
}

// A burning pile of timber: flames, rising embers and a flickering warm light.
function createFire(scene, position, size, castShadow, woodMat, rand) {
  const c = config.fire;
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);

  for (let i = 0; i < 6; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.4 * size, 0.2, 0.2), woodMat);
    beam.position.set((rand() - 0.5) * 0.6, 0.15 + i * 0.09, (rand() - 0.5) * 0.6);
    beam.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI, (rand() - 0.5) * 0.3);
    beam.castShadow = true;
    group.add(beam);
  }

  const flames = [];
  const colors = [0xff5a14, 0xff8a22, 0xffc452];
  for (let i = 0; i < 5; i++) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.34 * size * (1 - i * 0.12), 1.5 * size * (1 - i * 0.1), 7, 1, true),
      new THREE.MeshBasicMaterial({
        color: colors[i % 3], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false, side: THREE.DoubleSide,
      }),
    );
    flame.position.set((rand() - 0.5) * 0.7 * size, 0.8 * size, (rand() - 0.5) * 0.7 * size);
    flame.userData = { phase: rand() * 10, baseY: flame.position.y };
    group.add(flame);
    flames.push(flame);
  }

  const light = new THREE.PointLight(c.color, c.intensity * size, c.reach, 1.6);
  light.position.set(0, 1.3 * size, 0);
  if (castShadow) {
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -0.004;
    light.shadow.camera.near = 0.3;
    light.shadow.camera.far = c.reach;
  }
  group.add(light);

  // Embers: small bright points that rise, drift and restart.
  const count = 50;
  const positions = new Float32Array(count * 3);
  const ember = [];
  for (let i = 0; i < count; i++) ember.push({ life: rand() * 3, speed: 0.8 + rand() * 1.4, dx: rand() - 0.5, dz: rand() - 0.5 });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xffa040, size: 0.07, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false,
  }));
  points.frustumCulled = false;
  group.add(points);

  return {
    update(dt, time) {
      const flicker = 0.8 + 0.12 * Math.sin(time * 11 + position.x) + 0.08 * Math.sin(time * 23.7 + position.z);
      light.intensity = c.intensity * size * flicker;
      for (const flame of flames) {
        const p = flame.userData.phase;
        flame.scale.set(1 + 0.2 * Math.sin(time * 9 + p), 1 + 0.3 * Math.sin(time * 13 + p * 2), 1 + 0.2 * Math.cos(time * 8 + p));
        flame.position.y = flame.userData.baseY + 0.08 * Math.sin(time * 15 + p);
        flame.rotation.y += dt * 2;
      }
      for (let i = 0; i < count; i++) {
        const e = ember[i];
        e.life += dt;
        if (e.life > 3) e.life = 0;
        positions[i * 3] = e.dx * (0.5 + e.life * 0.6) * size + Math.sin(time * 2 + i) * 0.1;
        positions[i * 3 + 1] = 0.4 + e.life * e.speed * 1.6;
        positions[i * 3 + 2] = e.dz * (0.5 + e.life * 0.6) * size;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
