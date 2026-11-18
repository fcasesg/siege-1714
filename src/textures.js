import * as THREE from 'three';

// Real photographed surfaces (free, from Poly Haven; see CREDITS.md).
// Each has a colour image and a "relief" image that makes light catch the bumps.
const FILES = {
  wall: 'large_sandstone_blocks_01', // city wall and stone ground floors
  plaster: 'worn_plaster_wall', // upper floors of houses
  ground: 'cobblestone_05',
  roof: 'clay_roof_tiles_02',
  wood: 'wood_planks_dirt',
  rubble: 'defense_wall',
  mud: 'brown_mud_rocks_01', // the trampled ground outside the wall
};

export async function loadSurfaces() {
  const loader = new THREE.TextureLoader();
  const surfaces = {};
  await Promise.all(
    Object.entries(FILES).map(async ([key, name]) => {
      const [map, normalMap] = await Promise.all([
        loader.loadAsync(`/assets/textures/${name}_diff.jpg`),
        loader.loadAsync(`/assets/textures/${name}_nor.jpg`),
      ]);
      for (const t of [map, normalMap]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
      }
      map.colorSpace = THREE.SRGBColorSpace;
      surfaces[key] = { map, normalMap };
    }),
  );
  return surfaces;
}

// A material made from one of the surfaces, optionally tinted.
export function surfaceMaterial(surface, { color = 0xffffff, roughness = 0.95, relief = 1, repeat = null } = {}) {
  let { map, normalMap } = surface;
  if (repeat) {
    map = map.clone();
    normalMap = normalMap.clone();
    for (const t of [map, normalMap]) {
      t.repeat.set(repeat[0], repeat[1]);
      t.needsUpdate = true;
    }
  }
  return new THREE.MeshStandardMaterial({
    map, normalMap, normalScale: new THREE.Vector2(relief, relief), color, roughness,
  });
}

// A box whose surface image repeats every `tile` metres on every face,
// so stones are the same size on a big wall and a small block.
export function boxGeometry(w, h, d, tile = 3) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const faceSize = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let face = 0; face < 6; face++) {
    for (let i = 0; i < 4; i++) {
      const k = face * 4 + i;
      uv.setXY(k, (uv.getX(k) * faceSize[face][0]) / tile, (uv.getY(k) * faceSize[face][1]) / tile);
    }
  }
  return geo;
}
