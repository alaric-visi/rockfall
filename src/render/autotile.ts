import { COLS, ROWS } from '../core/constants';
import { T, type Tile } from '../core/tiles';

/** Neighbour bits: which sides of a cell a condition holds for. */
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

const isSolidGround = (t: Tile): boolean => t === T.DIRT || t === T.WALL;

/** Tile at (x, y), with everything outside the map treated as wall. */
const at = (grid: Tile[][], x: number, y: number): Tile =>
  x < 0 || y < 0 || x >= COLS || y >= ROWS ? T.WALL : grid[y]![x]!;

/**
 * Sides of a dirt cell that face open space (anything that isn't dirt or wall). Pass `opened` to
 * treat objects still buried in the earth as solid, so the dirt only gets edges along tunnels.
 */
export function dirtMask(
  grid: Tile[][],
  x: number,
  y: number,
  opened?: (x: number, y: number) => boolean,
): number {
  const open = (xx: number, yy: number): boolean =>
    !isSolidGround(at(grid, xx, yy)) && (!opened || opened(xx, yy));
  let m = 0;
  if (open(x, y - 1)) m |= N;
  if (open(x + 1, y)) m |= E;
  if (open(x, y + 1)) m |= S;
  if (open(x - 1, y)) m |= W;
  return m;
}

/** Sides of a wall cell that face anything other than wall. */
export function wallMask(grid: Tile[][], x: number, y: number): number {
  let m = 0;
  if (at(grid, x, y - 1) !== T.WALL) m |= N;
  if (at(grid, x + 1, y) !== T.WALL) m |= E;
  if (at(grid, x, y + 1) !== T.WALL) m |= S;
  if (at(grid, x - 1, y) !== T.WALL) m |= W;
  return m;
}

/** Sides of an open cell that are bordered by solid ground (for floor shading). */
export function floorMask(grid: Tile[][], x: number, y: number): number {
  let m = 0;
  if (isSolidGround(at(grid, x, y - 1))) m |= N;
  if (isSolidGround(at(grid, x + 1, y))) m |= E;
  if (isSolidGround(at(grid, x, y + 1))) m |= S;
  if (isSolidGround(at(grid, x - 1, y))) m |= W;
  return m;
}

/** Stable pseudo-random variant for a cell, so textures don't visibly repeat. */
export const cellVariant = (x: number, y: number, count: number): number =>
  (((x * 73856093) ^ (y * 19349663)) >>> 0) % count;
