import * as THREE from 'three';
import { config } from './config.js';
import { createSoldier } from './soldier.js';

// The Coronela: the city's guild militia, fighting beside the hero. A few men hold
// posts behind the cover in the square (the barricade, the gabions by the cannon),
// shoot at the Bourbons coming through the breach and meet them with the bayonet.
// When one falls, another runs up from the street behind, though more slowly as
// the assault goes on: in the end the militia cannot hold, and the square is lost.
export async function createAllies(scene, enemies, way) {
  const c = config.allies;
  const soldiers = [];
  for (let i = 0; i < c.posts.length + 3 + config.timbal.help; i++) soldiers.push(await createSoldier(scene, { side: 'coronela' }));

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

  // A fresh man starts out of sight in the lane behind the houses and comes through the
  // gap in the back barricade.
  const fromLane = () => way.start.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2));
  const lanePath = () => way.route.map((p) => p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, 0)));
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
        const s = soldiers.find((x) => !x.active);
        if (!s) return;
        s.spawn(fromLane(), lanePath());
        s.post = null;
        s.facing = 0;
        s.group.rotation.y = 0;
      }
    },
    // How many posts are manned: more as more Bourbons come, though fewer than them.
    wanted: (strength) => Math.min(c.posts.length, c.base + Math.floor(strength * c.ratio)),
    // Fresh men at the first posts at the start of a stand.
    restart(strength = 0) {
      for (const s of soldiers) s.remove();
      for (let i = 0; i < c.posts.length; i++) {
        refillIn[i] = 0;
        holder[i] = null;
        if (i >= allies.wanted(strength)) continue;
        const [x, z] = c.posts[i];
        send(i, new THREE.Vector3(x, 0, z));
      }
    },
    update(dt, time, hero, colliders, strength = 0) {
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
        if (refillIn[i] <= 0 && hero.alive) send(i, fromLane(), lanePath());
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
