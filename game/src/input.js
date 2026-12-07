// Keyboard and mouse input for Golden Boot Derby. Movement keys, the pass and
// shoot keys, and a mouse click that passes toward the clicked spot (or shoots
// at goal when the click lands near the opponent's goal). Callers poll the
// plain `held` and `pressed` maps each frame; `pressed` is cleared by tick().
export const ACTION_PASS = 'pass';
export const ACTION_SHOOT = 'shoot';
export const ACTION_SWITCH = 'switch';
export const ACTION_PAUSE = 'pause';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';

const KEY_ACTIONS = {
  KeyX: ACTION_PASS,
  KeyJ: ACTION_PASS,
  Space: ACTION_SHOOT,
  KeyK: ACTION_SHOOT,
  Tab: ACTION_SWITCH,
  KeyQ: ACTION_SWITCH,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
  KeyM: ACTION_MUTE,
  KeyR: ACTION_RESTART,
};

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let moveX = 0;
  let moveY = 0;
  let sprint = false;
  let click = null;

  function readMove() {
    moveX = 0;
    moveY = 0;
    for (const code of held) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        moveX += dir[0];
        moveY += dir[1];
      }
    }
    sprint = held.has('ShiftLeft') || held.has('ShiftRight');
  }

  function onKeyDown(event) {
    if (event.code === 'Tab' || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action) pressed.add(action);
    readMove();
  }

  function onKeyUp(event) {
    held.delete(event.code);
    readMove();
  }

  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top, used: false };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    get moveX() { return moveX; },
    get moveY() { return moveY; },
    get sprint() { return sprint; },
    get click() { return click; },
    isHeld(action) { return pressed.has(action); },
    consumeClick() {
      const point = click;
      click = null;
      return point;
    },
    tick() { pressed.clear(); },
  };
}
