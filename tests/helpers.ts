import type { KeyValueStore } from '../src/save/save';
import { createWorld } from '../src/world/level';
import { levelHash, type LevelEntry } from '../src/world/levels';
import type { LevelDef, World, WorldHooks } from '../src/world/types';

export interface RecordingHooks extends WorldHooks {
  calls: { sfx: string[]; flash: string[]; deaths: string[]; score: number; exits: number };
}

/** Headless hooks that record what the rules asked for. */
export function hooks(): RecordingHooks {
  const calls = {
    sfx: [] as string[],
    flash: [] as string[],
    deaths: [] as string[],
    score: 0,
    exits: 0,
  };
  let playing = true;
  return {
    calls,
    sfx: (n) => void calls.sfx.push(n),
    flash: (m) => void calls.flash.push(m),
    shake: () => {},
    effect: () => {},
    addScore: (p) => void (calls.score += p),
    die: (r) => {
      if (!playing) return;
      playing = false;
      calls.deaths.push(r);
    },
    reachExit: () => void calls.exits++,
    isPlaying: () => playing,
    random: () => 0,
  };
}

/** Build a world from a small map (padded with wall to full size). */
export function world(map: string[], need = 1, time = 100): World {
  const def: LevelDef = { name: 'test', time, need, intro: '', map };
  return createWorld(def);
}

export const tileAt = (w: World, x: number, y: number): number => w.grid[y]![x]!;

/** A level entry for LevelRun from a small map. */
export function entry(map: string[], need = 1, time = 100): LevelEntry {
  const def: LevelDef = { name: 'test', time, need, intro: '', map };
  return { id: 'test', hash: levelHash(def), def, world: 0, indexInWorld: 0 };
}

/** In-memory replacement for localStorage. */
export function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}
