// Keyboard and mouse. The mouse is "captured" after a click so it can turn
// the camera without the cursor leaving the window; Esc releases it.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    lookX: 0, // mouse movement since last frame
    lookY: 0,
    captured: false,
    attackPressed: false, // left click (or J) since last frame
    heavyPressed: false, // right click (or K) since last frame
    dodgePressed: false, // space since last frame
    // Movement as a pair of numbers: x = right/left, y = forward/back.
    moveAxis() {
      const x = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      const y = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, active: x !== 0 || y !== 0 };
    },
    endFrame() {
      input.lookX = 0;
      input.lookY = 0;
      input.attackPressed = false;
      input.heavyPressed = false;
      input.dodgePressed = false;
    },
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyJ' && !e.repeat) input.attackPressed = true;
    if (e.code === 'KeyK' && !e.repeat) input.heavyPressed = true;
    if (e.code === 'Space' && !e.repeat) {
      input.dodgePressed = true;
      e.preventDefault();
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('click', () => {
    if (!input.captured) canvas.requestPointerLock();
  });
  document.addEventListener('pointerlockchange', () => {
    input.captured = document.pointerLockElement === canvas;
    const hint = document.getElementById('hint');
    if (hint) hint.style.display = input.captured ? 'none' : 'block';
  });
  document.addEventListener('mousemove', (e) => {
    if (!input.captured) return;
    input.lookX += e.movementX;
    input.lookY += e.movementY;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (input.captured && e.button === 0) input.attackPressed = true;
    if (input.captured && e.button === 2) input.heavyPressed = true;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return input;
}
