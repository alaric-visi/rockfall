import { describe, expect, it } from 'vitest';
import { T } from '../src/core/tiles';
import { HATCH_TICKS, physicsTick } from '../src/world/physics';
import { hooks, tileAt, world } from './helpers';

describe('gravity', () => {
  it('wobbles for one tick before falling', () => {
    const w = world(['#####', '#.O.#', '#. .#', '#. .#', '#P..#']);
    const h = hooks();
    physicsTick(w, h);
    expect(tileAt(w, 2, 1)).toBe(T.ROCK);
    expect(w.primed[1]![2]).toBe(true);
    physicsTick(w, h);
    expect(tileAt(w, 2, 2)).toBe(T.ROCK);
    expect(w.falling[2]![2]).toBe(true);
  });

  it('a falling rock crushes the player', () => {
    const w = world(['#####', '#.O.#', '#. .#', '#. .#', '#...#']);
    w.player = { x: 2, y: 3 };
    const h = hooks();
    physicsTick(w, h); // wobble
    physicsTick(w, h); // falls to y=2
    physicsTick(w, h); // lands on the player
    expect(h.calls.deaths).toEqual(['Crushed by a rock']);
  });

  it('a resting rock does not fall onto a player standing beneath it', () => {
    const w = world(['#####', '#.O.#', '#...#']);
    w.player = { x: 2, y: 2 };
    w.grid[2]![2] = T.EMPTY; // player dug out the dirt below
    const h = hooks();
    for (let i = 0; i < 5; i++) physicsTick(w, h);
    expect(h.calls.deaths).toEqual([]);
    expect(tileAt(w, 2, 1)).toBe(T.ROCK);
  });

  it('a falling rock shatters a diamond', () => {
    const w = world(['#####', '#.O.#', '#. .#', '#.*.#', '#...#', '#P..#']);
    const h = hooks();
    for (let i = 0; i < 3; i++) physicsTick(w, h);
    expect(tileAt(w, 2, 3)).toBe(T.ROCK);
    expect(h.calls.sfx).toContain('shatter');
  });

  it('a resting rock rolls off a diamond into an open side', () => {
    const w = world(['#####', '#.O #', '#.* #', '#...#', '#P..#']);
    const h = hooks();
    physicsTick(w, h); // primed
    physicsTick(w, h); // rolls right
    expect(tileAt(w, 3, 1)).toBe(T.ROCK);
    expect(tileAt(w, 2, 2)).toBe(T.DIAMOND);
  });

  it('a falling rock squashes a demon', () => {
    const w = world(['#####', '#.O.#', '#. .#', '#.M.#', '#...#', '#P..#']);
    const h = hooks();
    for (let i = 0; i < 3; i++) physicsTick(w, h);
    expect(w.monsters).toHaveLength(0);
    expect(h.calls.score).toBe(20);
  });
});

describe('eggs', () => {
  it('crack on landing and hatch a demon a few ticks later', () => {
    const w = world(['#####', '#.E.#', '#. .#', '#...#', '#P..#']);
    const h = hooks();
    physicsTick(w, h); // wobble
    physicsTick(w, h); // falls
    physicsTick(w, h); // lands
    expect(tileAt(w, 2, 2)).toBe(T.CRACK);
    for (let i = 0; i < HATCH_TICKS - 2; i++) physicsTick(w, h);
    expect(tileAt(w, 2, 2)).toBe(T.CRACK); // not yet
    physicsTick(w, h);
    expect(h.calls.sfx).toContain('hatch');
    expect(w.monsters).toHaveLength(1); // the demon may already be on the move
  });
});

describe('spirits', () => {
  it('follow the wall into a cage and leave a diamond', () => {
    const w = world(['#######', '#C  G #', '#######', '#P....#']);
    const h = hooks();
    for (let i = 0; i < 10; i++) physicsTick(w, h);
    expect(w.spirits).toHaveLength(0);
    expect(tileAt(w, 1, 1)).toBe(T.DIAMOND);
    expect(h.calls.score).toBe(25);
  });
});
