import {
  BURROWER_EVERY,
  COLS,
  FUNGUS_CHANCE,
  FUNGUS_EVERY,
  FUNGUS_MAX,
  ROWS,
  SCORE,
} from '../core/constants';
import { DIRS, isEnemy, T, type Tile } from '../core/tiles';
import { bfsStep } from './entities';
import { loseGem, removeEntityAt } from './rules';
import type { World, WorldHooks } from './types';

/** What a blast clears away (everything else survives: walls, keys, doors, the exit...). */
const BLASTABLE = new Set<Tile>([
  T.DIRT,
  T.ROCK,
  T.EGG,
  T.CRACK,
  T.BRITTLE,
  T.FUNGUS,
  T.DYNAMITE,
  T.TIME,
  T.DIAMOND,
  T.MONSTER,
  T.SPIRIT,
  T.BURROWER,
  T.SENTRY,
]);

/** A 3x3 explosion centred on (cx, cy). Neighbouring charges go off on the next tick. */
export function explode(w: World, h: WorldHooks, cx: number, cy: number): void {
  h.effect(cx, cy, 'explode');
  h.sfx('explode', cx, cy);
  h.shake(12);
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      if (w.player.x === x && w.player.y === y) h.die('Caught in the blast');
      const t = w.grid[y]![x]!;
      const k = y * COLS + x;
      if (t === T.CHARGE) {
        w.fuses.set(k, Math.min(w.fuses.get(k) ?? 1, 1)); // chain reaction
        continue;
      }
      if (!BLASTABLE.has(t)) continue;
      if (isEnemy(t)) {
        removeEntityAt(w, x, y);
        h.addScore(SCORE.blast);
      }
      if (t === T.CRACK) w.crackT.delete(k);
      w.grid[y]![x] = T.EMPTY;
      w.falling[y]![x] = false;
      w.primed[y]![x] = false;
      w.fallDist[y]![x] = 0;
      if (t === T.DIAMOND) loseGem(w, h, x, y, 'THE BLAST DESTROYED A DIAMOND!');
    }
  }
}

/** Count down lit charges; detonate the ones that reach zero. */
export function tickFuses(w: World, h: WorldHooks): void {
  const due: number[] = [];
  for (const [k, ticks] of w.fuses) {
    if (ticks > 1) w.fuses.set(k, ticks - 1);
    else due.push(k);
  }
  for (const k of due) {
    w.fuses.delete(k);
    const x = k % COLS;
    const y = (k - x) / COLS;
    if (w.grid[y]![x] !== T.CHARGE) continue;
    w.grid[y]![x] = T.EMPTY;
    explode(w, h, x, y);
  }
}

/**
 * Fungus spreads into neighbouring empty space and dirt. If it can't spread any further it
 * crystallises into diamonds; if it grows too big it turns to stone.
 */
export function growFungus(w: World, h: WorldHooks): void {
  if (w.tickCount % FUNGUS_EVERY !== 0) return;
  const cells: [number, number][] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) if (w.grid[y]![x] === T.FUNGUS) cells.push([x, y]);
  }
  if (!cells.length) return;

  let canGrow = false;
  const grows: [number, number][] = [];
  for (const [x, y] of cells) {
    const options = DIRS.map(([dx, dy]) => [x + dx, y + dy] as [number, number]).filter(
      ([nx, ny]) => {
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) return false;
        if (nx === w.player.x && ny === w.player.y) return false;
        const t = w.grid[ny]![nx];
        return t === T.EMPTY || t === T.DIRT;
      },
    );
    if (!options.length) continue;
    canGrow = true;
    if (h.random() < FUNGUS_CHANCE) grows.push(options[Math.floor(h.random() * options.length)]!);
  }

  const transform = (to: Tile, message: string): void => {
    for (const [x, y] of cells) {
      w.grid[y]![x] = to;
      w.falling[y]![x] = false;
      w.primed[y]![x] = false;
    }
    for (let i = 0; i < cells.length; i += 5) h.effect(cells[i]![0], cells[i]![1], 'fungus');
    h.sfx('transform', cells[0]![0], cells[0]![1]);
    h.flash(message);
  };

  if (!canGrow) {
    transform(T.DIAMOND, 'THE FUNGUS CRYSTALLISED INTO DIAMONDS!');
    return;
  }
  for (const [x, y] of grows) {
    const t = w.grid[y]![x];
    if ((t === T.EMPTY || t === T.DIRT) && !(x === w.player.x && y === w.player.y)) {
      w.grid[y]![x] = T.FUNGUS;
    }
  }
  if (cells.length + grows.length >= FUNGUS_MAX) {
    const all: [number, number][] = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) if (w.grid[y]![x] === T.FUNGUS) all.push([x, y]);
    }
    cells.splice(0, cells.length, ...all);
    transform(T.ROCK, 'THE FUNGUS TURNED TO STONE!');
  }
}

const burrowable = (t: Tile): boolean => t === T.EMPTY || t === T.DIRT;

/** Burrowers dig their own tunnels towards the player, slowly. */
export function moveBurrowers(w: World, h: WorldHooks): void {
  if (w.tickCount % BURROWER_EVERY !== 0) return;
  for (const b of w.burrowers) {
    if (w.grid[b.y]![b.x] !== T.BURROWER) continue;
    let next = bfsStep(w, b.x, b.y, burrowable, 900);
    if (!next) {
      const opts = DIRS.map(([dx, dy]) => [b.x + dx, b.y + dy] as const).filter(
        ([x, y]) => x >= 0 && y >= 0 && x < COLS && y < ROWS && burrowable(w.grid[y]![x]!),
      );
      if (!opts.length) continue;
      next = opts[Math.floor(h.random() * opts.length)]!;
    }
    const [nx, ny] = next;
    if (nx === w.player.x && ny === w.player.y) {
      h.die('The burrower got you');
      continue;
    }
    const t = w.grid[ny]![nx]!;
    if (!burrowable(t)) continue;
    if (t === T.DIRT) {
      h.effect(nx, ny, 'dig');
      h.sfx('burrow', nx, ny);
    }
    w.grid[b.y]![b.x] = T.EMPTY;
    w.grid[ny]![nx] = T.BURROWER;
    w.motionLog.push({ fx: b.x, fy: b.y, tx: nx, ty: ny, kind: 'burrower' });
    b.x = nx;
    b.y = ny;
  }
}

/** Sentries patrol a straight line, turning back when blocked. */
export function moveSentries(w: World, h: WorldHooks): void {
  for (const s of w.sentries) {
    if (w.grid[s.y]![s.x] !== T.SENTRY) continue;
    const nx = s.x + s.dx;
    const ny = s.y + s.dy;
    if (nx === w.player.x && ny === w.player.y) {
      h.die('A sentry caught you');
      continue;
    }
    if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && w.grid[ny]![nx] === T.EMPTY) {
      w.grid[s.y]![s.x] = T.EMPTY;
      w.grid[ny]![nx] = T.SENTRY;
      w.motionLog.push({ fx: s.x, fy: s.y, tx: nx, ty: ny, kind: 'sentry' });
      s.x = nx;
      s.y = ny;
    } else {
      s.dx = -s.dx;
      s.dy = -s.dy;
    }
  }
}
