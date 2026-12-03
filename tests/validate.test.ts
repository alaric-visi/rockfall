import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../src/world/types';
import { validateLevel } from '../src/world/validate';

const W = '#'.repeat(48);
/** Build a full 48x32 level from a few interior rows (the rest is dirt). */
function level(rows: string[], need = 1, time = 100): LevelDef {
  const map = [W];
  for (let y = 1; y < 31; y++) {
    const r = rows[y - 1] ?? '';
    map.push(('#' + r.padEnd(46, '.')).slice(0, 47) + '#');
  }
  map.push(W);
  return { name: 't', time, need, intro: '', map };
}

describe('validateLevel', () => {
  it('accepts a simple level', () => {
    const r = validateLevel(level(['P*.X']));
    expect(r.errors).toEqual([]);
    expect(r.stats?.obtainable).toBe(1);
    expect(r.stats?.exitSteps).toBe(3);
  });

  it('rejects bad dimensions and characters', () => {
    const def = level(['P*.X']);
    def.map[3] = def.map[3]!.slice(0, 40);
    def.map[4] = '#' + '~'.repeat(46) + '#';
    const r = validateLevel(def);
    expect(r.errors.join()).toMatch(/row 3 has 40/);
    expect(r.errors.join()).toMatch(/unknown characters: "~"/);
  });

  it('requires one start and one exit', () => {
    expect(validateLevel(level(['P*.XX'])).errors.join()).toMatch(/exactly one exit/);
    expect(validateLevel(level(['*.X'])).errors.join()).toMatch(/exactly one start/);
  });

  it('spots a walled-off exit', () => {
    const def = level(['P*', '', '..###', '..#X#', '..###']); // exit boxed in by walls
    expect(validateLevel(def).errors.join()).toMatch(/exit cannot be reached/);
  });

  it('only counts diamonds the player can reach', () => {
    const def = level(['P..X', '', '###', '#*#', '###'], 2);
    const r = validateLevel(def);
    expect(r.errors.join()).toMatch(/only 0 diamonds can be obtained, but 2/);
  });

  it('counts safes only when the key is reachable', () => {
    expect(validateLevel(level(['PKSSX'], 2)).stats?.obtainable).toBe(2);
    expect(validateLevel(level(['P.SSX', '', '###', '#K#', '###'], 1)).errors.join()).toMatch(
      /only 0/,
    );
  });

  it('counts a spirit and an adjacent cage as one diamond', () => {
    expect(validateLevel(level(['PCX', '###', ' G '])).stats?.obtainable).toBe(1);
  });

  it('warns about no slack and a tight clock', () => {
    const r = validateLevel(level(['P*' + '.'.repeat(40) + 'X'], 1, 5));
    expect(r.warnings.join()).toMatch(/no slack/);
    expect(r.warnings.join()).toMatch(/tight clock/);
  });

  it('opens coloured doors only once their key is reachable', () => {
    // The diamond sits behind a red door; the red key is out in the open.
    expect(validateLevel(level(['Pr..X', '#####', '#*R..', '###'])).errors).toEqual([]);
    // Without the key, the diamond can't be reached.
    expect(validateLevel(level(['P...X', '#####', '#*R..', '###'])).errors.join()).toMatch(
      /only 0/,
    );
  });

  it('treats teleports as linking all pads', () => {
    expect(validateLevel(level(['PT..X', '#####', '#*T##', '###'])).errors).toEqual([]);
    expect(validateLevel(level(['P...X', '#####', '#*T##', '###'])).errors.join()).toMatch(
      /only 0/,
    );
  });

  it('opens brittle walls when dynamite is reachable', () => {
    expect(validateLevel(level(['Pd..X', '#####', '#*W..', '###'])).errors).toEqual([]);
    expect(validateLevel(level(['P...X', '#####', '#*W..'])).warnings.join()).toMatch(
      /brittle walls but no dynamite/,
    );
  });

  it('warns about a single teleport pad and doors without keys', () => {
    const w = validateLevel(level(['P*.TX', '', 'B'])).warnings.join();
    expect(w).toMatch(/single teleport/);
    expect(w).toMatch(/blue doors but no blue key/);
  });
});
