import { hash32 } from '../core/hash';
import type { LevelDef } from './types';

export interface WorldDef {
  name: string;
  theme: string;
  blurb: string;
}

export interface LevelEntry {
  /** Stable id from the filename, without the order prefix: "01-first-dig.json" is "first-dig". */
  id: string;
  /** Changes whenever the level's map, quota or time changes (invalidates saved replays). */
  hash: string;
  def: LevelDef;
  /** Index into WORLDS. */
  world: number;
  /** Position within its world (0-based). */
  indexInWorld: number;
}

export interface World {
  /** Folder name, e.g. "1-dig-site". */
  id: string;
  def: WorldDef;
  levels: LevelEntry[];
}

/** Hash of the parts of a level that affect play. */
export const levelHash = (def: LevelDef): string =>
  hash32(JSON.stringify([def.map, def.need, def.time]));

export const levelIdFromPath = (path: string): string =>
  (path.split('/').pop() ?? path).replace(/\.json$/, '').replace(/^\d+[-_]/, '');

const folderOf = (path: string): string => path.split('/').slice(-2, -1)[0] ?? '';

/**
 * Build the world list from level files. Pure, so tests and tools can use it on files they read.
 * `files` maps paths like "levels/1-dig-site/01-first-dig.json" to parsed JSON; each world folder
 * holds a world.json. Levels without a theme take their world's.
 */
export function buildWorlds(files: Record<string, unknown>): World[] {
  const worlds = new Map<string, World>();
  const paths = Object.keys(files).sort();
  for (const path of paths) {
    if (!path.endsWith('/world.json')) continue;
    const id = folderOf(path);
    worlds.set(id, { id, def: files[path] as WorldDef, levels: [] });
  }
  for (const path of paths) {
    if (path.endsWith('/world.json')) continue;
    const world = worlds.get(folderOf(path));
    if (!world) continue;
    const raw = files[path] as LevelDef;
    const def: LevelDef = { ...raw, theme: raw.theme ?? world.def.theme };
    world.levels.push({
      id: levelIdFromPath(path),
      hash: levelHash(def),
      def,
      world: 0,
      indexInWorld: world.levels.length,
    });
  }
  const list = [...worlds.values()].filter((w) => w.levels.length);
  list.forEach((w, i) => w.levels.forEach((l) => (l.world = i)));
  return list;
}

/** "2-5": world and position, as shown to players. */
export const levelLabel = (l: LevelEntry): string => `${l.world + 1}-${l.indexInWorld + 1}`;
