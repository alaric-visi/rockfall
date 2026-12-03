import { describe, expect, it } from 'vitest';
import {
  FUNGUS_MAX,
  FUSE_TICKS,
  MOVE_TICKS,
  SIM_MS,
  TIME_CRYSTAL_SECONDS,
} from '../src/core/constants';
import { T } from '../src/core/tiles';
import { NO_INPUT } from '../src/play/input';
import { LevelRun } from '../src/play/run';
import { physicsTick } from '../src/world/physics';
import { plantCharge, tryMove } from '../src/world/player';
import { entry, hooks, tileAt, world } from './helpers';

const RIGHT = 1; // index into DIRS
const ticks = (w: ReturnType<typeof world>, h: ReturnType<typeof hooks>, n: number): void => {
  for (let i = 0; i < n; i++) physicsTick(w, h);
};
const count = (w: ReturnType<typeof world>, t: number): number =>
  w.grid.reduce((n, row) => n + row.filter((c) => c === t).length, 0);

describe('coloured keys and doors', () => {
  it('a door opens only with its key', () => {
    const w = world(['######', '#PrR.#']);
    const h = hooks();
    expect(tryMove(w, h, 1, 0)).toBe('collect');
    expect(w.keys & 1).toBe(1);
    expect(tryMove(w, h, 1, 0)).toBe('step');
    expect(tileAt(w, 3, 1)).toBe(T.EMPTY);
  });

  it('a door stays shut without the key', () => {
    const w = world(['#####', '#PB.#']);
    const h = hooks();
    expect(tryMove(w, h, 1, 0)).toBeNull();
    expect(h.calls.flash.at(-1)).toMatch(/BLUE KEY/);
  });
});

describe('teleports', () => {
  it('send the player to the next pad, cycling', () => {
    const w = world(['##########', '#PT....T.#']);
    const h = hooks();
    expect(tryMove(w, h, 1, 0)).toBe('teleport');
    expect(w.player).toEqual({ x: 7, y: 1 });
    expect(tileAt(w, 2, 1)).toBe(T.TELEPORT); // pads stay put
  });
});

describe('one-way gates', () => {
  it('can be entered only in their direction, and not left backwards', () => {
    const w = world(['######', '#P>..#']);
    const h = hooks();
    expect(tryMove(w, h, 1, 0)).toBe('step');
    expect(tryMove(w, h, -1, 0)).toBeNull();
    expect(tryMove(w, h, 1, 0)).toBe('dig');
    const v = world(['#####', '#P<.#']);
    expect(tryMove(v, hooks(), 1, 0)).toBeNull();
  });
});

describe('ice', () => {
  it('slides the player until something stops them', () => {
    const run = new LevelRun(entry(['########', '#PIII.##']), 1);
    run.step({ dir: 2, fresh: true, map: false });
    for (let i = 0; i < MOVE_TICKS * 6; i++) run.step(NO_INPUT); // no input: still sliding
    expect(run.world.player).toEqual({ x: 5, y: 1 });
    expect(run.world.slide).toBe(-1);
  });
});

describe('time crystals', () => {
  it('add time to the clock', () => {
    const w = world(['#####', '#P+.#']);
    const before = w.ticksLeft;
    tryMove(w, hooks(), 1, 0);
    expect(w.ticksLeft - before).toBe((TIME_CRYSTAL_SECONDS * 1000) / SIM_MS);
  });
});

describe('dynamite', () => {
  it('is picked up and planted in the direction faced', () => {
    const w = world(['#######', '#Pd  .#']);
    const h = hooks();
    tryMove(w, h, 1, 0);
    expect(w.dynamite).toBe(1);
    expect(plantCharge(w, h, RIGHT)).toBe(true);
    expect(tileAt(w, 3, 1)).toBe(T.CHARGE);
    expect(w.dynamite).toBe(0);
    expect(plantCharge(w, h, RIGHT)).toBe(false); // none left
  });

  it('blasts a 3x3 area: dirt, rocks, brittle walls, enemies and diamonds, but not walls', () => {
    const w = world(['#########', '#P......#', '#...O*W.#', '#...UMN.#', '#########']);
    const h = hooks();
    w.player = { x: 1, y: 1 };
    w.grid[2]![4] = T.EMPTY; // make room to plant at (4,2)... then re-add the rock beside it
    w.grid[2]![3] = T.ROCK;
    w.grid[2]![4] = T.CHARGE;
    w.fuses.set(2 * 48 + 4, 1);
    w.dynamite = 0;
    ticks(w, h, 1);
    for (const [x, y] of [
      [3, 1],
      [4, 1],
      [5, 1],
      [3, 2],
      [5, 2],
      [3, 3],
      [4, 3],
      [5, 3],
    ] as const) {
      expect(tileAt(w, x, y)).toBe(T.EMPTY);
    }
    expect(tileAt(w, 4, 4)).toBe(T.WALL);
    expect(tileAt(w, 6, 2)).toBe(T.BRITTLE); // outside the blast
    expect(w.burrowers).toHaveLength(0);
    expect(w.monsters).toHaveLength(0);
    expect(h.calls.sfx).toContain('explode');
    expect(h.calls.sfx).toContain('shatter'); // the diamond went too
  });

  it('kills a player caught in the blast', () => {
    const w = world(['#######', '#Pd  .#']);
    const h = hooks();
    tryMove(w, h, 1, 0);
    plantCharge(w, h, RIGHT);
    ticks(w, h, FUSE_TICKS);
    expect(h.calls.deaths).toEqual(['Caught in the blast']);
  });

  it('sets off neighbouring charges in a chain', () => {
    const w = world(['##########', '#P.......#', '#..  ....#']);
    const h = hooks();
    w.grid[2]![3] = T.CHARGE;
    w.grid[2]![4] = T.CHARGE;
    w.fuses.set(2 * 48 + 3, 1);
    w.fuses.set(2 * 48 + 4, 50);
    ticks(w, h, 1);
    expect(tileAt(w, 4, 2)).toBe(T.CHARGE);
    ticks(w, h, 1);
    expect(tileAt(w, 4, 2)).toBe(T.EMPTY);
    expect(h.calls.sfx.filter((s) => s === 'explode')).toHaveLength(2);
  });

  it('opens brittle walls', () => {
    const w = world(['#######', '#P W..#']);
    const h = hooks();
    w.grid[1]![2] = T.CHARGE;
    w.fuses.set(48 + 2, 1);
    w.player = { x: 5, y: 1 };
    ticks(w, h, 1);
    expect(tileAt(w, 3, 1)).toBe(T.EMPTY);
  });
});

