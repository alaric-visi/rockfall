import { COLS, FUNGUS_MAX, MOVE_TICKS, ROWS, SIM_MS } from '../core/constants';
import { THEMES } from '../core/themes';
import { CHAR_TO_TILE, DIRS } from '../core/tiles';
import type { LevelDef } from './types';

export interface LevelStats {
  diamonds: number;
  safes: number;
  hasKey: boolean;
  spirits: number;
  cages: number;
  /** Most diamonds the player could possibly end up with. */
  obtainable: number;
  need: number;
  /** obtainable - need: how many diamonds the player can afford to lose. */
  slack: number;
  exitReachable: boolean;
  /** Fewest steps from start to exit, ignoring rocks and enemies (-1 if unreachable). */
  exitSteps: number;
  /** Seconds needed just to walk to the exit at full speed. */
  exitSeconds: number;
  time: number;
}

export interface LevelReport {
  errors: string[];
  warnings: string[];
  stats: LevelStats | null;
}

/** Below this much time per step-to-exit, a level is suspiciously tight. */
const MIN_TIME_FACTOR = 2;

/**
 * Static checks on a level file: format, then an optimistic reachability analysis.
 * Rocks, eggs and enemies are treated as passable (they can usually be moved or avoided), so
 * an error here means the level is certainly broken; a clean report doesn't prove it solvable.
 */
