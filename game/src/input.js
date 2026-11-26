// Keyboard, mouse and touch input, all feeding one control object:
// { pitch: -1..1, roll: -1..1, throttle: -1..1 } plus discrete actions.
// Arrow keys / WASD fly, Shift/Ctrl work the throttle, dragging the screen
// steers with pointer or finger, and the buttons on the menus are clicks.

export function createInput(canvas, actions) {
  const keys = new Set();
  const pointer = { active: false, x: 0, y: 0, startX: 0, startY: 0 };
  const input = {
    keys,
    pointer,
    /** Tap positions (canvas pixels) waiting to be consumed as clicks. */
    clicks: [],
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    if (event.key === 'Enter' || event.key === ' ') actions.confirm();
    if (event.key.toLowerCase() === 'p' || event.key === 'Escape') actions.pause();
    if (event.key.toLowerCase() === 'm') actions.mute();
    if (event.key.toLowerCase() === 'r') actions.restart();
    if (event.key.toLowerCase() === 'h') actions.help();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => keys.clear());

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const point = canvasPoint(event);
    pointer.active = true;
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.startX = point.x;
    pointer.startY = point.y;
    input.clicks.push({ x: point.x, y: point.y });
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer.active) return;
    const point = canvasPoint(event);
    pointer.x = point.x;
    pointer.y = point.y;
  });
  function endPointer() {
    pointer.active = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  return input;
}

/** Read the current flight control from keys and the active drag. */
export function readControl(input) {
  const control = { pitch: 0, roll: 0, throttle: 0 };
  const keys = input.keys;
  if (keys.has('arrowleft') || keys.has('a')) control.roll -= 1;
  if (keys.has('arrowright') || keys.has('d')) control.roll += 1;
  if (keys.has('arrowup') || keys.has('w')) control.pitch += 1;
  if (keys.has('arrowdown') || keys.has('s')) control.pitch -= 1;
  if (keys.has('shift')) control.throttle += 1;
  if (keys.has('control') || keys.has('alt')) control.throttle -= 1;
  if (input.pointer.active) {
    const dx = (input.pointer.x - input.pointer.startX) / 240;
    const dy = (input.pointer.y - input.pointer.startY) / 180;
    control.roll += Math.max(-1, Math.min(1, dx));
    control.pitch -= Math.max(-1, Math.min(1, dy));
  }
  control.roll = Math.max(-1, Math.min(1, control.roll));
  control.pitch = Math.max(-1, Math.min(1, control.pitch));
  return control;
}

/** Take and clear the click queue; returns the list of tap points. */
export function takeClicks(input) {
  const clicks = input.clicks.slice();
  input.clicks.length = 0;
  return clicks;
}
