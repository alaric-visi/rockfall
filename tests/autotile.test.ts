import { describe, expect, it } from 'vitest';
import { cellVariant, dirtMask, E, floorMask, N, S, W, wallMask } from '../src/render/autotile';
import { world } from './helpers';

describe('autotile masks', () => {
  // ####
  // #. #     dirt at (1,1) has open space to the east;
  // #..#     dirt at (1,2) is surrounded by dirt/wall except nothing
  // ####
  const w = world(['####', '#. #', '#..#', '####']);

  it('dirt edges face open space only', () => {
    expect(dirtMask(w.grid, 1, 1)).toBe(E);
    expect(dirtMask(w.grid, 1, 2)).toBe(0);
    expect(dirtMask(w.grid, 2, 2)).toBe(N);
  });

  it('buried objects can be treated as solid', () => {
    const v = world(['#####', '#.O.#', '#####']);
    expect(dirtMask(v.grid, 1, 1)).toBe(E); // the rock counts as open by default
    expect(dirtMask(v.grid, 1, 1, () => false)).toBe(0); // but not if it was never dug out
  });

  it('walls show faces towards anything that is not wall', () => {
    expect(wallMask(w.grid, 0, 1)).toBe(E);
    expect(wallMask(w.grid, 2, 0)).toBe(S);
    expect(wallMask(w.grid, 0, 0)).toBe(0); // map edge counts as wall
  });

  it('floor shading comes from solid neighbours', () => {
    expect(floorMask(w.grid, 2, 1)).toBe(N | E | S | W);
  });

  it('cell variants are stable and in range', () => {
    expect(cellVariant(5, 9, 4)).toBe(cellVariant(5, 9, 4));
    for (let i = 0; i < 50; i++) expect(cellVariant(i, i * 3, 4)).toBeLessThan(4);
  });
});
