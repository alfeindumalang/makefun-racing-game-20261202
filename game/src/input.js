// Keyboard and pointer input, in one place. The game reads only this
// module's snapshot each frame: which keys are held, where the pointer is,
// and which buttons were clicked since the last frame.
//
// Keyboard: arrows or WASD to drive, Space/Enter to start, P or Esc to
// pause, M to mute, R to restart after the race ends.
// Mouse: click the on-screen buttons; during a race, hold the left button
// for gas and steer by pointing at the road ahead of the car.

export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
};

const held = new Set();
const pressed = new Set();

export const pointer = {
  x: 640,
  y: 360,
  down: false,
  clicked: false,
  clickX: 0,
  clickY: 0,
};

export function isHeld(action) {
  return KEYS[action].some((code) => held.has(code));
}

// True only on the frame the key went down (for start / pause / mute).
export function wasPressed(code) {
  return pressed.has(code);
}

export function endFrame() {
  pressed.clear();
  pointer.clicked = false;
}

// Scale canvas pixels to board pixels: the canvas is stretched to the
// window, the board is always 1280x720.
export function toBoard(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * 1280,
    y: ((clientY - rect.top) / rect.height) * 720,
  };
}

export function bindInput(canvas) {
  window.addEventListener('keydown', (event) => {
    const all = Object.values(KEYS).flat();
    if (
      all.includes(event.code) ||
      ['Space', 'Enter', 'KeyP', 'Escape', 'KeyM', 'KeyR'].includes(event.code)
    ) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
    pointer.down = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toBoard(canvas, event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toBoard(canvas, event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.clicked = true;
    pointer.clickX = p.x;
    pointer.clickY = p.y;
  });
  window.addEventListener('pointerup', () => {
    pointer.down = false;
  });
}
