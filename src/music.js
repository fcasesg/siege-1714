// The music: Els Segadors (recording by the Generalitat de Catalunya, Wikimedia Commons,
// free to use with attribution; see CREDITS.md). It starts once the assault begins and
// loops quietly under the fight. M mutes it; the choice is kept in the browser.
import { config } from './config.js';

export function createMusic() {
  const audio = new Audio(`${import.meta.env.BASE_URL}assets/audio/els_segadors.m4a`);
  audio.loop = true;
  audio.volume = config.music.volume;
  let muted = false;
  try {
    muted = localStorage.getItem('siege1714.muted') === '1';
  } catch {}

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat) return;
    muted = !muted;
    try {
      localStorage.setItem('siege1714.muted', muted ? '1' : '0');
    } catch {}
    if (muted) audio.pause();
  });

  return {
    // playing: the assault is on and not paused.
    update(dt, { playing }) {
      if (!playing || muted) {
        if (!audio.paused) audio.pause();
        return;
      }
      if (audio.paused) audio.play().catch(() => {}); // the browser allows it once the player has clicked
    },
    restart() {
      audio.currentTime = 0;
    },
  };
}
