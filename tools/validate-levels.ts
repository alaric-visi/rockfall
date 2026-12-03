/**
 * Check every level file and print a summary.
 *   npm run levels            check levels/
 *   npm run levels -- a.json  check specific files
 * Exits with status 1 if any level has errors.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { validateLevel } from '../src/world/validate';
import type { LevelDef } from '../src/world/types';

const LEVEL_DIR = 'levels';
const args = process.argv.slice(2);
/** Level files: levels/<world>/<nn-name>.json (world.json and solutions/ are not levels). */
const allLevelFiles = (): string[] =>
  readdirSync(LEVEL_DIR)
    .filter((d) => statSync(join(LEVEL_DIR, d)).isDirectory() && d !== 'solutions')
    .sort()
    .flatMap((d) =>
      readdirSync(join(LEVEL_DIR, d))
        .filter((f) => f.endsWith('.json') && f !== 'world.json')
        .sort()
        .map((f) => join(LEVEL_DIR, d, f)),
    );
const files = args.length ? args : allLevelFiles();

const colour = process.stdout.isTTY;
const paint = (code: number, s: string): string => (colour ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = (s: string): string => paint(31, s);
const yellow = (s: string): string => paint(33, s);
const green = (s: string): string => paint(32, s);
const dim = (s: string): string => paint(2, s);

let failed = 0;
const rows: string[][] = [];
for (const file of files) {
  let def: LevelDef;
  try {
    def = JSON.parse(readFileSync(file, 'utf8')) as LevelDef;
  } catch (e) {
    failed++;
    console.log(`${red('✗')} ${basename(file)}: ${(e as Error).message}`);
    continue;
  }
  const { errors, warnings, stats } = validateLevel(def);
  const mark = errors.length ? red('✗') : warnings.length ? yellow('!') : green('✓');
  console.log(`${mark} ${file.replace(/^levels\//, '')}  ${dim(def.name ?? '')}`);
  for (const e of errors) console.log(`    ${red('error')}  ${e}`);
  for (const w of warnings) console.log(`    ${yellow('warn')}   ${w}`);
  if (errors.length) failed++;
  if (stats) {
    rows.push([
      basename(file, '.json'),
      String(stats.need),
      String(stats.obtainable),
      String(stats.slack),
      `${stats.exitSteps}`,
      `${stats.time}s`,
    ]);
  }
}

if (rows.length) {
  const head = ['level', 'need', 'max', 'slack', 'steps→exit', 'time'];
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
  const line = (r: string[]): string => r.map((c, i) => c.padEnd(widths[i]!)).join('  ');
  console.log(`\n${dim(line(head))}`);
  for (const r of rows) console.log(line(r));
}

console.log(
  failed ? red(`\n${failed} level(s) with errors`) : green(`\nAll ${files.length} levels OK`),
);
process.exit(failed ? 1 : 0);
