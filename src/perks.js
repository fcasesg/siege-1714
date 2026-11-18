import { config } from './config.js';

// Gifts of the siege: every so often the fight pauses for a breath and the player
// picks one of three. They stack for the rest of the stand, so every run is built a
// little differently. Each changes numbers in config; all are undone on restart.
const PERKS = [
  { name: 'Whetted sickles', text: 'Every cut bites deeper: soldiers fall in fewer blows.', apply: (c) => { c.combo.damage += 0.5; } },
  { name: 'Quick hands', text: 'Your four-cut combo is faster.', apply: (c) => { c.combo.speed *= 1.15; } },
  { name: 'Wide reaping', text: 'Each cut sweeps a wider arc and reaches further.', apply: (c) => { c.combo.arc += 0.3; c.combo.range += 0.25; } },
  { name: 'Whirlwind', text: 'The spin reaches further and throws men back.', apply: (c) => { c.heavy.range += 0.5; c.heavy.knockback += 0.6; } },
  { name: 'Slow-burning rage', text: 'Fury lasts four seconds longer.', apply: (c) => { c.fury.lasts += 4; } },
  { name: 'Quick to anger', text: 'Fury comes with one kill fewer.', apply: (c) => { c.fury.kills = Math.max(3, c.fury.kills - 1); } },
  { name: 'Harvester\'s hide', text: 'Thirty more health, and the wounds close a little now.', apply: (c, game) => { c.hero.health += 30; game.hero.health += 30; } },
  { name: 'Second wind', text: 'Health comes back sooner and faster.', apply: (c) => { c.hero.regenDelay = Math.max(1.5, c.hero.regenDelay - 1); c.hero.regenRate += 4; } },
  { name: 'Light on his feet', text: 'You run faster and roll again sooner.', apply: (c) => { c.hero.runSpeed += 0.6; c.dodge.cooldown *= 0.6; } },
  { name: 'Rally the Coronela', text: 'More militia stand with you.', apply: (c) => { c.allies.ratio += 0.08; } },
  { name: 'Guildsmen\'s resolve', text: 'Fallen militiamen are replaced twice as fast.', apply: (c) => { c.allies.reinforce = c.allies.reinforce.map((s) => s / 2); } },
  { name: 'An ear for the guns', text: 'You see where a cannonball will fall sooner.', apply: (c) => { c.bombard.warning += 0.7; } },
];

// The parts of config the perks change, copied at the start so a new stand starts clean.
const TOUCHED = ['combo', 'heavy', 'fury', 'hero', 'dodge', 'allies', 'bombard'];
const original = JSON.parse(JSON.stringify(Object.fromEntries(TOUCHED.map((k) => [k, config[k]]))));

export function createPerks(game) {
  const c = config.perks;
  const el = document.getElementById('perks');
  const list = el.querySelector('.cards');
  let next = c.every;
  let offered = null; // the three on offer while choosing
  let onDone = null;

  function choose(i) {
    if (!offered || !offered[i]) return;
    offered[i].apply(config, game);
    offered = null;
    el.style.display = 'none';
    if (onDone) onDone();
  }
  window.addEventListener('keydown', (e) => {
    if (!offered) return;
    const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (i >= 0) choose(i);
  });

  return {
    choosing: () => offered !== null,
    // Back to the plain Segador for a new stand.
    reset() {
      for (const k of TOUCHED) {
        for (const [key, value] of Object.entries(original[k])) config[k][key] = JSON.parse(JSON.stringify(value));
      }
      next = c.every;
      offered = null;
      el.style.display = 'none';
    },
    // Counts down while the fight goes on; when it is time, offers three and pauses.
    update(dt, done) {
      if (offered || !game.hero.alive) return;
      next -= dt;
      if (next > 0) return;
      next = c.every;
      const pool = [...PERKS];
      offered = [];
      while (offered.length < 3 && pool.length) offered.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      list.innerHTML = '';
      offered.forEach((p, i) => {
        const card = document.createElement('button');
        card.innerHTML = `<b>${i + 1}</b><strong>${p.name}</strong><span>${p.text}</span>`;
        card.addEventListener('click', () => choose(i));
        list.appendChild(card);
      });
      el.style.display = 'flex';
      onDone = done;
      if (document.pointerLockElement) document.exitPointerLock();
    },
  };
}
