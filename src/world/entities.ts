import { COLS, ROWS, SCORE } from '../core/constants';
import { DIRS, T, type Tile } from '../core/tiles';
import { loseGem } from './rules';
import type { World, WorldHooks } from './types';

/** Spirits: strict left-hand wall following, so their routes are perfectly predictable. */
export function moveSpirits(w: World, h: WorldHooks): void {
  for (const s of w.spirits) {
    if (w.grid[s.y]![s.x] !== T.SPIRIT) continue;
    const order = [(s.dir + 3) % 4, s.dir, (s.dir + 1) % 4, (s.dir + 2) % 4];
    for (const d of order) {
      const nx = s.x + DIRS[d]![0];
      const ny = s.y + DIRS[d]![1];
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (nx === w.player.x && ny === w.player.y) {
        h.die('A spirit touched you');
        s.dir = d;
        break;
      }
      const t = w.grid[ny]![nx];
      if (t === T.CAGE) {
        w.grid[ny]![nx] = T.DIAMOND;
        w.grid[s.y]![s.x] = T.EMPTY;
        s.x = -9; // mark caged; filtered out below
        s.y = -9;
        h.effect(nx, ny, 'cage');
        h.addScore(SCORE.cage);
        h.sfx('cage', nx, ny);
        h.flash('SPIRIT CAGED — IT LEFT A DIAMOND!');
        break;
      }
      if (t === T.EMPTY) {
        w.grid[s.y]![s.x] = T.EMPTY;
        w.grid[ny]![nx] = T.SPIRIT;
        w.motionLog.push({ fx: s.x, fy: s.y, tx: nx, ty: ny, kind: 'spirit' });
        s.x = nx;
        s.y = ny;
        s.dir = d;
        break;
      }
    }
  }
  w.spirits = w.spirits.filter((s) => s.x >= 0);
}

/** Demons: chase the player through open tunnels, eating any diamond in the way. */
export function moveMonsters(w: World, h: WorldHooks): void {
  for (const m of w.monsters) {
    if (w.grid[m.y]![m.x] !== T.MONSTER) continue;
    let next = bfsStep(w, m.x, m.y);
    if (!next) {
      const opts = DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy] as const).filter(
        ([x, y]) => x >= 0 && y >= 0 && x < COLS && y < ROWS && w.grid[y]![x] === T.EMPTY,
      );
      if (!opts.length) continue;
      next = opts[Math.floor(h.random() * opts.length)]!;
    }
    const [nx, ny] = next;
    if (nx === w.player.x && ny === w.player.y) {
      h.die('The demon got you');
      continue;
    }
    const t = w.grid[ny]![nx];
    if (t === T.DIAMOND || t === T.EMPTY) {
      w.grid[m.y]![m.x] = T.EMPTY;
      w.grid[ny]![nx] = T.MONSTER;
      w.motionLog.push({ fx: m.x, fy: m.y, tx: nx, ty: ny, kind: 'monster' });
      m.x = nx;
      m.y = ny;
      if (t === T.DIAMOND) {
        h.sfx('eat', nx, ny);
        loseGem(w, h, nx, ny, 'THE DEMON ATE A DIAMOND!');
      }
    }
  }
}

const BFS_LIMIT = 420;
const demonPassable = (t: Tile): boolean => t === T.EMPTY || t === T.DIAMOND;

/** First step on the shortest path from (sx, sy) to the player, or null if none nearby. */
export function bfsStep(
  w: World,
  sx: number,
  sy: number,
  passable: (t: Tile) => boolean = demonPassable,
  limit = BFS_LIMIT,
): readonly [number, number] | null {
  const start = sy * COLS + sx;
  const prev = new Map<number, number>([[start, -1]]);
  const queue: number[] = [start];
  let head = 0;
  let found = -1;
  while (head < queue.length && head < limit && found < 0) {
    const cur = queue[head++]!;
    const cx = cur % COLS;
    const cy = (cur - cx) / COLS;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const k = ny * COLS + nx;
      if (prev.has(k)) continue;
      if (nx === w.player.x && ny === w.player.y) {
        prev.set(k, cur);
        found = k;
        break;
      }
      if (!passable(w.grid[ny]![nx]!)) continue;
      prev.set(k, cur);
      queue.push(k);
    }
  }
  if (found < 0) return null;
  let k = found;
  while (prev.get(k) !== start) k = prev.get(k)!;
  return [k % COLS, Math.floor(k / COLS)];
}
