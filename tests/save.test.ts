import { describe, expect, it } from 'vitest';
import { LevelRun } from '../src/play/run';
import { SAVE_KEY, SaveStore, sanitise } from '../src/save/save';
import { LEVELS } from '../src/world/levels';
import { memoryStore } from './helpers';

const replayOf = (i: number) => new LevelRun(LEVELS[i]!, 1).toReplay();

describe('SaveStore', () => {
  it('starts with defaults and only level 1 unlocked', () => {
    const save = new SaveStore(memoryStore());
    expect(save.settings.sfxOn).toBe(true);
    expect(save.isUnlocked(LEVELS, 0)).toBe(true);
    expect(save.isUnlocked(LEVELS, 1)).toBe(false);
    expect(save.continueIndex(LEVELS)).toBe(0);
  });

  it('respects reduced motion in the defaults', () => {
    const save = new SaveStore(memoryStore(), true);
    expect(save.settings.screenShake).toBe(false);
    expect(save.settings.crt).toBe(false);
  });

  it('persists settings and notifies listeners', () => {
    const store = memoryStore();
    const save = new SaveStore(store);
    const seen: number[] = [];
    save.onSettings((s) => seen.push(s.musicVolume));
    save.updateSettings({ musicVolume: 0.25 });
    expect(seen).toEqual([0.6, 0.25]);
    expect(new SaveStore(store).settings.musicVolume).toBe(0.25);
  });

  it('records clears, bests and unlocks the next level', () => {
    const store = memoryStore();
    const save = new SaveStore(store);
    const level = LEVELS[0]!;
    const r1 = save.recordClear(level, {
      score: 100,
      timeMs: 90000,
      stars: 1,
      replay: replayOf(0),
    });
    expect(r1).toEqual({ newBestScore: true, newBestTime: true, firstClear: true, newStars: 1 });
    const r2 = save.recordClear(level, { score: 80, timeMs: 60000, stars: 5, replay: replayOf(0) });
    expect(r2).toEqual({ newBestScore: false, newBestTime: true, firstClear: false, newStars: 4 });
    const rec = new SaveStore(store).record(level.id)!;
    expect(rec).toMatchObject({ clears: 2, stars: 5, bestScore: 100, bestTimeMs: 60000 });
    expect(rec.replay).toBeDefined();
    expect(save.isUnlocked(LEVELS, 1)).toBe(true);
    expect(save.continueIndex(LEVELS)).toBe(1);
  });

  it('survives corrupt or hostile storage', () => {
    const store = memoryStore();
    store.setItem(SAVE_KEY, '{not json');
    expect(new SaveStore(store).settings.sfxOn).toBe(true);
    const data = sanitise({
      settings: { sfxVolume: 7, musicOn: 'yes', screenShake: false, scanlines: false },
      levels: { 'first-dig': { clears: 2, bestScore: -5, replay: { nope: 1 } }, junk: 4 },
    });
    expect(data.settings.sfxVolume).toBe(1);
    expect(data.settings.musicOn).toBe(true);
    expect(data.settings.screenShake).toBe(false);
    expect(data.settings.crt).toBe(false); // migrated from the old "scanlines" setting
    expect(data.levels['first-dig']).toEqual({ clears: 2, stars: 1, bestScore: 0, bestTimeMs: 0 });
    expect(data.levels.junk).toBeUndefined();
  });

  it('works with no storage at all', () => {
    const save = new SaveStore(null);
    save.updateSettings({ sfxOn: false });
    expect(save.settings.sfxOn).toBe(false);
  });

  it('can reset progress but keeps settings', () => {
    const save = new SaveStore(memoryStore());
    save.updateSettings({ sfxOn: false });
    save.recordClear(LEVELS[0]!, { score: 1, timeMs: 1, stars: 1, replay: replayOf(0) });
    save.resetProgress();
    expect(save.isCleared(LEVELS[0]!.id)).toBe(false);
    expect(save.settings.sfxOn).toBe(false);
  });
});
