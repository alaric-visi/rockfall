import { COLS, ROWS, SCORE } from '../core/constants';
import { T, isEnemy, isHeavy, isRound, type Tile } from '../core/tiles';
import { moveMonsters, moveSpirits } from './entities';
import { growFungus, moveBurrowers, moveSentries, tickFuses } from './mechanics';
import { checkWinnable, loseGem, removeEntityAt } from './rules';
import type { World, WorldHooks } from './types';

/** Ticks between an egg cracking and the demon hatching. */
export const HATCH_TICKS = 5;

/**
 * Advance the world by one physics tick: gravity, rolling, crushing, egg hatching,
 * then spirits (every tick) and demons (every other tick).
 */
export function physicsTick(w: World, h: WorldHooks): void {
  w.tickCount++;
  const moved = new Set<number>();
  const key = (x: number, y: number): number => y * COLS + x;
  const { grid, falling, primed, fallDist, player } = w;

  // Bottom-up so a column of rocks falls together.
  for (let y = ROWS - 2; y >= 0; y--) {
    for (let x = 0; x < COLS; x++) {
      const t = grid[y]![x]!;
      if (!isHeavy(t) || moved.has(key(x, y))) continue;
      const below = grid[y + 1]![x]!;
      const playerBelow = player.x === x && player.y === y + 1;

      const drop = (): void => {
        grid[y + 1]![x] = t;
        grid[y]![x] = T.EMPTY;
        falling[y + 1]![x] = true;
        falling[y]![x] = false;
        primed[y]![x] = false;
        fallDist[y + 1]![x] = fallDist[y]![x]! + 1;
        fallDist[y]![x] = 0;
        moved.add(key(x, y + 1));
        w.motionLog.push({ fx: x, fy: y, tx: x, ty: y + 1, kind: 'fall' });
      };

      if (below === T.EMPTY && !playerBelow) {
        if (falling[y]![x])
          drop(); // already moving: keep going
        else if (primed[y]![x]) {
          primed[y]![x] = false;
          falling[y]![x] = true;
          drop();
        } else primed[y]![x] = true; // wobble one tick before falling
      } else if (falling[y]![x] && playerBelow) {
        grid[y + 1]![x] = t;
        grid[y]![x] = T.EMPTY;
        falling[y + 1]![x] = true;
        fallDist[y + 1]![x] = fallDist[y]![x]! + 1;
        fallDist[y]![x] = 0;
        w.motionLog.push({ fx: x, fy: y, tx: x, ty: y + 1, kind: 'fall' });
        h.shake(8);
        h.die(t === T.EGG ? 'Crushed by an egg' : 'Crushed by a rock');
      } else if (falling[y]![x] && isEnemy(below)) {
        removeEntityAt(w, x, y + 1);
        drop();
        h.shake(6);
        h.effect(x, y + 1, 'squash');
        h.addScore(SCORE.squash);
        h.sfx('thud', x, y + 1);
        h.flash(`${ENEMY_NAMES[below] ?? 'ENEMY'} SQUASHED! +${SCORE.squash}`);
        if (below === T.SPIRIT) checkWinnable(w, h);
      } else if (t === T.BOULDER && falling[y]![x] && below === T.DIRT && !playerBelow) {
        // A falling heavy boulder doesn't stop at dirt: it grinds slowly down through it
        // (one cell every other tick) until it hits something hard.
        if (primed[y]![x]) {
          grid[y + 1]![x] = t;
          grid[y]![x] = T.EMPTY;
          primed[y]![x] = false;
          falling[y]![x] = false;
          falling[y + 1]![x] = true;
          fallDist[y + 1]![x] = fallDist[y]![x]! + 1;
          fallDist[y]![x] = 0;
          moved.add(key(x, y + 1));
          w.motionLog.push({ fx: x, fy: y, tx: x, ty: y + 1, kind: 'fall' });
          h.effect(x, y + 1, 'dig');
          h.sfx('grind', x, y + 1);
        } else primed[y]![x] = true;
      } else if (falling[y]![x] && (t === T.ROCK || t === T.BOULDER) && below === T.DIAMOND) {
        drop(); // a rock smashes straight through a diamond
        h.shake(5);
        loseGem(w, h, x, y + 1, 'A ROCK SHATTERED A DIAMOND!');
      } else if (t !== T.BOULDER && isRound(below) && !playerBelow) {
        const canL =
          x > 0 &&
          grid[y]![x - 1] === T.EMPTY &&
          grid[y + 1]![x - 1] === T.EMPTY &&
          !(player.x === x - 1 && (player.y === y || player.y === y + 1));
        const canR =
          x < COLS - 1 &&
          grid[y]![x + 1] === T.EMPTY &&
          grid[y + 1]![x + 1] === T.EMPTY &&
          !(player.x === x + 1 && (player.y === y || player.y === y + 1));
        if (canL || canR) {
          if (!falling[y]![x] && !primed[y]![x]) {
            primed[y]![x] = true;
          } else {
            primed[y]![x] = false;
            const gx = canL ? x - 1 : x + 1;
            grid[y]![gx] = t;
            grid[y]![x] = T.EMPTY;
            falling[y]![gx] = true;
            falling[y]![x] = false;
            fallDist[y]![gx] = fallDist[y]![x]!; // momentum carries
            fallDist[y]![x] = 0;
            moved.add(key(gx, y));
            w.motionLog.push({ fx: x, fy: y, tx: gx, ty: y, kind: 'roll' });
            h.sfx('roll', gx, y);
          }
        } else settle(w, h, x, y, t);
      } else settle(w, h, x, y, t);
    }
  }

  // Cracked eggs count down, then hatch.
  for (const [k, ticks] of w.crackT) {
    if (ticks > 1) {
      w.crackT.set(k, ticks - 1);
      continue;
    }
    w.crackT.delete(k);
    const x = k % COLS;
    const y = (k - x) / COLS;
    if (grid[y]![x] === T.CRACK) {
      grid[y]![x] = T.MONSTER;
      w.monsters.push({ x, y });
      h.effect(x, y, 'hatch');
      h.sfx('hatch', x, y);
      h.flash('A DEMON HAS HATCHED!');
    }
  }

  tickFuses(w, h);
  growFungus(w, h);
  moveSpirits(w, h);
  moveSentries(w, h);
  if (w.tickCount % 2 === 0) moveMonsters(w, h);
  moveBurrowers(w, h);
}

const ENEMY_NAMES: Partial<Record<Tile, string>> = {
  [T.MONSTER]: 'DEMON',
  [T.SPIRIT]: 'SPIRIT',
  [T.BURROWER]: 'BURROWER',
  [T.SENTRY]: 'SENTRY',
};

/** A heavy tile has come to rest. Eggs crack; rocks thud (harder after a long fall). */
function settle(w: World, h: WorldHooks, x: number, y: number, t: Tile): void {
  w.primed[y]![x] = false;
  if (w.falling[y]![x]) {
    w.falling[y]![x] = false;
    const dist = w.fallDist[y]![x]!;
    if (t === T.EGG) {
      w.grid[y]![x] = T.CRACK;
      w.crackT.set(y * COLS + x, HATCH_TICKS);
      h.sfx('crack', x, y);
    } else {
      h.sfx('thud', x, y);
      h.effect(x, y, 'dust');
      if ((t === T.ROCK && dist >= 2) || (t === T.BOULDER && dist >= 1)) {
        h.shake(3 + dist * 2);
        h.sfx('heavyThud', x, y);
      }
    }
  }
  w.fallDist[y]![x] = 0;
}
