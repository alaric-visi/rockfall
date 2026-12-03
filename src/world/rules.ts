import { COLS, ROWS, SCORE } from '../core/constants';
import { T } from '../core/tiles';
import type { World, WorldHooks } from './types';

/** How many more diamonds could still, in principle, be obtained. */
export function potentialGems(w: World): number {
  let diamonds = 0;
  let safes = 0;
  let cages = 0;
  let hasKey = false;
  let fungus = 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = w.grid[y]![x];
      if (t === T.DIAMOND) diamonds++;
      else if (t === T.SAFE) safes++;
      else if (t === T.KEY) hasKey = true;
      else if (t === T.CAGE) cages++;
      else if (t === T.FUNGUS) fungus++;
    }
  }
  // Fungus might yet crystallise into diamonds, so count it as potential.
  return diamonds + (hasKey ? safes : 0) + Math.min(w.spirits.length, cages) + fungus;
}

/** Warn the player once the level can no longer be completed. */
export function checkWinnable(w: World, h: WorldHooks): void {
  if (!h.isPlaying()) return;
  if (w.collected + potentialGems(w) < w.need) {
    h.flash('NOT ENOUGH DIAMONDS LEFT — PRESS R', Infinity);
  }
}

export function collectGem(w: World, h: WorldHooks): void {
  w.collected++;
  h.addScore(SCORE.gem);
  h.sfx('gem');
  if (!w.exit.open && w.collected >= w.need) {
    w.exit.open = true;
    h.sfx('open', w.exit.x, w.exit.y);
    h.effect(w.exit.x, w.exit.y, 'portal');
    h.flash('PORTAL OPEN — GET TO THE EXIT!');
  }
}

export function loseGem(w: World, h: WorldHooks, x: number, y: number, why: string): void {
  h.effect(x, y, 'shatter');
  h.sfx('shatter', x, y);
  h.flash(why);
  checkWinnable(w, h);
}

export function removeEntityAt(w: World, x: number, y: number): void {
  w.monsters = w.monsters.filter((m) => !(m.x === x && m.y === y));
  w.spirits = w.spirits.filter((s) => !(s.x === x && s.y === y));
  w.burrowers = w.burrowers.filter((b) => !(b.x === x && b.y === y));
  w.sentries = w.sentries.filter((s) => !(s.x === x && s.y === y));
}
