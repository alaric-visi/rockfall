import { describe, expect, it } from 'vitest';
import { T } from '../src/core/tiles';
import { tryMove } from '../src/world/player';
import { hooks, tileAt, world } from './helpers';

describe('player', () => {
  it('digs dirt', () => {
    const w = world(['#####', '#P..#']);
    expect(tryMove(w, hooks(), 1, 0)).toBe('dig');
    expect(w.player).toEqual({ x: 2, y: 1 });
    expect(tileAt(w, 2, 1)).toBe(T.EMPTY);
  });

  it('is blocked by walls', () => {
    const w = world(['#####', '#P..#']);
    expect(tryMove(w, hooks(), 0, -1)).toBeNull();
  });

  it('pushes a rock sideways into empty space, but not vertically', () => {
    const w = world(['######', '#PO .#', '#.O..#']);
    const h = hooks();
    expect(tryMove(w, h, 1, 0)).toBe('push');
    expect(tileAt(w, 3, 1)).toBe(T.ROCK);
    expect(w.motionLog).toEqual([{ fx: 2, fy: 1, tx: 3, ty: 1, kind: 'push' }]);
    expect(w.player).toEqual({ x: 2, y: 1 });
    expect(tryMove(w, h, 0, 1)).toBeNull();
  });

  it('cannot push a rock into dirt', () => {
    const w = world(['#####', '#PO.#']);
    expect(tryMove(w, hooks(), 1, 0)).toBeNull();
  });

  it('opens the portal once the quota is met, then exits through it', () => {
    const w = world(['#####', '#P*X#'], 1);
    const h = hooks();
    tryMove(w, h, 1, 0);
    expect(w.collected).toBe(1);
    expect(w.exit.open).toBe(true);
    tryMove(w, h, 1, 0);
    expect(h.calls.exits).toBe(1);
  });

  it('cannot leave through a sealed portal', () => {
    const w = world(['#####', '#P.X#'], 1);
    const h = hooks();
    tryMove(w, h, 1, 0);
    tryMove(w, h, 1, 0);
    expect(h.calls.exits).toBe(0);
    expect(h.calls.flash.at(-1)).toMatch(/SEALED/);
  });

  it('the key turns every safe into a diamond', () => {
    const w = world(['#######', '#PK.SS#']);
    tryMove(w, hooks(), 1, 0);
    expect(tileAt(w, 4, 1)).toBe(T.DIAMOND);
    expect(tileAt(w, 5, 1)).toBe(T.DIAMOND);
  });
});
