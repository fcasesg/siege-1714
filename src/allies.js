import * as THREE from 'three';
import { config } from './config.js';
import { createSoldier } from './soldier.js';
import { rayToBox } from './geometry.js';

// The Coronela: the city's guild militia, fighting beside the hero. A few men hold
// posts behind the cover in the square (the barricade, the gabions by the cannon),
// shoot at the Bourbons coming through the breach and meet them with the bayonet.
// When one falls, another runs up from the street behind, though more slowly as
// the assault goes on: in the end the militia cannot hold, and the square is lost.
export async function createAllies(scene, enemies, spots) {
  const c = config.allies;
  const soldiers = [];
  const note = document.querySelector('#loading small');
  const total = c.posts.length + 3 + config.timbal.help;
  for (let i = 0; i < total; i++) {
    soldiers.push(await createSoldier(scene, { side: 'coronela' }));
    if (note && i % 10 === 0) note.textContent = `Mustering the Coronela… ${i} of ${total}`;
  }

  let sinceShot = 10;
  const squad = {
    get soldiers() {
      return [...soldiers, ...enemies];
    },
    mayStrike: () => true,
    mayShoot: () => true, // militia fire at will (a man told to wait would charge instead)
    aimError: () => c.aim,
    trespass: () => false,
  };

  // Which post each man holds, and when each empty post is filled again.
  const holder = c.posts.map(() => null);
  const refillIn = c.posts.map(() => 0);

  for (const s of soldiers) {
    s.squad = squad;
    // He fights the nearest Bourbon close enough to his post; otherwise he has no foe and holds it.
    s.chooseFoe = () => {
      let best = null;
      let bestD = Infinity;
      for (const e of enemies) {
        if (!e.active || !e.alive) continue;
        if (s.post && Math.hypot(e.position.x - s.post.x, e.position.z - s.post.z) > c.leash) continue;
        const d = Math.hypot(e.position.x - s.position.x, e.position.z - s.position.z);
        if (d < bestD) {
          best = e;
          bestD = d;
        }
      }
      return best;
    };
  }

  // Fresh men appear somewhere deep in the streets (behind the back barricade, in the
  // lanes, by Santa Maria) and find their way to the square. Never where the player can
  // see: a spot in front of the camera with no house in the way is skipped, and so is one
  // close to the hero. Of the hidden spots, the nearest to the square is used.
  const forward = new THREE.Vector3();
  const toSpot = new THREE.Vector3();
  let colliders = [];
  const wallsBetween = (ax, az, bx, bz) => {
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz);
    for (const box of colliders) {
      if (box.heroOnly || box.low || box.stone) continue;
      const cut = rayToBox(ax, az, dx / length, dz / length, box);
      if (cut && cut.near < length) return true;
    }
    return false;
  };
  function hiddenSpot(hero) {
    const cam = allies.camera;
    const hidden = [];
    for (const p of spots) {
      if (Math.hypot(p.x - hero.position.x, p.z - hero.position.z) < c.spawnClear) continue;
      if (cam) {
        cam.getWorldDirection(forward);
        toSpot.subVectors(p, cam.position).setY(0);
        const d = toSpot.length();
        forward.setY(0).normalize();
        if (toSpot.dot(forward) / d > -0.2 && !wallsBetween(cam.position.x, cam.position.z, p.x, p.z)) continue;
      }
      hidden.push({ p, d: allies.home ? allies.home.distance(p.x, p.z) : 0 });
    }
    // One of the three nearest to the square, so they do not all come the same way.
    hidden.sort((a, b) => a.d - b.d);
    const pick = hidden.slice(0, 3);
    const best = pick.length ? pick[Math.floor(Math.random() * pick.length)].p : null;
    return best && best.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.5, 0, (Math.random() - 0.5) * 1.5));
  }
  let pendingHelp = 0; // timbal men still to come, waiting for a hidden spot

  function send(postIndex, start, route = []) {
    const s = soldiers.find((x) => !x.active);
    if (!s) return;
    const [x, z] = c.posts[postIndex];
    s.spawn(start, [...route, new THREE.Vector3(x, 0, z)]);
    s.post = new THREE.Vector3(x, 0, z);
    s.postFacing = 0; // facing the wall and the breach (0 faces -z, towards the wall)
    s.facing = 0;
    s.group.rotation.y = 0;
    holder[postIndex] = s;
  }

  const allies = {
    soldiers,
    // The timbal's call: a band of men comes running from the street. They hold no post:
    // they go for the nearest Bourbon anywhere, and fight until they fall.
    help(count) {
      for (let n = 0; n < count; n++) {
        pendingHelp++;
      }
    },
    // How many posts are manned: more as more Bourbons come, though fewer than them.
    wanted: (strength) => Math.min(c.posts.length, c.base + Math.floor(strength * c.ratio)),
    // Fresh men at the first posts at the start of a stand.
    restart(strength = 0) {
      for (const s of soldiers) s.remove();
      pendingHelp = 0;
      for (let i = 0; i < c.posts.length; i++) {
        refillIn[i] = 0;
        holder[i] = null;
        if (i >= allies.wanted(strength)) continue;
        const [x, z] = c.posts[i];
        send(i, new THREE.Vector3(x, 0, z));
      }
    },
    camera: null, // set by the game: used to keep fresh men out of sight as they appear
    home: null, // set by the game: the way to the square from anywhere in the streets (nav.js)
    update(dt, time, hero, allColliders, strength = 0) {
      colliders = allColliders;
      const manned = allies.wanted(strength);
      sinceShot += dt;
      if (soldiers.some((s) => s.active && s.alive && s.state === 'aim')) sinceShot = 0;
      for (let i = 0; i < manned; i++) {
        const s = holder[i];
        if (s && s.active && s.alive) continue;
        // Nobody holds this post: after a while another man comes up from the street.
        if (s) {
          holder[i] = null;
          const k = Math.min(1, time / c.slowestBy);
          refillIn[i] = c.reinforce[0] + (c.reinforce[1] - c.reinforce[0]) * k;
        }
        refillIn[i] -= dt;
        if (refillIn[i] <= 0 && hero.alive) {
          const start = hiddenSpot(hero);
          if (start) send(i, start); // otherwise he waits until there is somewhere unseen
        }
      }
      // The timbal's men, as hidden spots allow: they make for the square, then fight anyone.
      while (pendingHelp > 0 && hero.alive) {
        const s = soldiers.find((x) => !x.active);
        const start = s && hiddenSpot(hero);
        if (!start) break;
        pendingHelp--;
        s.spawn(start, [new THREE.Vector3((Math.random() - 0.5) * 10, 0, 8 + Math.random() * 6)]);
        s.post = null;
      }
      // Bodies are cleared after a while.
      for (const s of soldiers) {
        if (s.active && !s.alive && s.deadFor > c.bodies) s.remove();
      }
      for (const s of soldiers) s.update(dt, hero, colliders);
    },
  };
  return allies;
}
