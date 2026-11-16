import * as THREE from 'three';
import { config } from './config.js';
import { createSoldier } from './soldier.js';

// The wave director: sends soldiers in through the breach in groups, each group
// larger than the last, and keeps the fight fair: only a couple may strike at
// once, only one may shoot at a time, and soldiers the player cannot see hold back.
export async function createWaves(scene, breach) {
  const c = config.waves;
  const soldiers = [];
  for (let i = 0; i < c.most; i++) soldiers.push(await createSoldier(scene));

  const striking = (s) => s.active && s.alive && (s.state === 'windup' || s.state === 'lunge');
  const aiming = (s) => s.active && s.alive && s.state === 'aim';
  let sinceShot = 10;
  const squad = {
    soldiers, // so that a soldier's shot can find the others in its path
    mayStrike: () => soldiers.filter(striking).length < c.strikers,
    mayShoot: () => sinceShot > c.shotGap && !soldiers.some(aiming),
    aimError: () => Math.max(c.aimBest, c.aimWorst - (waves.number - 1) * c.aimImprove),
  };
  let coverIn = c.cover.every;
  for (const s of soldiers) s.squad = squad;

  const toSoldier = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const waves = {
    soldiers,
    number: 0, // the wave being fought (0 before the first)
    pause: c.firstDelay, // time before the next wave comes
    queue: 0, // soldiers of this wave still to come through
    nextIn: 0,
    cleared: false, // whether the current wave has been beaten
    onWave: null, // set by the game: called with the wave number when one begins
    onCleared: null, // set by the game: called when the last soldier of a wave falls
    onCoverFire: null, // set by the game: called with (x, y, z, dirX, dirZ) for each covering shot
    left: () => soldiers.filter((s) => s.active && s.alive).length + waves.queue,
    restart() {
      for (const s of soldiers) s.remove();
      waves.number = 0;
      waves.pause = c.firstDelay;
      waves.queue = 0;
      waves.cleared = false;
    },
    update(dt, hero, camera) {
      sinceShot += dt;
      if (soldiers.some(aiming)) sinceShot = 0;

      // Between waves: wait, then clear the fallen and send the next group.
      if (waves.queue === 0 && waves.left() === 0 && hero.alive && (waves.number === 0 || waves.cleared)) {
        waves.pause -= dt;
        if (waves.pause <= 0) {
          waves.number++;
          for (const s of soldiers) s.remove();
          waves.queue = Math.min(c.most, c.first + Math.floor((waves.number - 1) * c.growth));
          waves.nextIn = 0;
          waves.cleared = false;
          if (waves.onWave) waves.onWave(waves.number);
        }
      }
      // They come through the breach one after another.
      if (waves.queue > 0) {
        waves.nextIn -= dt;
        const free = soldiers.find((s) => !s.active);
        if (waves.nextIn <= 0 && free) {
          const start = new THREE.Vector3((Math.random() - 0.5) * 2, 0, breach.z - 7);
          const inside = new THREE.Vector3((Math.random() - 0.5) * 8, 0, breach.z + 6 + Math.random() * 3);
          free.spawn(start, inside);
          waves.queue--;
          waves.nextIn = c.spacing;
        }
      }
      if (waves.number > 0 && waves.queue === 0 && waves.left() === 0 && !waves.cleared) {
        waves.cleared = true;
        waves.pause = c.rest;
        if (waves.onCleared) waves.onCleared(waves.number);
      }

      // While men are still coming in, their comrades outside shoot at anyone standing near the breach.
      const coming = waves.queue > 0 || soldiers.some((s) => s.active && s.alive && s.goal);
      const hx = hero.position.x - breach.x;
      const hz = hero.position.z - breach.z;
      if (coming && hero.alive && Math.hypot(hx, hz) < c.cover.reach) {
        coverIn -= dt;
        if (coverIn <= 0) {
          coverIn = c.cover.every * (0.7 + Math.random() * 0.6);
          const fromX = breach.x + (Math.random() - 0.5) * 3;
          const fromZ = breach.z - 5;
          const dx = hero.position.x - fromX;
          const dz = hero.position.z - fromZ;
          const d = Math.hypot(dx, dz) || 1;
          if (waves.onCoverFire) waves.onCoverFire(fromX, 1.4, fromZ, dx / d, dz / d);
          if (Math.random() < c.cover.chance) hero.takeHit(c.cover.damage, fromX, fromZ);
        }
      } else coverIn = Math.min(coverIn, c.cover.every * 0.5);

      // Who can the player see? (Roughly: is the soldier in front of the camera.)
      camera.getWorldDirection(forward);
      for (const s of soldiers) {
        if (!s.active || !s.alive) continue;
        toSoldier.subVectors(s.position, camera.position).normalize();
        s.inView = toSoldier.dot(forward) > 0.55;
      }
      // Keep them from standing inside one another.
      for (let i = 0; i < soldiers.length; i++) {
        const a = soldiers[i];
        if (!a.active || !a.alive || a.state === 'lunge') continue;
        for (let j = i + 1; j < soldiers.length; j++) {
          const b = soldiers[j];
          if (!b.active || !b.alive || b.state === 'lunge') continue;
          const dx = b.position.x - a.position.x;
          const dz = b.position.z - a.position.z;
          const d = Math.hypot(dx, dz);
          const gap = c.elbowRoom;
          if (d >= gap || d < 1e-4) continue;
          const push = ((gap - d) / 2) * Math.min(1, dt * 8);
          a.position.x -= (dx / d) * push;
          a.position.z -= (dz / d) * push;
          b.position.x += (dx / d) * push;
          b.position.z += (dz / d) * push;
        }
      }
    },
  };
  return waves;
}
