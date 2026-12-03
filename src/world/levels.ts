import { buildWorlds, type LevelEntry, type World } from './catalog';

export * from './catalog';

/** Every levels/<world>/*.json file. */
const modules = import.meta.glob<unknown>(
  ['../../levels/*/*.json', '!../../levels/solutions/*.json'],
  {
    eager: true,
    import: 'default',
  },
);

export const WORLDS: readonly World[] = buildWorlds(modules);

/** All levels in play order. */
export const LEVELS: readonly LevelEntry[] = WORLDS.flatMap((w) => w.levels);