describe('fungus', () => {
  it('crystallises into diamonds when it cannot spread', () => {
    const w = world(['#####', '#P###', '###F#', '#####']);
    ticks(w, hooks(), 3);
    expect(tileAt(w, 3, 2)).toBe(T.DIAMOND);
  });

  it('spreads, and turns to stone when it grows too big', () => {
    const rows = ['#'.repeat(48), '#P' + '.'.repeat(46)];
    for (let i = 0; i < 12; i++) rows.push('#' + ' '.repeat(46) + '#');
    rows[6] = '#' + ' '.repeat(20) + 'F' + ' '.repeat(25) + '#';
    const w = world(rows);
    const h = hooks(); // random() is always 0: grows every time
    ticks(w, h, 3);
    expect(count(w, T.FUNGUS)).toBeGreaterThan(1);
    let guard = 0;
    while (count(w, T.FUNGUS) > 0 && guard++ < 400) ticks(w, h, 1);
    expect(count(w, T.FUNGUS)).toBe(0);
    expect(count(w, T.ROCK)).toBeGreaterThanOrEqual(FUNGUS_MAX);
    expect(h.calls.flash.join()).toMatch(/STONE/);
  });
});

describe('heavy boulders', () => {
  it('cannot be pushed', () => {
    const w = world(['######', '#PQ .#']);
    expect(tryMove(w, hooks(), 1, 0)).toBeNull();
  });

  it('rest on dirt like a rock', () => {
    const w = world(['#####', '#.Q.#', '#...#', '#...#', '#P..#']);
    ticks(w, hooks(), 12);
    expect(tileAt(w, 2, 1)).toBe(T.BOULDER);
  });

  it('once falling, grind down through dirt until something hard stops them', () => {
    const w = world(['#####', '#.Q.#', '#. .#', '#...#', '#...#', '#.*.#', '#.#.#', '#P..#']);
    const h = hooks();
    ticks(w, h, 24);
    expect(tileAt(w, 2, 5)).toBe(T.BOULDER); // smashed the diamond, stopped on the wall
    expect(tileAt(w, 2, 3)).toBe(T.EMPTY);
    expect(h.calls.sfx).toContain('grind');
    expect(h.calls.sfx).toContain('shatter');
  });
});

describe('burrowers', () => {
  it('dig a tunnel towards the player', () => {
    const w = world(['##########', '#P.......#', '#........#', '#.......U#']);
    const h = hooks();
    ticks(w, h, 30);
    const b = w.burrowers[0]!;
    expect(Math.abs(b.x - 1) + Math.abs(b.y - 1)).toBeLessThan(9);
    expect(count(w, T.EMPTY)).toBeGreaterThan(2); // it left a tunnel
  });

  it('are crushed by falling rocks', () => {
    const w = world(['#####', '#.O.#', '#. .#', '#.U.#', '#...#', '#P..#']);
    w.grid[3]![2] = T.BURROWER;
    ticks(w, hooks(), 3);
    expect(w.burrowers).toHaveLength(0);
  });
});

describe('sentries', () => {
  it('patrol back and forth', () => {
    const w = world(['#######', '#N   #.', '#P....#']);
    const h = hooks();
    ticks(w, h, 3);
    expect(w.sentries[0]!.x).toBe(4);
    ticks(w, h, 2); // hits the wall, turns back
    expect(w.sentries[0]!.x).toBe(3);
  });

  it('kill the player in their path', () => {
    const w = world(['#######', '#N  P #']);
    w.player = { x: 4, y: 1 };
    const h = hooks();
    ticks(w, h, 4);
    expect(h.calls.deaths).toEqual(['A sentry caught you']);
  });
});

describe('determinism with the new mechanics', () => {
  it('fungus growth and dynamite replay identically', () => {
    const map = ['#'.repeat(48), '#Pd' + ' '.repeat(10) + 'F' + '.'.repeat(33) + '#'];
    for (let i = 0; i < 8; i++) map.push('#' + '.'.repeat(46) + '#');
    const level = entry(map, 1, 300);
    const play = (seed: number) => {
      const run = new LevelRun(level, seed);
      run.step({ dir: 2, fresh: true, map: false });
      for (let t = 0; t < 600; t++) run.step({ dir: 0, fresh: false, map: false, action: t === 5 });
      return run;
    };
    expect(play(7).world.grid).toEqual(play(7).world.grid);
  });
});
