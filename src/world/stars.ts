import type { LevelDef } from './types';

/**
 * Three stars per level:
 *   1  Cleared   reach the exit
 *   2  Treasure  collect `treasure` diamonds (by default, every diamond and every safe)
 *   4  Speed     finish within `par` seconds (by default, 60% of the time limit)
 */
export const STAR_CLEAR = 1;
export const STAR_TREASURE = 2;
export const STAR_SPEED = 4;

const count = (def: LevelDef, ch: string): number =>
  def.map.reduce((n, row) => n + row.split(ch).length - 1, 0);

/** Diamonds needed for the treasure star. */
export function treasureTarget(def: LevelDef): number {
  if (def.treasure !== undefined) return Math.max(def.need, def.treasure);
  const safes = count(def, 'K') > 0 ? count(def, 'S') : 0;
  return Math.max(def.need, count(def, '*') + safes);
}

/** Seconds allowed for the speed star. */
export const parSeconds = (def: LevelDef): number => def.par ?? Math.round(def.time * 0.6);

/** Stars earned by a clear. */
export function starsFor(def: LevelDef, collected: number, timeMs: number): number {
  let s = STAR_CLEAR;
  if (collected >= treasureTarget(def)) s |= STAR_TREASURE;
  if (timeMs <= parSeconds(def) * 1000) s |= STAR_SPEED;
  return s;
}

export const starCount = (mask: number): number =>
  (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
