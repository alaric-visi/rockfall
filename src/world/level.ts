import { COLS, ROWS, SIM_MS } from '../core/constants';
import { CHAR_TO_TILE, DIRS, T, type Tile } from '../core/tiles';
import type { LevelDef, World } from './types';

/** Build a fresh, playable world from a level definition. */
export function createWorld(def: LevelDef): World {
  const w: World = {
    grid: [],
    falling: [],
    primed: [],
    fallDist: [],
    crackT: new Map(),
    player: { x: 1, y: 1 },
    monsters: [],
    spirits: [],
    exit: { x: 0, y: 0, open: false },
    need: def.need,
    collected: 0,
    ticksLeft: Math.round((def.time * 1000) / SIM_MS),
    tickCount: 0,
    motionLog: [],
    theme: def.theme,
    burrowers: [],
    sentries: [],
    teleports: [],
    keys: 0,
    dynamite: 0,
    fuses: new Map(),
    slide: -1,
  };
  for (let y = 0; y < ROWS; y++) {
    const row = (def.map[y] ?? '').padEnd(COLS, '#');
    const g: Tile[] = [];
    for (let x = 0; x < COLS; x++) {
      let t: Tile = CHAR_TO_TILE[row[x] ?? '#'] ?? T.WALL;
      if (t === T.PLAYER) {
        w.player = { x, y };
        t = T.EMPTY;
      }
      if (t === T.EXIT) w.exit = { x, y, open: false };
      if (t === T.MONSTER) w.monsters.push({ x, y });
      if (t === T.SPIRIT) w.spirits.push({ x, y, dir: spawnDir(def.map, x, y) });
      if (t === T.BURROWER) w.burrowers.push({ x, y });
      if (t === T.SENTRY) {
        const vertical = row[x] === 'Z';
        w.sentries.push({ x, y, dx: vertical ? 0 : 1, dy: vertical ? 1 : 0 });
      }
      if (t === T.TELEPORT) w.teleports.push({ x, y });
      g.push(t);
    }
    w.grid.push(g);
    w.falling.push(new Array<boolean>(COLS).fill(false));
    w.primed.push(new Array<boolean>(COLS).fill(false));
    w.fallDist.push(new Array<number>(COLS).fill(0));
  }
  return w;
}

/** Pick a starting direction that puts a wall on the spirit's left, so wall-following starts cleanly. */
function spawnDir(map: string[], x: number, y: number): number {
  const at = (xx: number, yy: number): string => (map[yy] ?? '')[xx] ?? '#';
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIRS[d]!;
    const [lx, ly] = DIRS[(d + 3) % 4]!;
    if (at(x + dx, y + dy) === ' ' && at(x + lx, y + ly) === '#') return d;
  }
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIRS[d]!;
    if (at(x + dx, y + dy) === ' ') return d;
  }
  return 1;
}

/** Seconds left on the clock. */
export const secondsLeft = (w: World): number => (w.ticksLeft * SIM_MS) / 1000;
