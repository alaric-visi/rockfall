import { defaultKeys, sanitiseKeys, type KeyBindings } from '../input/bindings';
import type { Replay } from '../play/replay';
import type { LevelEntry } from '../world/catalog';

export interface Settings {
  /** 0 to 1. */
  masterVolume: number;
  sfxOn: boolean;
  musicOn: boolean;
  /** 0 to 1. */
  sfxVolume: number;
  /** 0 to 1. */
  musicVolume: number;
  screenShake: boolean;
  /** CRT screen effect (curvature, scanlines, vignette). */
  crt: boolean;
  /** Dynamic lighting and glow. */
  lighting: boolean;
  /** Walls and the portal in colours that don't rely on red-green vision. */
  colourBlind: boolean;
  /** Show the on-screen d-pad on touch screens (swiping on the playfield always works). */
  dpad: boolean;
  /** Keyboard bindings (KeyboardEvent.code values). */
  keys: KeyBindings;
}

export interface LevelRecord {
  clears: number;
  /** Stars ever earned (bitmask: 1 cleared, 2 treasure, 4 speed). */
  stars: number;
  bestScore: number;
  bestTimeMs: number;
  /** Replay of the best-scoring clear. */
  replay?: Replay;
}

export interface SaveData {
  version: 1;
  settings: Settings;
  /** Keyed by level id, so reordering level files keeps records. */
  levels: Record<string, LevelRecord>;
}

export interface ClearResult {
  score: number;
  timeMs: number;
  stars: number;
  replay: Replay;
}

export interface ClearOutcome {
  newBestScore: boolean;
  newBestTime: boolean;
  firstClear: boolean;
  /** Stars earned for the first time on this clear. */
  newStars: number;
}

export const SAVE_KEY = 'rockfall.save';

export function defaultSettings(reducedMotion = false): Settings {
  return {
    masterVolume: 0.9,
    sfxOn: true,
    musicOn: true,
    sfxVolume: 0.8,
    musicVolume: 0.6,
    screenShake: !reducedMotion,
    crt: !reducedMotion,
    lighting: true,
    colourBlind: false,
    dpad: true,
    keys: defaultKeys(),
  };
}

/** Minimal key-value interface so tests can pass an in-memory store. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const unit = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

function isReplay(v: unknown): v is Replay {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.rules === 'number' &&
    typeof r.levelId === 'string' &&
    typeof r.levelHash === 'string' &&
    typeof r.seed === 'number' &&
    typeof r.inputs === 'string' &&
    typeof r.ticks === 'number'
  );
}

/** Turn whatever was in storage into valid save data, keeping every field that makes sense. */
export function sanitise(raw: unknown, reducedMotion = false): SaveData {
  const d = defaultSettings(reducedMotion);
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const s = (obj.settings && typeof obj.settings === 'object' ? obj.settings : {}) as Record<
    string,
    unknown
  >;
  const settings: Settings = {
    masterVolume: unit(s.masterVolume, d.masterVolume),
    sfxOn: bool(s.sfxOn, d.sfxOn),
    musicOn: bool(s.musicOn, d.musicOn),
    sfxVolume: unit(s.sfxVolume, d.sfxVolume),
    musicVolume: unit(s.musicVolume, d.musicVolume),
    screenShake: bool(s.screenShake, d.screenShake),
    crt: bool(s.crt, bool(s.scanlines, d.crt)), // "scanlines" was the 0.2 name
    lighting: bool(s.lighting, d.lighting),
    colourBlind: bool(s.colourBlind, d.colourBlind),
    dpad: bool(s.dpad, d.dpad),
    keys: sanitiseKeys(s.keys),
  };
  const levels: Record<string, LevelRecord> = {};
  const rawLevels = obj.levels && typeof obj.levels === 'object' ? obj.levels : {};
  for (const [id, v] of Object.entries(rawLevels as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    const rec: LevelRecord = {
      clears: count(r.clears),
      stars: (count(r.stars) & 7) | (count(r.clears) > 0 ? 1 : 0),
      bestScore: count(r.bestScore),
      bestTimeMs: count(r.bestTimeMs),
    };
    if (isReplay(r.replay)) rec.replay = r.replay;
    if (rec.clears > 0) levels[id] = rec;
  }
  return { version: 1, settings, levels };
}

/** Saved settings and progress, persisted to localStorage (or any key-value store). */
export class SaveStore {
  data: SaveData;
  private readonly listeners: ((s: Settings) => void)[] = [];

  constructor(
    private readonly store: KeyValueStore | null,
    private readonly reducedMotion = false,
  ) {
    this.data = this.load();
  }

  private load(): SaveData {
    try {
      const text = this.store?.getItem(SAVE_KEY);
      return sanitise(text ? JSON.parse(text) : null, this.reducedMotion);
    } catch {
      return sanitise(null, this.reducedMotion);
    }
  }

  private persist(): void {
    try {
      this.store?.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      /* storage full or blocked (private mode): play on without saving */
    }
  }

  get settings(): Settings {
    return this.data.settings;
  }

  updateSettings(patch: Partial<Settings>): void {
    this.data.settings = { ...this.data.settings, ...patch };
    this.persist();
    for (const fn of this.listeners) fn(this.data.settings);
  }

  /** Called now and whenever settings change. */
  onSettings(fn: (s: Settings) => void): void {
    this.listeners.push(fn);
    fn(this.data.settings);
  }

  record(levelId: string): LevelRecord | undefined {
    return this.data.levels[levelId];
  }

  isCleared(levelId: string): boolean {
    return (this.data.levels[levelId]?.clears ?? 0) > 0;
  }

  /** Level 1 is always open; each later level opens once the one before it is cleared. */
  isUnlocked(levels: readonly LevelEntry[], index: number): boolean {
    return index === 0 || (index < levels.length && this.isCleared(levels[index - 1]!.id));
  }

  /** The first level not yet cleared (or the last level if all are). */
  continueIndex(levels: readonly LevelEntry[]): number {
    const i = levels.findIndex((l) => !this.isCleared(l.id));
    return i < 0 ? levels.length - 1 : i;
  }

  recordClear(level: LevelEntry, result: ClearResult): ClearOutcome {
    const prev = this.data.levels[level.id];
    const firstClear = !prev;
    const newBestScore = !prev || result.score > prev.bestScore;
    const newBestTime = !prev || result.timeMs < prev.bestTimeMs;
    const rec: LevelRecord = prev
      ? { ...prev }
      : { clears: 0, stars: 0, bestScore: 0, bestTimeMs: result.timeMs };
    rec.clears++;
    const newStars = result.stars & ~rec.stars;
    rec.stars |= result.stars;
    if (newBestScore) {
      rec.bestScore = result.score;
      rec.replay = result.replay;
    }
    if (newBestTime) rec.bestTimeMs = result.timeMs;
    this.data.levels[level.id] = rec;
    this.persist();
    return { newBestScore, newBestTime, firstClear, newStars };
  }

  /** Stars earned on a level (bitmask). */
  stars(levelId: string): number {
    return this.data.levels[levelId]?.stars ?? 0;
  }

  resetProgress(): void {
    this.data.levels = {};
    this.persist();
  }
}

/** localStorage if the browser allows it, otherwise null (nothing is saved). */
export function browserStore(): KeyValueStore | null {
  try {
    const s = window.localStorage;
    const probe = '__rockfall_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
