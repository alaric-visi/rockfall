import type { Direction, InputState } from './input';

/**
 * Gamepad support through the Gamepad API, polled once per frame. Uses the "standard" button
 * layout that browsers report for most controllers (Xbox, PlayStation, Switch Pro, 8BitDo...):
 *
 *   D-pad / left stick   move (and choose in menus)
 *   A (bottom)           dynamite / select
 *   B (right)            back in menus
 *   Y (top) or Select    survey map
 *   Start                pause
 *   X (left)             dynamite
 */

export type MenuCommand = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'start';

export interface GamepadActions {
  captured(): boolean;
  menuOpen(): boolean;
  menu(cmd: MenuCommand): void;
  pause(): void;
  toggleMap(): void;
  /** Called on any button press, so the game can show gamepad hints. */
  used?(): void;
}

const BTN = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  select: 8,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

const DEADZONE = 0.5;
/** Menu auto-repeat while a direction is held. */
const REPEAT_DELAY = 380;
const REPEAT_EVERY = 130;

type Pad = Pick<Gamepad, 'buttons' | 'axes' | 'connected'>;

/** The direction a pad is pushing, d-pad first, then the stick's stronger axis. */
export function padDirection(pad: Pad): Direction | null {
  const pressed = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
  if (pressed(BTN.left)) return 'left';
  if (pressed(BTN.right)) return 'right';
  if (pressed(BTN.up)) return 'up';
  if (pressed(BTN.down)) return 'down';
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  if (Math.max(Math.abs(x), Math.abs(y)) < DEADZONE) return null;
  if (Math.abs(x) >= Math.abs(y)) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'up' : 'down';
}

export class GamepadInput {
  private prevButtons: boolean[] = [];
  /** The direction this pad is holding down in the shared InputState. */
  private heldDir: Direction | null = null;
  private menuDir: Direction | null = null;
  private menuRepeatAt = 0;
  connected = false;

  constructor(
    private readonly input: InputState,
    private readonly actions: GamepadActions,
    private readonly source: () => readonly (Pad | null)[] = () =>
      typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [],
  ) {}

  /** Read the first connected pad. Call once per frame. */
  poll(now: number): void {
    const pad = this.source().find((p): p is Pad => !!p && p.connected) ?? null;
    this.connected = !!pad;
    if (!pad || this.actions.captured()) {
      this.setHeld(null);
      this.prevButtons = [];
      this.menuDir = null;
      return;
    }
    const buttons = pad.buttons.map((b) => b.pressed);
    const down = (i: number): boolean => !!buttons[i] && !this.prevButtons[i];
    if (buttons.some((b, i) => b && !this.prevButtons[i])) this.actions.used?.();
    const dir = padDirection(pad);
    if (dir && dir !== this.menuDir) this.actions.used?.();

    if (this.actions.menuOpen()) {
      this.setHeld(null);
      if (dir && (dir !== this.menuDir || now >= this.menuRepeatAt)) {
        this.menuRepeatAt = now + (dir !== this.menuDir ? REPEAT_DELAY : REPEAT_EVERY);
        this.actions.menu(dir);
      }
      this.menuDir = dir;
      if (down(BTN.a)) this.actions.menu('confirm');
      else if (down(BTN.b)) this.actions.menu('back');
      else if (down(BTN.start)) this.actions.menu('start');
    } else {
      this.menuDir = dir;
      this.setHeld(dir);
      if (down(BTN.a) || down(BTN.x)) this.input.pressAction();
      if (down(BTN.y) || down(BTN.select)) this.actions.toggleMap();
      if (down(BTN.start)) this.actions.pause();
    }
    this.prevButtons = buttons;
  }

  private setHeld(dir: Direction | null): void {
    if (dir === this.heldDir) return;
    if (this.heldDir) this.input.release(this.heldDir);
    if (dir) this.input.press(dir);
    this.heldDir = dir;
  }
}
