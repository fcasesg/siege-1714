import GUI from 'lil-gui';

// The tuning panel (top right). Drag a slider and the game changes at once.
// The numbers reset when the page reloads; to keep one, copy it into src/config.js.
export function createPanel(config) {
  const gui = new GUI({ title: 'Tuning' });

  const combo = gui.addFolder('Sickle combo');
  combo.add(config.combo, 'speed', 0.6, 2.5, 0.05).name('speed');
  combo.add(config.combo, 'range', 1, 3.5, 0.05).name('reach (m)');
  combo.add(config.combo, 'arc', 0.3, 2, 0.05).name('width of cut');
  combo.add(config.combo, 'lunge', 0, 6, 0.1).name('step into cut');
  combo.add(config.combo, 'aimAssist', 0, 8, 0.1).name('auto-face distance');
  combo.add(config.combo, 'knockback', 0, 1.5, 0.05).name('shove');

  const heavy = gui.addFolder('Scythe sweep');
  heavy.add(config.heavy, 'speed', 0.6, 2.5, 0.05).name('speed');
  heavy.add(config.heavy, 'range', 1.5, 5, 0.05).name('reach (m)');
  heavy.add(config.heavy, 'damage', 1, 6, 1).name('damage');
  heavy.add(config.heavy, 'knockback', 0, 3, 0.05).name('shove');
  heavy.add(config.heavy, 'level', 0, 1, 0.05).name('held level');

  const dodge = gui.addFolder('Roll');
  dodge.add(config.dodge, 'speed', 0.8, 3, 0.05).name('speed');
  dodge.add(config.dodge, 'distance', 1.5, 8, 0.1).name('distance (m)');
  dodge.add(config.dodge, 'cooldown', 0, 1.5, 0.05).name('pause before next');

  const feel = gui.addFolder('Feel');
  feel.add(config.feel, 'hitStop', 0, 0.25, 0.01).name('freeze on hit (s)');
  feel.add(config.feel, 'finisherHitStop', 0, 0.4, 0.01).name('freeze on 3rd cut');
  feel.add(config.feel, 'shake', 0, 0.3, 0.01).name('camera shake');
  feel.add(config.feel, 'finisherShake', 0, 0.4, 0.01).name('shake on 3rd cut');
  feel.add(config.feel, 'flash', 0, 0.4, 0.01).name('hit flash (s)');
  feel.add(config.feel, 'blood', 0, 40, 1).name('blood droplets');
  feel.add(config.feel, 'finisherKnockback', 0, 3, 0.05).name('shove on 3rd cut');

  const hero = gui.addFolder('Hero and camera');
  hero.add(config.hero, 'runSpeed', 2, 9, 0.1).name('run speed');
  hero.add(config.camera, 'distance', 2, 8, 0.1).name('camera distance');
  hero.add(config.camera, 'height', 0.8, 2.4, 0.05).name('camera height');
  hero.add(config.soldier, 'health', 1, 20, 1).name('soldier health');

  gui.close();
  return gui;
}
