/** World size in tiles. */
export const COLS = 48;
export const ROWS = 32;
/** Rendered tile size in pixels. */
export const TILE = 60;
/** Canvas size in pixels: a 14 x 8 tile viewport onto the 48 x 32 world. */
export const VIEW_W = 840;
export const VIEW_H = 480;

/**
 * The simulation runs in fixed 40 ms ticks (25 per second), whatever the display's refresh rate.
 * Everything that affects the outcome of a level is counted in ticks, so a run replays exactly.
 */
export const SIM_MS = 40;
/** Physics (gravity, eggs, spirits) runs every 4th tick (160 ms); demons every other physics tick. */
export const PHYS_TICKS = 4;
/** The player can take a step every 3rd tick (120 ms) while a direction is held. */
export const MOVE_TICKS = 3;
/** Bump whenever a rule change would make old replays play out differently. */
export const RULES_VERSION = 2;

/** Message and screen timings (milliseconds, independent of display refresh rate). */
export const MSG_MS = 1500;
export const INTRO_MS = 2700;
export const DEATH_MS = 1170;
/** Celebration and fade-out between reaching the exit and the results screen. */
export const EXIT_MS = 1100;

export const START_LIVES = 3;
export const EXTRA_LIFE_EVERY = 500;
/** Below this many seconds the clock turns red and the music speeds up. */
export const LOW_TIME = 25;

export const SCORE = {
  gem: 5,
  key: 30,
  colourKey: 10,
  squash: 20,
  cage: 25,
  blast: 15,
  timeBonusPerSecond: 2,
} as const;

/** Physics ticks from planting a charge to the blast (8 x 160 ms ≈ 1.3 s). */
export const FUSE_TICKS = 8;
/** Fungus tries to grow every this many physics ticks. */
export const FUNGUS_EVERY = 3;
/** Chance each fungus cell grows on a growth tick. */
export const FUNGUS_CHANCE = 0.1;
/** Fungus that reaches this many cells turns to rock. */
export const FUNGUS_MAX = 120;
/** Seconds a time crystal adds. */
export const TIME_CRYSTAL_SECONDS = 15;
/** Burrowers move every this many physics ticks (slower than demons). */
export const BURROWER_EVERY = 3;