export function validateLevel(def: LevelDef): LevelReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!def.name?.trim()) errors.push('missing name');
  if (!(def.time > 0)) errors.push('time must be a positive number of seconds');
  if (!(Number.isInteger(def.need) && def.need > 0))
    errors.push('need must be a positive whole number');
  if (!Array.isArray(def.map)) {
    errors.push('map must be an array of strings');
    return { errors, warnings, stats: null };
  }
  if (def.map.length !== ROWS) errors.push(`map has ${def.map.length} rows, expected ${ROWS}`);
  def.map.forEach((row, y) => {
    if (row.length !== COLS) errors.push(`row ${y} has ${row.length} characters, expected ${COLS}`);
    const bad = [...new Set([...row].filter((c) => !(c in CHAR_TO_TILE)))];
    if (bad.length)
      errors.push(`row ${y} has unknown characters: ${bad.map((c) => `"${c}"`).join(' ')}`);
  });
  if (errors.length) return { errors, warnings, stats: null };

  const at = (x: number, y: number): string => def.map[y]![x]!;
  for (let x = 0; x < COLS; x++) {
    if (at(x, 0) !== '#' || at(x, ROWS - 1) !== '#') errors.push(`border gap in column ${x}`);
  }
  for (let y = 0; y < ROWS; y++) {
    if (at(0, y) !== '#' || at(COLS - 1, y) !== '#') errors.push(`border gap in row ${y}`);
  }

  const find = (ch: string): [number, number][] => {
    const out: [number, number][] = [];
    def.map.forEach((row, y) => [...row].forEach((c, x) => c === ch && out.push([x, y])));
    return out;
  };
  const starts = find('P');
  const exits = find('X');
  if (starts.length !== 1) errors.push(`needs exactly one start (P), found ${starts.length}`);
  if (exits.length !== 1) errors.push(`needs exactly one exit (X), found ${exits.length}`);
  if (errors.length) return { errors, warnings, stats: null };

  const [px, py] = starts[0]!;
  const [ex, ey] = exits[0]!;
  const count = (ch: string): number => find(ch).length;

  // Flood fill from the start, unlocking as we go: the gold key opens safes, a coloured key opens
  // its doors, any dynamite opens brittle walls, and reaching one teleport pad reaches them all.
  // Repeat until nothing new opens. Boulders, gates and ice are treated as passable (optimistic).
  const teleports = find('T');
  const flood = (open: (c: string) => boolean): { seen: Uint8Array; dist: Int32Array } => {
    const seen = new Uint8Array(COLS * ROWS);
    const dist = new Int32Array(COLS * ROWS).fill(-1);
    const q = [py * COLS + px];
    seen[q[0]!] = 1;
    dist[q[0]!] = 0;
    let padsDone = false;
    for (let i = 0; i < q.length; i++) {
      const k = q[i]!;
      const x = k % COLS;
      const y = (k - x) / COLS;
      const next: [number, number][] = DIRS.map(([dx, dy]) => [x + dx, y + dy]);
      if (at(x, y) === 'T' && !padsDone) {
        padsDone = true;
        next.push(...teleports);
      }
      for (const [nx, ny] of next) {
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        const nk = ny * COLS + nx;
        if (seen[nk] || !open(at(nx, ny))) continue;
        seen[nk] = 1;
        dist[nk] = dist[k]! + 1;
        q.push(nk);
      }
    }
    return { seen, dist };
  };
  const inside = (seen: Uint8Array, x: number, y: number): boolean => seen[y * COLS + x] === 1;
  const nextTo = (seen: Uint8Array, x: number, y: number): boolean =>
    DIRS.some(([dx, dy]) => inside(seen, x + dx, y + dy));
  const reached = (seen: Uint8Array, ch: string): boolean =>
    find(ch).some(([x, y]) => inside(seen, x, y));

  const unlocked = new Set<string>();
  const LOCKS: [string, string][] = [
    ['K', 'S'],
    ['r', 'R'],
    ['b', 'B'],
    ['y', 'Y'],
    ['d', 'W'],
  ];
  const ALWAYS_SOLID = new Set(['#', 'C', 'F', 'S', 'R', 'B', 'Y', 'W']);
  let region = flood((c) => !ALWAYS_SOLID.has(c));
  for (let changed = true; changed;) {
    changed = false;
    for (const [key, lock] of LOCKS) {
      if (!unlocked.has(lock) && reached(region.seen, key)) {
        unlocked.add(lock);
        changed = true;
      }
    }
    if (changed) region = flood((c) => !ALWAYS_SOLID.has(c) || unlocked.has(c));
  }
  const keyReachable = unlocked.has('S');
  const reachableCages = find('C').filter(([x, y]) => nextTo(region.seen, x, y)).length;

  const reachDiamonds = find('*').filter(([x, y]) => inside(region.seen, x, y)).length;
  const reachSafes = keyReachable
    ? find('S').filter(([x, y]) => inside(region.seen, x, y)).length
    : 0;
  const spirits = count('G');
  // Fungus may crystallise into diamonds: as many as the space it can grow into, unless that
  // space is big enough for it to turn to stone instead.
  const fungus = fungusPotential(def.map);
  const obtainable = reachDiamonds + reachSafes + Math.min(spirits, reachableCages) + fungus;
  const bonusSeconds = find('+').filter(([x, y]) => inside(region.seen, x, y)).length * 15;

  const exitSteps = region.dist[ey * COLS + ex]!;
  const exitReachable = exitSteps >= 0;
  const exitSeconds = exitReachable ? (exitSteps * MOVE_TICKS * SIM_MS) / 1000 : 0;

  const stats: LevelStats = {
    diamonds: count('*'),
    safes: count('S'),
    hasKey: count('K') > 0,
    spirits,
    cages: count('C'),
    obtainable,
    need: def.need,
    slack: obtainable - def.need,
    exitReachable,
    exitSteps,
    exitSeconds,
    time: def.time,
  };

  if (!exitReachable) errors.push('the exit cannot be reached from the start');
  if (obtainable < def.need) {
    errors.push(`only ${obtainable} diamonds can be obtained, but ${def.need} are needed`);
  }
  if (def.theme !== undefined && !(def.theme in THEMES)) {
    warnings.push(`unknown theme "${def.theme}" (known: ${Object.keys(THEMES).join(', ')})`);
  }
  if (count('K') > 1) warnings.push('more than one key (the first one opens every safe)');
  if (count('S') > 0 && count('K') === 0) warnings.push('safes but no key: safes can never open');
  if (count('S') > 0 && count('K') > 0 && !keyReachable) warnings.push('the key is walled off');
  if (count('C') > 0 && spirits === 0) warnings.push('cages but no spirits');
  for (const [k, door, name] of [
    ['r', 'R', 'red'],
    ['b', 'B', 'blue'],
    ['y', 'Y', 'yellow'],
  ] as const) {
    if (count(door) > 0 && count(k) === 0) warnings.push(`${name} doors but no ${name} key`);
    if (count(door) > 0 && count(k) > 0 && !unlocked.has(door)) {
      warnings.push(`the ${name} key can't be reached`);
    }
  }
  if (count('W') > 0 && count('d') === 0) warnings.push('brittle walls but no dynamite');
  if (teleports.length === 1)
    warnings.push('a single teleport pad does nothing (they work in pairs or more)');
  if (count('F') > 0) {
    warnings.push(
      fungus > 0
        ? `fungus counted as up to ${fungus} diamonds (if it crystallises)`
        : `fungus has room to grow past ${FUNGUS_MAX} cells, so it will turn to stone`,
    );
  }
  if (stats.slack === 0)
    warnings.push('no slack: losing a single diamond makes the level impossible');
  if (exitReachable && def.time + bonusSeconds < exitSeconds * MIN_TIME_FACTOR) {
    warnings.push(
      `tight clock: walking straight to the exit takes ${exitSeconds.toFixed(1)}s of ${def.time}s`,
    );
  }
  return { errors, warnings, stats };
}

/** Cells the fungus could fill (flooding through empty space and dirt), or 0 if it would petrify. */
function fungusPotential(map: string[]): number {
  const seen = new Set<number>();
  const q: number[] = [];
  map.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c === 'F') {
        seen.add(y * COLS + x);
        q.push(y * COLS + x);
      }
    }),
  );
  for (let i = 0; i < q.length; i++) {
    const x = q[i]! % COLS;
    const y = (q[i]! - x) / COLS;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const k = ny * COLS + nx;
      const c = map[ny]?.[nx];
      if (seen.has(k) || (c !== ' ' && c !== '.' && c !== 'P')) continue;
      seen.add(k);
      q.push(k);
    }
  }
  return seen.size >= FUNGUS_MAX ? 0 : seen.size;
}
