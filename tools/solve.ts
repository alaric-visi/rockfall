/**
 * Play every level with the automatic solver and save the winning replays.
 *   npm run solve                 solve all levels, write levels/solutions/<id>.json
 *   npm run solve -- thin-ice     solve only the named levels
 *   npm run solve -- --stars      also write each level's `treasure` and `par` from the results
 * Exits with status 1 if any level couldn't be solved.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { solve } from '../src/play/solver';
import { buildWorlds } from '../src/world/catalog';
import { treasureTarget } from '../src/world/stars';
import type { LevelDef } from '../src/world/types';

const LEVEL_DIR = 'levels';
const OUT_DIR = join(LEVEL_DIR, 'solutions');
const args = process.argv.slice(2);
const setStars = args.includes('--stars');
const only = new Set(args.filter((a) => !a.startsWith('--')));

const files: Record<string, unknown> = {};
const pathOf = new Map<string, string>();
for (const d of readdirSync(LEVEL_DIR).sort()) {
  const dir = join(LEVEL_DIR, d);
  if (!statSync(dir).isDirectory() || d === 'solutions') continue;
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()) {
    const p = `${dir}/${f}`;
    files[p] = JSON.parse(readFileSync(p, 'utf8'));
  }
}
const worlds = buildWorlds(files);
for (const p of Object.keys(files)) {
  if (!p.endsWith('/world.json'))
    pathOf.set(
      p
        .split('/')
        .pop()!
        .replace(/\.json$/, '')
        .replace(/^\d+[-_]/, ''),
      p,
    );
}

mkdirSync(OUT_DIR, { recursive: true });
let failed = 0;
for (const world of worlds) {
  for (const level of world.levels) {
    if (only.size && !only.has(level.id)) continue;
    const t0 = performance.now();
    // Aim for all the treasure first; settle for the quota if that's out of reach.
    const full = treasureTarget(level.def);
    let res = solve(level, { goal: full });
    if (!res.ok && full > level.def.need) res = solve(level, { goal: level.def.need });
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    if (!res.ok || !res.replay) {
      failed++;
      console.log(
        `✗ ${level.id}: ${res.reason} (best ${res.collected}/${level.def.need}, ${secs}s)`,
      );
      continue;
    }
    writeFileSync(join(OUT_DIR, `${level.id}.json`), JSON.stringify(res.replay, null, 2) + '\n');
    const playSecs = res.timeMs / 1000;
    console.log(
      `✓ ${level.id}: ${res.collected}/${full} gems in ${playSecs.toFixed(1)}s of ${level.def.time}s (search ${secs}s)`,
    );
    if (setStars) {
      const path = pathOf.get(level.id)!;
      const raw = JSON.parse(readFileSync(path, 'utf8')) as LevelDef;
      raw.treasure = Math.max(level.def.need, Math.min(full, res.collected));
      // Par is generous next to the solver, which never hesitates: +25%, +5s, to the next 5s.
      raw.par = Math.min(level.def.time, Math.ceil((playSecs * 1.25 + 5) / 5) * 5);
      const { name, time, need, treasure, par, map, ...rest } = raw;
      const ordered = { name, time, need, treasure, par, ...rest, map };
      writeFileSync(path, JSON.stringify(ordered, null, 2) + '\n');
    }
  }
}
process.exit(failed ? 1 : 0);
