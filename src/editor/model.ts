import { COLS, ROWS } from '../core/constants';
import { DEFAULT_THEME, THEMES } from '../core/themes';
import { CHAR_TO_TILE } from '../core/tiles';
import type { LevelDef } from '../world/types';

/** Pure level-editing operations (no DOM), so they can be unit-tested. */

export type Cell = readonly [number, number];

/** Characters that may appear at most once in a level. */
const UNIQUE = new Set(['P', 'X']);

export function blankLevel(): LevelDef {
  const map: string[] = [];
  for (let y = 0; y < ROWS; y++) {
    if (y === 0 || y === ROWS - 1) map.push('#'.repeat(COLS));
    else map.push('#' + '.'.repeat(COLS - 2) + '#');
  }
  let def: LevelDef = {
    name: 'Untitled cave',
    time: 240,
    need: 1,
    theme: DEFAULT_THEME,
    intro: 'Collect the diamonds, then find the exit.',
    map,
  };
  def = { ...def, map: paint(def.map, [[2, 2]], 'P') };
  def = { ...def, map: paint(def.map, [[COLS - 3, ROWS - 3]], 'X') };
  def = { ...def, map: paint(def.map, [[6, 2]], '*') };
  return def;
}

const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < COLS && y < ROWS;

/** Paint cells with a character. P and X are unique: painting one removes the old one. */
export function paint(map: readonly string[], cells: readonly Cell[], ch: string): string[] {
  const rows = map.map((r) => [...r]);
  if (UNIQUE.has(ch)) {
    for (const row of rows) for (let x = 0; x < row.length; x++) if (row[x] === ch) row[x] = ' ';
    cells = cells.slice(-1); // only the last one counts
  }
  for (const [x, y] of cells) if (inside(x, y)) rows[y]![x] = ch;
  return rows.map((r) => r.join(''));
}

/** Every cell in the rectangle between two corners (inclusive). */
export function rectCells(x0: number, y0: number, x1: number, y1: number): Cell[] {
  const out: Cell[] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) out.push([x, y]);
  }
  return out;
}

/** Just the border of the rectangle between two corners (for building rooms). */
export function rectOutline(x0: number, y0: number, x1: number, y1: number): Cell[] {
  const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)];
  const [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)];
  return rectCells(ax, ay, bx, by).filter(([x, y]) => x === ax || x === bx || y === ay || y === by);
}

/** Cells on a straight line between two points (for smooth brush strokes). */
export function lineCells(x0: number, y0: number, x1: number, y1: number): Cell[] {
  const out: Cell[] = [];
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0;
    out.push([Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t)]);
  }
  return out;
}

/** The connected region of the same character containing (x, y). */
export function floodCells(map: readonly string[], x: number, y: number): Cell[] {
  if (!inside(x, y)) return [];
  const target = map[y]![x];
  const seen = new Set<number>([y * COLS + x]);
  const q: Cell[] = [[x, y]];
  for (let i = 0; i < q.length; i++) {
    const [cx, cy] = q[i]!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inside(nx, ny) || seen.has(ny * COLS + nx) || map[ny]![nx] !== target) continue;
      seen.add(ny * COLS + nx);
      q.push([nx, ny]);
    }
  }
  return q;
}

/** Make anything that looks like a level into a valid-shaped LevelDef (for imports and drafts). */
export function normaliseLevel(raw: unknown): LevelDef {
  if (!raw || typeof raw !== 'object') throw new Error('Not a level file');
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.map)) throw new Error('The level has no map');
  const map: string[] = [];
  for (let y = 0; y < ROWS; y++) {
    const row = typeof r.map[y] === 'string' ? (r.map[y] as string) : '';
    map.push(
      [...row.padEnd(COLS, '#').slice(0, COLS)].map((c) => (c in CHAR_TO_TILE ? c : '#')).join(''),
    );
  }
  const num = (v: unknown, d: number, min: number, max: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;
  const str = (v: unknown, d: string, max: number): string =>
    typeof v === 'string' ? v.slice(0, max) : d;
  const theme = typeof r.theme === 'string' && r.theme in THEMES ? r.theme : DEFAULT_THEME;
  return {
    name: str(r.name, 'Untitled cave', 40) || 'Untitled cave',
    time: num(r.time, 240, 10, 999),
    need: num(r.need, 1, 1, 999),
    theme,
    intro: str(r.intro, '', 120),
    map,
  };
}

/** The level-file format: one map row per line, like the files in levels/. */
export function levelJson(def: LevelDef): string {
  const head = JSON.stringify(
    { name: def.name, time: def.time, need: def.need, theme: def.theme, intro: def.intro },
    null,
    2,
  ).replace(/\n}$/, '');
  const rows = def.map.map((r) => `    ${JSON.stringify(r)}`).join(',\n');
  return `${head},\n  "map": [\n${rows}\n  ]\n}\n`;
}

/** File name for a level: "Thin Ice" → "thin-ice.json". */
export const levelFileName = (name: string): string =>
  `${
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'level'
  }.json`;

/** Undo / redo of whole maps (they're small: 32 short strings). */
export class History {
  private undoStack: string[][] = [];
  private redoStack: string[][] = [];

  constructor(private readonly limit = 200) {}

  /** Record the state before a change. */
  push(map: readonly string[]): void {
    this.undoStack.push([...map]);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  undo(current: readonly string[]): string[] | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push([...current]);
    return prev;
  }

  redo(current: readonly string[]): string[] | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push([...current]);
    return next;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
}
