/**
 * Keyboard bindings. Keys are stored as KeyboardEvent.code values ("KeyW", "ArrowUp"), which name
 * a physical key, so WASD stays in the same place on AZERTY and other layouts.
 */

export type Command =
  'up' | 'down' | 'left' | 'right' | 'action' | 'map' | 'pause' | 'restart' | 'fullscreen';

export const COMMANDS: readonly { id: Command; label: string }[] = [
  { id: 'up', label: 'Up' },
  { id: 'down', label: 'Down' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'action', label: 'Light dynamite' },
  { id: 'map', label: 'Survey map' },
  { id: 'pause', label: 'Pause' },
  { id: 'restart', label: 'Restart level' },
  { id: 'fullscreen', label: 'Fullscreen' },
];

/** Up to this many keys per command. */
export const SLOTS = 2;

export type KeyBindings = Record<Command, string[]>;

export const DEFAULT_KEYS: Readonly<KeyBindings> = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  action: ['Space', 'KeyX'],
  map: ['KeyM'],
  pause: ['KeyP'],
  restart: ['KeyR'],
  fullscreen: ['KeyF'],
};

/** Keys with fixed jobs (Esc pauses and goes back, Enter selects, Tab moves focus). */
export const RESERVED = new Set([
  'Escape',
  'Enter',
  'NumpadEnter',
  'Tab',
  'Backspace',
  'MetaLeft',
  'MetaRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'ContextMenu',
]);

export const isBindable = (code: string): boolean => code !== '' && !RESERVED.has(code);

export function defaultKeys(): KeyBindings {
  const out = {} as KeyBindings;
  for (const { id } of COMMANDS) out[id] = [...DEFAULT_KEYS[id]];
  return out;
}

/** Which command a key does, if any. */
export function commandFor(keys: KeyBindings, code: string): Command | undefined {
  return COMMANDS.find(({ id }) => keys[id].includes(code))?.id;
}

/**
 * Put `code` in `slot` of `cmd`. A key can only do one thing, so it is taken off any other
 * command first; a command left with no keys gets its default back where that's free.
 */
export function rebind(keys: KeyBindings, cmd: Command, slot: number, code: string): KeyBindings {
  if (!isBindable(code)) return keys;
  const out = {} as KeyBindings;
  for (const { id } of COMMANDS) out[id] = keys[id].filter((c) => c !== code);
  const list = out[cmd];
  if (slot < list.length) list[slot] = code;
  else list.push(code);
  out[cmd] = list.slice(0, SLOTS);
  for (const { id } of COMMANDS) {
    if (out[id].length) continue;
    const free = DEFAULT_KEYS[id].filter((c) => !commandFor(out, c));
    out[id] = free.slice(0, 1);
  }
  return out;
}

/** Remove the key in `slot` of `cmd`, as long as the command keeps at least one key. */
export function unbind(keys: KeyBindings, cmd: Command, slot: number): KeyBindings {
  if (keys[cmd].length <= 1) return keys;
  return { ...keys, [cmd]: keys[cmd].filter((_, i) => i !== slot) };
}

/** Whatever was saved, made valid: known commands, bindable keys, no key used twice. */
export function sanitiseKeys(raw: unknown): KeyBindings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out = {} as KeyBindings;
  const used = new Set<string>();
  // Saved choices first, then defaults for whatever wasn't customised (minus clashing keys).
  for (const { id } of COMMANDS) {
    const v = r[id];
    out[id] = [];
    if (!Array.isArray(v)) continue;
    for (const c of v) {
      if (out[id].length >= SLOTS) break;
      if (typeof c !== 'string' || !isBindable(c) || used.has(c)) continue;
      out[id].push(c);
      used.add(c);
    }
  }
  for (const { id } of COMMANDS) {
    if (out[id].length) continue;
    out[id] = DEFAULT_KEYS[id].filter((c) => !used.has(c));
    out[id].forEach((c) => used.add(c));
  }
  return out;
}

const NAMES: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Space: 'Space',
  ShiftLeft: 'L-Shift',
  ShiftRight: 'R-Shift',
  CapsLock: 'Caps',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  Delete: 'Del',
  Insert: 'Ins',
};

/** A short label for a key code. */
export function keyName(code: string | undefined): string {
  if (!code) return '—';
  if (NAMES[code]) return NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code;
}

/** "↑ / W" */
export const keysLabel = (keys: KeyBindings, cmd: Command): string =>
  keys[cmd].map(keyName).join(' / ');

const MOVE = ['up', 'left', 'down', 'right'] as const;

/** The one-line key reminder under the playfield. */
export function keyHint(keys: KeyBindings): string {
  const standard = MOVE.every((d) => keys[d].join() === DEFAULT_KEYS[d].join());
  const move = standard ? 'Arrows / WASD' : MOVE.map((d) => keyName(keys[d][0])).join(' ');
  const one = (c: Command): string => keyName(keys[c][0]);
  return [
    `${move} move`,
    `${one('action')} dynamite`,
    `${one('map')} map`,
    `${one('pause')} pause`,
    `${one('restart')} restart`,
    `${one('fullscreen')} fullscreen`,
  ].join(' · ');
}
