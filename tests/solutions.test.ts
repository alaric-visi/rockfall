import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LevelRun } from '../src/play/run';
import { isReplayValid, ReplayCursor, type Replay } from '../src/play/replay';
import { LEVELS } from '../src/world/levels';
import { parSeconds, treasureTarget } from '../src/world/stars';

/** levels/solutions/<id>.json: a recorded playthrough of each level by tools/solve.ts. */
const DIR = 'levels/solutions';
const solutions = new Map<string, Replay>(
  readdirSync(DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => [
      f.replace(/\.json$/, ''),
      JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as Replay,
    ]),
);

describe('recorded solutions', () => {
  it.each(LEVELS.map((l) => [l.id, l] as const))(
    '%s is solvable and earns its stars',
    (_, level) => {
      const replay = solutions.get(level.id);
      expect(replay, `no solution for ${level.id}: run npm run solve`).toBeDefined();
      expect(isReplayValid(replay, level), 'solution is stale: run npm run solve').toBe(true);
      const run = new LevelRun(level, replay!.seed);
      const cursor = new ReplayCursor(replay!);
      for (let input = cursor.next(); input && !run.ended; input = cursor.next()) run.step(input);
      expect(run.outcome?.kind).toBe('exited');
      expect(run.world.collected).toBeGreaterThanOrEqual(treasureTarget(level.def));
      expect(run.tick * 40).toBeLessThanOrEqual(parSeconds(level.def) * 1000);
    },
  );

  it('has no solutions for levels that no longer exist', () => {
    const ids = new Set(LEVELS.map((l) => l.id));
    expect([...solutions.keys()].filter((id) => !ids.has(id))).toEqual([]);
  });
});
