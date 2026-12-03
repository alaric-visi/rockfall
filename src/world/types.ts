import type { Tile } from '../core/tiles';

/** Which way the player sprite faces. */
export type Facing = 'down' | 'up' | 'left' | 'right';

export interface LevelDef {
  name: string;
  /** Seconds on the clock. */
  time: number;
  /** Diamonds required to open the exit. */
  need: number;
  intro: string;
  map: string[];
  /** Visual theme (palette and lighting). Cosmetic: not part of the level hash. */
  theme?: string;
  /** Diamonds for the treasure star (default: every diamond and safe). */
  treasure?: number;
  /** Seconds for the speed star (default: 60% of the time limit). */
  par?: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Spirit extends Point {
  /** Index into DIRS. */
  dir: number;
}

/** A sentry patrols in a straight line, turning back when blocked. */
export interface Sentry extends Point {
  dx: number;
  dy: number;
}

/** How a tile moved this tick (presentation only: lets the renderer animate between cells). */
export type MotionKind = 'fall' | 'roll' | 'push' | 'monster' | 'spirit' | 'burrower' | 'sentry';

export interface Motion {
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  kind: MotionKind;
}

/** What the player's step did, for animation. */
export type MoveKind = 'step' | 'dig' | 'push' | 'collect' | 'teleport';

export interface World {
  grid: Tile[][];
  /** Heavy tile is mid-fall (dangerous). */
  falling: boolean[][];
  /** Heavy tile is wobbling and will move next tick. */
  primed: boolean[][];
  /** Tiles fallen so far, for landing impact. */
  fallDist: number[][];
  /** Cracked eggs: key = y * COLS + x, value = ticks until hatching. */
  crackT: Map<number, number>;
  player: Point;
  monsters: Point[];
  spirits: Spirit[];
  exit: Point & { open: boolean };
  need: number;
  collected: number;
  /** Simulation ticks remaining on the clock (see SIM_MS). */
  ticksLeft: number;
  tickCount: number;
  burrowers: Point[];
  sentries: Sentry[];
  /** Teleport pads in reading order; each sends the player to the next. */
  teleports: Point[];
  /** Coloured keys held: bit 0 red, 1 blue, 2 yellow. */
  keys: number;
  /** Sticks of dynamite carried. */
  dynamite: number;
  /** Lit charges: key = y * COLS + x, value = physics ticks until it goes off. */
  fuses: Map<number, number>;
  /** Direction (index into DIRS) the player is sliding on ice, or -1. */
  slide: number;
  /** Moves made since the log was last drained (never read by the rules themselves). */
  motionLog: Motion[];
  /** Optional visual theme name from the level file. */
  theme?: string;
}

export type SfxName =
  | 'step'
  | 'dig'
  | 'gem'
  | 'push'
  | 'thud'
  | 'heavyThud'
  | 'shatter'
  | 'key'
  | 'crack'
  | 'hatch'
  | 'eat'
  | 'cage'
  | 'open'
  | 'die'
  | 'life'
  | 'win'
  | 'roll'
  | 'teleport'
  | 'door'
  | 'locked'
  | 'pickup'
  | 'fuse'
  | 'explode'
  | 'time'
  | 'grind'
  | 'burrow'
  | 'transform'
  | 'bump';

export type FxKind =
  | 'dust'
  | 'hatch'
  | 'shatter'
  | 'dig'
  | 'collect'
  | 'key'
  | 'cage'
  | 'squash'
  | 'portal'
  | 'explode'
  | 'teleport'
  | 'door'
  | 'time'
  | 'fungus'
  | 'pickup';

/**
 * Everything the world rules need from the outside (sound, messages, scoring, game flow).
 * Keeping these behind an interface lets the rules run headless in tests.
 */
export interface WorldHooks {
  /** A sound, optionally from a cell (for distance and stereo position). */
  sfx(name: SfxName, x?: number, y?: number): void;
  flash(message: string, ms?: number): void;
  shake(amount: number): void;
  effect(x: number, y: number, kind: FxKind): void;
  addScore(points: number): void;
  die(reason: string): void;
  reachExit(): void;
  /** True while the player is in control (not dying, paused, etc). */
  isPlaying(): boolean;
  /** Returns a number in [0, 1). */
  random(): number;
}
