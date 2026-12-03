export const T = {
  EMPTY: 0,
  DIRT: 1,
  WALL: 2,
  ROCK: 3,
  DIAMOND: 4,
  EGG: 5,
  CRACK: 6,
  MONSTER: 7,
  KEY: 8,
  SAFE: 9,
  PLAYER: 10,
  EXIT: 11,
  SPIRIT: 12,
  CAGE: 13,
  // Phase 4
  TELEPORT: 14,
  KEY_RED: 15,
  KEY_BLUE: 16,
  KEY_YELLOW: 17,
  DOOR_RED: 18,
  DOOR_BLUE: 19,
  DOOR_YELLOW: 20,
  DYNAMITE: 21,
  CHARGE: 22,
  BRITTLE: 23,
  FUNGUS: 24,
  TIME: 25,
  BOULDER: 26,
  GATE_N: 27,
  GATE_E: 28,
  GATE_S: 29,
  GATE_W: 30,
  ICE: 31,
  BURROWER: 32,
  SENTRY: 33,
} as const;

export type Tile = (typeof T)[keyof typeof T];

/** Level-file character to tile. Unknown characters become wall. */
export const CHAR_TO_TILE: Readonly<Record<string, Tile>> = {
  '#': T.WALL,
  '.': T.DIRT,
  ' ': T.EMPTY,
  O: T.ROCK,
  '*': T.DIAMOND,
  E: T.EGG,
  K: T.KEY,
  S: T.SAFE,
  P: T.PLAYER,
  M: T.MONSTER,
  X: T.EXIT,
  G: T.SPIRIT,
  C: T.CAGE,
  T: T.TELEPORT,
  r: T.KEY_RED,
  b: T.KEY_BLUE,
  y: T.KEY_YELLOW,
  R: T.DOOR_RED,
  B: T.DOOR_BLUE,
  Y: T.DOOR_YELLOW,
  d: T.DYNAMITE,
  W: T.BRITTLE,
  F: T.FUNGUS,
  '+': T.TIME,
  Q: T.BOULDER,
  '^': T.GATE_N,
  '>': T.GATE_E,
  v: T.GATE_S,
  '<': T.GATE_W,
  I: T.ICE,
  U: T.BURROWER,
  N: T.SENTRY,
  Z: T.SENTRY,
};

/** Human names for every level-file character (used by the editor and docs). */
export const CHAR_NAMES: Readonly<Record<string, string>> = {
  '#': 'Wall',
  '.': 'Dirt',
  ' ': 'Empty',
  O: 'Rock',
  '*': 'Diamond',
  E: 'Egg',
  K: 'Gold key (opens safes)',
  S: 'Safe',
  P: 'Player start',
  M: 'Demon',
  X: 'Exit portal',
  G: 'Spirit',
  C: 'Cage',
  T: 'Teleport pad',
  r: 'Red key',
  b: 'Blue key',
  y: 'Yellow key',
  R: 'Red door',
  B: 'Blue door',
  Y: 'Yellow door',
  d: 'Dynamite',
  W: 'Brittle wall',
  F: 'Fungus',
  '+': 'Time crystal',
  Q: 'Heavy boulder',
  '^': 'Gate (up)',
  '>': 'Gate (right)',
  v: 'Gate (down)',
  '<': 'Gate (left)',
  I: 'Ice',
  U: 'Burrower',
  N: 'Sentry (patrols sideways)',
  Z: 'Sentry (patrols up and down)',
};

/** Key colour index (0 red, 1 blue, 2 yellow) for keys and doors, or -1. */
export function keyColour(t: Tile): number {
  if (t === T.KEY_RED || t === T.DOOR_RED) return 0;
  if (t === T.KEY_BLUE || t === T.DOOR_BLUE) return 1;
  if (t === T.KEY_YELLOW || t === T.DOOR_YELLOW) return 2;
  return -1;
}
export const KEY_NAMES = ['red', 'blue', 'yellow'] as const;
export const isColourKey = (t: Tile): boolean =>
  t === T.KEY_RED || t === T.KEY_BLUE || t === T.KEY_YELLOW;
export const isDoor = (t: Tile): boolean =>
  t === T.DOOR_RED || t === T.DOOR_BLUE || t === T.DOOR_YELLOW;

/** Gate direction as an index into DIRS, or -1. */
export function gateDir(t: Tile): number {
  if (t === T.GATE_N) return 0;
  if (t === T.GATE_E) return 1;
  if (t === T.GATE_S) return 2;
  if (t === T.GATE_W) return 3;
  return -1;
}

/**
 * Floor tiles the player can stand on (the player isn't stored in the grid). Everything else —
 * rocks, enemies, spirits — treats these as solid.
 */
export const isPlayerFloor = (t: Tile): boolean =>
  t === T.EMPTY || t === T.TELEPORT || t === T.ICE || gateDir(t) >= 0;

/** Enemies (each kills on contact and can be crushed by falling rocks). */
export const isEnemy = (t: Tile): boolean =>
  t === T.MONSTER || t === T.SPIRIT || t === T.BURROWER || t === T.SENTRY;

/** Clockwise from up: up, right, down, left. */
export const DIRS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/** Tiles that other round tiles roll off. */
export const isRound = (t: Tile): boolean => t === T.ROCK || t === T.DIAMOND || t === T.EGG;

/** Tiles affected by gravity. */
export const isHeavy = (t: Tile): boolean => t === T.ROCK || t === T.EGG || t === T.BOULDER;
