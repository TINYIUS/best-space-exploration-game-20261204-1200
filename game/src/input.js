// Keyboard and mouse input. The ship flies with thrust keys (WASD or arrows),
// or by clicking the map to set a nav target the ship steers toward on its
// own. E, Space or the on-screen SCAN button starts a scan; P or Escape
// pauses; Space or Enter confirms on the title and end screens.
import { FIELD, SCAN_BUTTON } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;

/** The mouse position in logical screen pixels, for the nav reticle. */
export const mouse = { x: FIELD.width / 2, y: FIELD.height / 2, inside: false };

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  /** World position the ship is steering toward, or null when flying by hand. */
  let navTarget = null;
  /** Whether a click this frame hit the SCAN button. */
  let scanClicked = false;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    }
    if (event.code === 'KeyE') actions |= ACTION_SCAN;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code.startsWith('Arrow')) event.preventDefault();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const point = toLogical(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.inside = true;
  }

  function onMouseLeave() {
    mouse.inside = false;
  }

  function onClick(event) {
    const point = toLogical(event);
    if (
      point.x >= SCAN_BUTTON.x && point.x <= SCAN_BUTTON.x + SCAN_BUTTON.width &&
      point.y >= SCAN_BUTTON.y && point.y <= SCAN_BUTTON.y + SCAN_BUTTON.height
    ) {
      scanClicked = true;
      return;
    }
    navTarget = { x: point.x, y: point.y, screen: true };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseleave', onMouseLeave);
  canvas.addEventListener('click', onClick);

  return {
    /** One-shot actions pressed since the last call, as a bitmask. */
    takeActions() {
      const taken = actions | (scanClicked ? ACTION_SCAN : 0);
      actions = 0;
      scanClicked = false;
      return taken;
    },

    /** The thrust direction from the keys, as {x, y} of length 0 or 1. */
    thrustDirection() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      if (x === 0 && y === 0) return { x: 0, y: 0, active: false };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length, active: true };
    },

    /** True while the pilot is holding any thrust key. */
    get steeringByHand() {
      return keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD') ||
        keys.has('ArrowUp') || keys.has('ArrowDown') || keys.has('ArrowLeft') || keys.has('ArrowRight');
    },

    /** True while the pilot holds Shift: a harder, thirstier burn. */
    boosting() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },

    /** The current nav target in screen pixels, or null. */
    get navTarget() {
      return navTarget;
    },

    /** Clear the nav target (the ship arrived, or the pilot took the stick). */
    clearNavTarget() {
      navTarget = null;
    },

    /** Set a nav target in world pixels (used by the screenshot autopilot). */
    setNavTargetWorld(x, y) {
      navTarget = { x, y, screen: false };
    },
  };
}
