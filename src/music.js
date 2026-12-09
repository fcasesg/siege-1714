// The music: Els Segadors (recording by the Generalitat de Catalunya, Wikimedia Commons,
// free to use with attribution; see CREDITS.md). It starts once the assault begins,
// loops quietly under the fight and plays faster, at the same pitch, when the hero
// does: in Fury, in espardenyes, and a little more as the assault grows.
// M mutes it; the choice is kept in the browser.
import { config } from './config.js';

export function createMusic() {
  const c = config.music;
  const audio = new Audio(`${import.meta.env.BASE_URL}assets/audio/els_segadors.m4a`);
  audio.loop = true;
  audio.preservesPitch = true; // faster without going higher, like a band picking up the beat
  audio.volume = c.volume;
  let muted = false;
  try {
    muted = localStorage.getItem('siege1714.muted') === '1';
  } catch {}
  let rate = 1;

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat) return;
    muted = !muted;
    try {
      localStorage.setItem('siege1714.muted', muted ? '1' : '0');
    } catch {}
    if (muted) audio.pause();
  });

  return {
    // playing: the assault is on and not paused. fast: how much quicker the hero moves (1 = normal).
    update(dt, { playing, fast, assault }) {
      if (!playing || muted) {
        if (!audio.paused) audio.pause();
        return;
      }
      if (audio.paused) audio.play().catch(() => {}); // the browser allows it once the player has clicked
      const target = Math.min(c.fastest, 1 + (fast - 1) * c.withSpeed + Math.min(1, assault / c.buildOver) * c.withAssault);
      rate += (target - rate) * Math.min(1, dt * 2);
      audio.playbackRate = rate;
    },
    restart() {
      audio.currentTime = 0;
      rate = 1;
    },
  };
}
