import { commandFor, type KeyBindings } from './bindings';
import type { Direction, InputState } from './input';

const DIRECTIONS = new Set<string>(['up', 'down', 'left', 'right']);

export interface KeyboardActions {
  /** Current key bindings. */
  keys(): KeyBindings;
  /** Something else (the level editor, or a key being rebound) is handling the keyboard. */
  captured(): boolean;
  /** A menu is showing; it gets first refusal on keys. Returns true if it used the key. */
  menuKey(e: KeyboardEvent): boolean;
  menuOpen(): boolean;
  /** Esc or the pause key during play. */
  pause(): void;
  toggleMap(): void;
  toggleFullscreen(): void;
  restart(): void;
  /** Called on any key press, so the game can show keyboard hints. */
  used?(): void;
}

export function bindKeyboard(input: InputState, actions: KeyboardActions): void {
  addEventListener('keydown', (e) => {
    // Leave browser shortcuts (Cmd+R, Ctrl+Tab...) and typing in form fields alone.
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (
      t instanceof HTMLInputElement ||
      t instanceof HTMLTextAreaElement ||
      t instanceof HTMLSelectElement
    ) {
      if (!(t instanceof HTMLInputElement && t.type === 'range')) return;
    }
    if (actions.captured()) return;
    actions.used?.();
    const cmd = commandFor(actions.keys(), e.code);

    if (actions.menuOpen()) {
      if (actions.menuKey(e)) e.preventDefault();
      else if (cmd === 'fullscreen' && !e.repeat) actions.toggleFullscreen();
      return;
    }

    if (cmd && DIRECTIONS.has(cmd)) {
      e.preventDefault();
      input.press(cmd as Direction); // ignores OS key-repeat, so held keys move at the game's pace
      return;
    }
    if (e.key === 'Escape') {
      if (!e.repeat) actions.pause();
      return;
    }
    if (!cmd) return;
    e.preventDefault();
    if (e.repeat) return;
    if (cmd === 'action') input.pressAction();
    else if (cmd === 'pause') actions.pause();
    else if (cmd === 'map') actions.toggleMap();
    else if (cmd === 'fullscreen') actions.toggleFullscreen();
    else if (cmd === 'restart') actions.restart();
  });

  addEventListener('keyup', (e) => {
    const cmd = commandFor(actions.keys(), e.code);
    if (cmd && DIRECTIONS.has(cmd)) input.release(cmd as Direction);
  });

  // A key released while the window is unfocused never sends keyup.
  addEventListener('blur', () => input.releaseAll());
}
