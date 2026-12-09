import * as THREE from 'three';
import { config } from './config.js';
import { createSoldier } from './soldier.js';

// The assault director: keeps soldiers coming in through the breach without a
// break, more of them at once as time goes on, and keeps the fight fair: only a couple may strike at
// once, only one may shoot at a time, and soldiers the player cannot see hold back.
export async function createWaves(scene, breach) {
  const c = config.waves;
  const soldiers = [];
  // A few more than can fight at once, so that fresh men can come in while the fallen still lie there.
  const most = c.growth[c.growth.length - 1][1];
  const note = document.querySelector('#loading small');
  for (let i = 0; i < most + 6; i++) {
    soldiers.push(await createSoldier(scene));
    if (note && i % 10 === 0) note.textContent = `Mustering the Bourbon army… ${i} of ${most + 6}`;
  }
  // (The pool is made at the start: making soldiers mid-fight would cause a stutter.)
  // The firing line: musketeers who stay outside the wall behind their gabions for the
  // whole fight. They shoot only at a man who comes out past the breach.
  const sentries = [];
  for (let i = 0; i < c.sentries.posts.length; i++) sentries.push(await createSoldier(scene));
  const postSentries = () => sentries.forEach((s, i) => {
    s.spawn(new THREE.Vector3(c.sentries.posts[i], 0, breach.z - c.sentries.back), [], true);
    s.facing = Math.PI; // facing the city
    s.group.rotation.y = Math.PI;
    s.rest = 0.4 + i * 0.5; // they do not all fire at the same instant
  });
  postSentries();

  // The limits on how many may strike or shoot at once are there to keep the fight fair
  // for the player; they apply only to men fighting the hero, not to fights with the militia.
  let heroRef = null;
  const atHero = (s) => s.foe === heroRef;
  const striking = (s) => s.active && s.alive && atHero(s) && (s.state === 'windup' || s.state === 'lunge');
  const aiming = (s) => s.active && s.alive && atHero(s) && s.state === 'aim';
  let sinceShot = 10;
  const squad = {
    // Everyone a musket ball could hit on its way, of either side.
    get soldiers() {
      return waves.friends.length ? [...soldiers, ...waves.friends] : soldiers;
    },
    mayStrike: (s) => !atHero(s) || soldiers.filter(striking).length < c.strikers + Math.floor((waves.strength() - c.first) / c.strikersPer),
    mayShoot: (s) => !atHero(s) || (sinceShot > c.shotGap && !soldiers.some(aiming)),
    aimError: (s) => (s.order ? config.volley.aim : s.sentry ? c.sentries.aim : Math.max(c.aimBest, c.aimWorst - (waves.strength() - c.first) * c.aimImprove)),
    trespass: () => trespassing,
  };
  let trespassing = false; // whether the hero has come out past the breach
  for (const s of sentries) s.squad = squad;
  for (const s of soldiers) {
    s.squad = squad;
    // Each fights whoever is nearest: the hero or a militiaman (the hero counts a little nearer).
    s.chooseFoe = (hero) => {
      if (s.order) return hero.alive ? hero : null; // a man in the volley line aims at the hero only
      if (s.pursuer) return hero.alive ? hero : null; // a hunter goes after the hero wherever he is
      let best = hero.alive ? hero : null;
      let bestD = best ? Math.hypot(hero.position.x - s.position.x, hero.position.z - s.position.z) * 0.8 : Infinity;
      for (const f of waves.friends) {
        if (!f.active || !f.alive) continue;
        const d = Math.hypot(f.position.x - s.position.x, f.position.z - s.position.z);
        if (d < bestD) {
          best = f;
          bestD = d;
        }
      }
      return best;
    };
  }

  // The volley line: idle, forming (marching to their spots), present (aiming, about to
  // fire), reloading (between volleys).
  const volley = { phase: 'idle', next: config.volley.firstAt, men: [], t: 0, fired: 0 };
  const call = (text) => waves.onCall && waves.onCall(text);
  function updateVolley(dt, hero) {
    const v = config.volley;
    volley.t += dt;
    const line = volley.men.filter((s) => s.active && s.alive && s.order);
    const release = () => {
      for (const s of volley.men) s.order = null;
      volley.men = [];
      volley.phase = 'idle';
      const k = Math.min(1, waves.time / v.fastestBy);
      volley.next = v.every[0] + (v.every[1] - v.every[0]) * k;
    };
    if (volley.phase === 'idle') {
      volley.next -= dt;
      const free = soldiers.filter((s) => !s.active);
      if (volley.next > 0 || !hero.alive || free.length < v.men) return;
      // A file of men comes in through the breach and spreads into a line across the square.
      const z = breach.z + v.distance;
      volley.men = free.slice(0, v.men);
      volley.men.forEach((s, i) => {
        const x = (i - (v.men - 1) / 2) * v.spacing;
        const lane = (Math.random() - 0.5) * config.arena.breachPath * 0.4;
        s.spawn(new THREE.Vector3((Math.random() - 0.5) * 3, 0, breach.z - c.startBack + i * 1.2), [
          new THREE.Vector3(lane, 0, breach.z - 4),
          new THREE.Vector3(lane, 0, breach.z + 3.5),
          new THREE.Vector3(x, 0, z),
        ]);
        s.counted = false;
        s.order = { x, z };
        s.wasInLine = true; // more likely to leave something behind
      });
      volley.phase = 'forming';
      volley.t = 0;
      volley.fired = 0;
      return;
    }
    if (!line.length) {
      release(); // all dead or broken: the line is gone
      return;
    }
    const ready = line.every((s) => s.state === 'aim');
    if (volley.phase === 'forming' && (ready || volley.t > v.formFor)) {
      volley.phase = 'present';
      volley.t = 0;
      call('¡Apunten!');
    } else if (volley.phase === 'present' && volley.t >= v.ready) {
      // Fire! Every man presenting his musket fires within a split second of the others.
      for (const s of line) if (s.state === 'aim') s.timer = Math.min(s.timer, config.soldier.shot.lockTime + Math.random() * 0.08);
      call('¡Fuego!');
      volley.fired++;
      volley.phase = 'reloading';
      volley.t = 0;
    } else if (volley.phase === 'reloading' && volley.t >= v.reloadWait) {
      if (volley.fired >= v.volleys) release();
      else if (ready) {
        volley.phase = 'present';
        volley.t = 0;
        call('¡Apunten!');
      }
    }
  }

  const toSoldier = new THREE.Vector3();
  const backWay = new THREE.Vector3(0, 0, config.arena.depth / 2 - 2.6); // just inside the barricade in the street behind
  const forward = new THREE.Vector3();
  const waves = {
    soldiers,
    sentries,
    friends: [], // the militia fighting beside the hero: set by the game once they exist
    time: 0, // seconds the assault has lasted
    kills: 0, // soldiers the hero has cut down
    nextIn: c.firstDelay, // time before another man may come through
    // How many soldiers should be on the field at once right now.
    strength() {
      const g = c.growth;
      const t = waves.time;
      for (let i = 1; i < g.length; i++) {
        if (t <= g[i][0]) return Math.floor(g[i - 1][1] + ((t - g[i - 1][0]) / (g[i][0] - g[i - 1][0])) * (g[i][1] - g[i - 1][1]));
      }
      return g[g.length - 1][1];
    },
    fighting: () => soldiers.filter((s) => s.active && s.alive).length,
    onCall: null, // set by the game: shows a word of command ("Apunten!") on screen
    restart() {
      for (const s of soldiers) s.remove();
      volley.phase = 'idle';
      volley.next = config.volley.firstAt;
      volley.men = [];
      postSentries();
      waves.time = 0;
      waves.kills = 0;
      waves.nextIn = c.firstDelay;
    },
    update(dt, hero, camera) {
      heroRef = hero;
      sinceShot += dt;
      if (soldiers.some(aiming)) sinceShot = 0;
      if (hero.alive) waves.time += dt;

      // Count the fallen, and clear each body away after it has lain a while.
      for (const s of soldiers) {
        if (!s.active || s.alive) continue;
        if (!s.counted) {
          s.counted = true;
          waves.kills++;
        }
        if (s.deadFor > c.bodies) s.remove();
      }
      // Whenever there are fewer on the field than there should be, another runs in.
      waves.nextIn -= dt;
      const free = soldiers.find((s) => !s.active);
      if (hero.alive && free && waves.nextIn <= 0 && waves.fighting() < waves.strength()) {
        // Late in the assault the city has fallen elsewhere and some come over the barricade
        // in the street behind: only when the player is not looking that way, so nobody appears from nowhere.
        camera.getWorldDirection(forward);
        toSoldier.subVectors(backWay, camera.position).normalize();
        const behindUnseen = toSoldier.dot(forward) < 0.2;
        if (waves.time > c.backFrom && behindUnseen && Math.random() < c.backShare) {
          free.spawn(backWay.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, 0)), [
            new THREE.Vector3((Math.random() - 0.5) * 12, 0, backWay.z - 6 - Math.random() * 6),
          ]);
        } else {
          // He starts out of sight beyond the battery and runs in through the middle of the breach.
          // If the hero has come out through the breach, they start far off in the fog instead.
          const outside = hero.position.z < breach.z;
          const start = new THREE.Vector3((Math.random() - 0.5) * 3, 0, breach.z - (outside ? c.startBackOutside : c.startBack));
          const lane = (Math.random() - 0.5) * config.arena.breachPath * 0.4; // single file through the narrow way
          free.spawn(start, [
            new THREE.Vector3((Math.random() - 0.5) * 2, 0, breach.z - c.startBack), // through the gap between the gabions
            new THREE.Vector3(lane, 0, breach.z - 4),
            new THREE.Vector3(lane, 0, breach.z + 3.5),
            new THREE.Vector3((Math.random() - 0.5) * 9, 0, breach.z + 7 + Math.random() * 3),
          ]);
        }
        free.counted = false;
        waves.nextIn = Math.max(c.fastest, c.spacing - waves.strength() * 0.004); // they pour in faster as the assault grows
      }

      // A few men always hunt the hero, wherever he goes in the streets, so the fight
      // follows him and nobody is left standing about: the nearest free men are picked.
      const hunting = soldiers.filter((s) => s.active && s.alive && s.pursuer).length;
      if (hunting < c.pursuers && hero.alive) {
        const free = soldiers
          .filter((s) => s.active && s.alive && !s.pursuer && !s.order && !s.route.length)
          .sort((a, b) => Math.hypot(a.position.x - hero.position.x, a.position.z - hero.position.z) - Math.hypot(b.position.x - hero.position.x, b.position.z - hero.position.z));
        for (const s of free.slice(0, c.pursuers - hunting)) s.pursuer = true;
      }

      updateVolley(dt, hero);

      trespassing = hero.alive && hero.position.z < breach.z - c.sentries.line;

      // Who can the player see? (Roughly: is the soldier in front of the camera.)
      camera.getWorldDirection(forward);
      for (const s of [...soldiers, ...sentries]) {
        if (!s.active) continue;
        toSoldier.subVectors(s.position, camera.position).normalize();
        s.inView = toSoldier.dot(forward) > 0.55;
      }
      // Keep them from standing inside one another (militia included).
      const everyone = waves.friends.length ? [...soldiers, ...waves.friends] : soldiers;
      for (let i = 0; i < everyone.length; i++) {
        const a = everyone[i];
        if (!a.active || !a.alive || a.state === 'lunge') continue;
        for (let j = i + 1; j < everyone.length; j++) {
          const b = everyone[j];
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
