import { describe, expect, it } from 'vitest';
import { MOVE_TICKS, SIM_MS } from '../src/core/constants';
import { Rng } from '../src/core/rng';
import { decodeInputs, InputRecorder, NO_INPUT, packInput, unpackInput } from '../src/play/input';
import { ReplayCursor } from '../src/play/replay';
import { LevelRun } from '../src/play/run';
import { LEVELS } from '../src/world/levels';
import { entry } from './helpers';

const RIGHT = { dir: 2, fresh: false, map: false };

describe('Rng', () => {
  it('is deterministic per seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const c = new Rng(43);
    const seqA = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(seqA);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(seqA);
    for (const v of seqA) expect(v >= 0 && v < 1).toBe(true);
  });
});

describe('input encoding', () => {
  it('packs and unpacks every combination', () => {
    for (let dir = 0; dir <= 4; dir++)
      for (const fresh of [false, true])
        for (const map of [false, true])
          for (const action of [false, true]) {
            const i = { dir, fresh, map, action };
            expect(unpackInput(packInput(i))).toEqual(i);
          }
  });

  it('run-length encodes and decodes', () => {
    const rec = new InputRecorder();
    const bytes = [0, 0, 0, 2, 2, 10, 3, 3, 3, 3, 0, 17, 63, 63, 34];
    for (const b of bytes) rec.push(b);
    expect([...decodeInputs(rec.encode())]).toEqual(bytes);
    expect(rec.length).toBe(bytes.length);
  });

  it('rejects malformed input', () => {
    expect(() => decodeInputs('z!')).toThrow();
  });
});

describe('LevelRun', () => {
  it('moves once per MOVE_TICKS while a direction is held', () => {
    const run = new LevelRun(entry(['#' + '#'.repeat(40), '#P' + '.'.repeat(30)]), 1);
    run.step({ ...RIGHT, fresh: true });
    for (let i = 1; i < MOVE_TICKS * 5; i++) run.step(RIGHT);
    expect(run.world.player.x).toBe(1 + 5);
  });

  it('a fresh press moves immediately', () => {
    const run = new LevelRun(entry(['#' + '#'.repeat(40), '#P' + '.'.repeat(30)]), 1);
    run.step({ ...RIGHT, fresh: true }); // x=2
    run.step(NO_INPUT);
    run.step({ ...RIGHT, fresh: true }); // fresh again: no waiting for the cooldown
    expect(run.world.player.x).toBe(3);
  });

  it('the survey map stops movement but not the clock', () => {
    const run = new LevelRun(entry(['#####', '#P..#']), 1);
    const t0 = run.world.ticksLeft;
    for (let i = 0; i < 10; i++) run.step({ ...RIGHT, map: true });
    expect(run.world.player.x).toBe(1);
    expect(run.world.ticksLeft).toBe(t0 - 10);
  });

  it('runs out of time', () => {
    const run = new LevelRun(entry(['#####', '#P..#'], 1, 1), 1);
    for (let i = 0; i < 1000 / SIM_MS; i++) run.step(NO_INPUT);
    expect(run.outcome).toEqual({ kind: 'died', reason: 'Out of time' });
  });

  it('reaches the exit and records a replay', () => {
    const run = new LevelRun(entry(['######', '#P*.X#'], 1), 7);
    for (let i = 0; i < 20 && !run.ended; i++) run.step(RIGHT);
    expect(run.outcome).toEqual({ kind: 'exited' });
    const replay = run.toReplay();
    expect(replay.ticks).toBe(run.tick);
    expect(replay.seed).toBe(7);
  });
});

describe('replays', () => {
  /** A scripted wander: changes direction every so often, using the run's own RNG-free pattern. */
  function wander(tick: number): { dir: number; fresh: boolean; map: boolean } {
    const phase = Math.floor(tick / 37) % 6;
    const dir = [2, 3, 2, 1, 4, 3][phase]!;
    return { dir, fresh: tick % 37 === 0, map: tick % 211 > 205 };
  }

  it.each(LEVELS.map((l) => [l.def.name, l] as const))(
    '%s plays back identically from the recording',
    (_, level) => {
      const live = new LevelRun(level, 12345);
      for (let t = 0; t < 1500 && !live.ended; t++) live.step(wander(t));

      const replay = live.toReplay();
      const again = new LevelRun(level, replay.seed);
      const cursor = new ReplayCursor(replay);
      for (let input = cursor.next(); input; input = cursor.next()) again.step(input);

      expect(again.tick).toBe(live.tick);
      expect(again.outcome).toEqual(live.outcome);
      expect(again.score).toBe(live.score);
      expect(again.world.player).toEqual(live.world.player);
      expect(again.world.grid).toEqual(live.world.grid);
      expect(again.world.monsters).toEqual(live.world.monsters);
    },
  );
});

describe('motion tracking (for smooth rendering)', () => {
  it('records a falling rock and expires the motion after it completes', () => {
    const run = new LevelRun(entry(['#####', '#.O.#', '#. .#', '#. .#', '#P..#']), 1);
    for (let i = 0; i < 8 && run.motions.size === 0; i++) run.step(NO_INPUT);
    const m = run.motions.get(2 * 48 + 2);
    expect(m).toMatchObject({ fx: 2, fy: 1, tx: 2, ty: 2, kind: 'fall' });
    for (let i = 0; i < 20; i++) run.step(NO_INPUT);
    expect(run.motions.size).toBe(0);
  });

  it('records the player step and what kind it was', () => {
    const run = new LevelRun(entry(['#####', '#P..#']), 1);
    run.step({ ...RIGHT, fresh: true });
    expect(run.playerMotion).toMatchObject({ fx: 1, fy: 1, kind: 'dig' });
    expect(run.world.motionLog).toEqual([]); // drained every tick
  });

  it('does not change the outcome of a run (replays still match)', () => {
    const level = LEVELS[2]!;
    const a = new LevelRun(level, 99);
    const b = new LevelRun(level, 99);
    for (let t = 0; t < 400; t++) {
      const i = { dir: 1 + (Math.floor(t / 30) % 4), fresh: t % 30 === 0, map: false };
      a.step(i);
      b.step(i);
    }
    expect(a.world.grid).toEqual(b.world.grid);
  });
});

describe('cloning', () => {
  it('a clone plays on exactly like the original', () => {
    const level = LEVELS[1]!;
    const a = new LevelRun(level, 5);
    const input = (t: number) => ({
      dir: 1 + (Math.floor(t / 25) % 4),
      fresh: t % 25 === 0,
      map: false,
    });
    for (let t = 0; t < 300; t++) a.step(input(t));
    const b = a.clone();
    for (let t = 300; t < 900; t++) {
      a.step(input(t));
      b.step(input(t));
    }
    expect(b.world.grid).toEqual(a.world.grid);
    expect(b.world.monsters).toEqual(a.world.monsters);
    expect(b.toReplay()).toEqual(a.toReplay());
  });

  it('changing a clone leaves the original alone', () => {
    const a = new LevelRun(LEVELS[0]!, 1);
    const b = a.clone();
    b.world.grid[1]![1] = 99 as never;
    b.step({ dir: 2, fresh: true, map: false });
    expect(a.world.grid[1]![1]).not.toBe(99);
    expect(a.tick).toBe(0);
  });
});
