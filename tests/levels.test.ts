import { describe, expect, it } from 'vitest';
import { LEVELS, levelIdFromPath, WORLDS } from '../src/world/levels';
import { THEMES } from '../src/core/themes';
import { validateLevel } from '../src/world/validate';

describe('level files', () => {
  it('there is at least one level', () => {
    expect(LEVELS.length).toBeGreaterThan(0);
  });

  it('are grouped into worlds, each with a name and a known theme', () => {
    expect(WORLDS.length).toBeGreaterThan(0);
    for (const w of WORLDS) {
      expect(w.def.name).toBeTruthy();
      expect(THEMES).toHaveProperty(w.def.theme);
      expect(w.levels.length).toBeGreaterThan(0);
    }
    expect(WORLDS.flatMap((w) => w.levels)).toEqual(LEVELS);
  });

  it('ids are unique and stable', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    expect(levelIdFromPath('../../levels/01-first-dig.json')).toBe('first-dig');
  });

  it.each(LEVELS.map((l, i) => [`${i + 1}. ${l.def.name}`, l] as const))(
    '%s passes the validator',
    (_, level) => {
      const report = validateLevel(level.def);
      expect(report.errors).toEqual([]);
    },
  );
});
