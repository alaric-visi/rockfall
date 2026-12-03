import type { Direction, InputState } from './input';

const DIRECTIONS: readonly string[] = ['left', 'right', 'up', 'down'];

/** On-screen d-pad: buttons carrying data-d="left|right|up|down". */
export function bindTouchPad(root: HTMLElement, input: InputState): void {
  root
    .querySelector<HTMLButtonElement>('button[data-action]')
    ?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.pressAction();
    });
  root.querySelectorAll<HTMLButtonElement>('button[data-d]').forEach((btn) => {
    const d = btn.dataset.d ?? '';
    if (!DIRECTIONS.includes(d)) return;
    const dir = d as Direction;
    const on = (e: Event): void => {
      e.preventDefault();
      input.press(dir);
    };
    const off = (e: Event): void => {
      e.preventDefault();
      input.release(dir);
    };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('pointercancel', off);
  });
}

/** How far a finger must travel (CSS px) before it counts as a swipe. */
const SWIPE_PX = 22;

/** The direction of a drag, or null while it is still too short. */
export function swipeDirection(dx: number, dy: number, threshold = SWIPE_PX): Direction | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

/**
 * Swipe controls on the playfield: drag a finger and the miner walks that way for as long as it
 * stays down; drag the other way to turn. Each turn re-anchors at the finger, so small wiggles
 * steer without lifting.
 */
export function bindSwipe(el: HTMLElement, input: InputState): void {
  let id: number | null = null;
  let ax = 0;
  let ay = 0;
  let held: Direction | null = null;
  const set = (d: Direction | null): void => {
    if (d === held) return;
    if (held) input.release(held);
    if (d) input.press(d);
    held = d;
  };
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || id !== null) return;
    id = e.pointerId;
    ax = e.clientX;
    ay = e.clientY;
    el.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const d = swipeDirection(e.clientX - ax, e.clientY - ay);
    if (d && d !== held) {
      set(d);
      ax = e.clientX;
      ay = e.clientY;
    } else if (d === held && d) {
      // Keep the anchor trailing the finger along the line of travel, so reversing is quick.
      const horizontal = d === 'left' || d === 'right';
      const along = horizontal ? e.clientX - ax : e.clientY - ay;
      if (Math.abs(along) > SWIPE_PX * 2) {
        if (horizontal) ax = e.clientX - Math.sign(along) * SWIPE_PX;
        else ay = e.clientY - Math.sign(along) * SWIPE_PX;
      }
    }
  });
  const end = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    id = null;
    set(null);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
