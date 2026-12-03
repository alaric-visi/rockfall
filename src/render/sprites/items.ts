import { TILE } from '../../core/constants';
import { mirror, sprite, type Px, type Sprite } from './factory';

/** Phase 4 tiles: keys, doors, dynamite, time crystals, boulders, floor pads, fungus, enemies. */

interface Shade {
  base: string;
  lite: string;
  dark: string;
}

export const KEY_COLOURS: Shade[] = [
  { base: '#ff5a5a', lite: '#ffc4c4', dark: '#8a1e1e' }, // red
  { base: '#4f9bff', lite: '#c4dcff', dark: '#1a3a86' }, // blue
  { base: '#ffd24a', lite: '#fff2b0', dark: '#8f6a12' }, // yellow
];

function key(c: Shade): Sprite {
  return sprite((px) => {
    px(3, 3, 4, 4, c.base);
    px(4, 4, 2, 2, '#000');
    px(6, 5, 7, 2, c.base);
    px(11, 7, 2, 2, c.base);
    px(9, 7, 1, 2, c.base);
    px(3, 3, 4, 1, c.lite);
    px(6, 5, 7, 1, c.lite);
    px(3, 6, 4, 1, c.dark);
    px(11, 8, 2, 1, c.dark);
  });
}

function door(c: Shade): Sprite {
  return sprite((px) => {
    px(0, 0, 15, 15, '#2a2d33'); // iron frame
    px(0, 0, 15, 1, '#4a4f58');
    px(1, 1, 13, 13, c.dark);
    px(2, 2, 11, 11, c.base);
    px(2, 2, 11, 1, c.lite);
    px(2, 5, 11, 1, c.dark); // planks
    px(2, 9, 11, 1, c.dark);
    px(6, 5, 3, 3, '#111'); // keyhole
    px(7, 8, 1, 2, '#111');
    px(1, 3, 1, 2, '#9aa0aa'); // hinges
    px(1, 10, 1, 2, '#9aa0aa');
  });
}

export const colourKeys = KEY_COLOURS.map(key);
export const doors = KEY_COLOURS.map(door);

const sticks = (px: Px): void => {
  for (const x of [6, 9, 12]) {
    px(x, 8, 3, 9, '#c8282a');
    px(x, 8, 1, 9, '#ff6a5a');
    px(x + 2, 8, 1, 9, '#7a1012');
  }
  px(5, 11, 11, 2, '#2a1a10'); // band
  px(5, 11, 11, 1, '#5a3a20');
};

export const dynamite = sprite((px) => {
  sticks(px);
  px(10, 4, 1, 4, '#d8c8a0'); // fuse
  px(11, 3, 2, 1, '#d8c8a0');
}, 20);

/** A lit charge: fuse burning down, sparks flickering. */
export const charge: Sprite[] = [0, 1].map((f) =>
  sprite((px) => {
    sticks(px);
    px(10, 5, 1, 3, '#d8c8a0');
    px(9 + f, 3 + f, 3, 3, '#ffb347');
    px(10, 4, 1, 1, '#ffffff');
    px(8 - f, 2, 1, 1, '#ffd24a');
    px(13, 2 + f * 2, 1, 1, '#ffd24a');
    px(12 - f, 6, 1, 1, '#ff7a20');
  }, 20),
);

/** Hourglass time crystal; the sand trickles. */
export const timeCrystal: Sprite[] = [0, 1].map((f) =>
  sprite((px) => {
    px(4, 2, 12, 2, '#d8a840');
    px(4, 16, 12, 2, '#d8a840');
    px(4, 2, 12, 1, '#ffe08a');
    px(5, 4, 10, 2, '#7fe7ff');
    px(6, 6, 8, 2, '#7fe7ff');
    px(8, 8, 4, 2, '#7fe7ff');
    px(8, 10, 4, 2, '#7fe7ff');
    px(6, 12, 8, 2, '#7fe7ff');
    px(5, 14, 10, 2, '#7fe7ff');
    px(6, 5, 8, 1, '#ffb347'); // sand top
    px(7, 6, 6, 1 - f, '#ffb347');
    px(9, 9 + f, 2, 3, '#ffb347'); // falling grain
    px(6, 14 - f, 8, 2 + f, '#ffb347'); // pile
    px(5, 4, 1, 4, '#d8f9ff');
  }, 20),
);

export const boulder = sprite((px) => {
  const g = { base: '#4c4c58', lite: '#74748a', dark: '#26262e', fleck: '#9a9ab0' };
  px(5, 1, 10, 2, g.base);
  px(3, 3, 14, 2, g.base);
  px(2, 5, 16, 11, g.base);
  px(3, 16, 14, 2, g.base);
  px(1, 18, 18, 1, g.dark); // flat, heavy base
  px(5, 3, 6, 2, g.lite);
  px(3, 5, 4, 5, g.lite);
  px(12, 10, 6, 6, g.dark);
  px(4, 14, 10, 2, g.dark);
  px(2, 10, 16, 1, '#3a3a44'); // iron band
  px(2, 11, 16, 1, '#8a8a98');
  for (const [x, y] of [
    [8, 7],
    [13, 6],
    [6, 12],
    [11, 14],
    [15, 8],
  ] as const)
    px(x, y, 1, 1, g.fleck);
}, 20);

/** Teleport pad: a ring of light that turns. */
export const teleport: Sprite[] = [0, 1, 2, 3].map((f) =>
  sprite((px) => {
    px(3, 3, 14, 14, '#1a0f2a');
    const ring: [number, number][] = [
      [8, 3],
      [11, 3],
      [14, 5],
      [16, 8],
      [16, 11],
      [14, 14],
      [11, 16],
      [8, 16],
      [5, 14],
      [3, 11],
      [3, 8],
      [5, 5],
    ];
    ring.forEach(([x, y], i) => {
      const lit = (i + f * 3) % 12 < 3;
      px(x, y, 2, 2, lit ? '#ffd8ff' : '#b04ad8');
    });
    px(8, 8, 4, 4, '#6a2a9a');
    px(9, 9, 2, 2, f % 2 ? '#e8a0ff' : '#c060f0');
  }, 20),
);

/** One-way gate, drawn pointing right then rotated. */
function gate(rot: number): Sprite {
  const base = sprite((px) => {
    px(1, 1, 18, 18, '#14161c');
    px(1, 1, 18, 1, '#2a2e38');
    for (const x of [4, 9, 14]) {
      px(x - 2, 6, 2, 2, '#ffb347');
      px(x, 8, 2, 2, '#ffb347');
      px(x - 2, 12, 2, 2, '#ffb347');
      px(x, 10, 2, 2, '#ffb347');
    }
  }, 20);
  if (rot === 0) return base;
  const c = document.createElement('canvas');
  c.width = c.height = TILE;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.translate(TILE / 2, TILE / 2);
  g.rotate((rot * Math.PI) / 2);
  g.drawImage(base, -TILE / 2, -TILE / 2);
  return c;
}
/** Indexed like DIRS: up, right, down, left. */
export const gates: Sprite[] = [gate(3), gate(0), gate(1), gate(2)];

export const ice = sprite((px) => {
  px(0, 0, 20, 20, '#9ad4f0');
  px(0, 0, 20, 1, '#d8f4ff');
  px(0, 19, 20, 1, '#5a9ac0');
  for (const [x, y, w] of [
    [2, 4, 6],
    [10, 7, 7],
    [4, 12, 5],
    [12, 15, 6],
    [6, 17, 3],
  ] as const) {
    px(x, y, w, 1, '#ffffff');
  }
  px(15, 3, 2, 1, '#c8ecff');
}, 20);

/** Fungus: a lumpy, pulsing mass. */
export const fungus: Sprite[] = [0, 1].map((f) =>
  sprite((px) => {
    const g = { base: '#3fae6a', lite: '#7ee08f', dark: '#1f5e3a', spot: '#d4ff9a' };
    const b = f ? 0 : 1;
    px(2 + b, 3, 16 - b * 2, 14, g.base);
    px(4, 1 + b, 12, 2, g.base);
    px(1 + b, 6, 18 - b * 2, 8, g.base);
    px(4, 17 - b, 12, 2, g.base);
    px(4, 3, 5, 3, g.lite);
    px(12, 12, 5, 4, g.dark);
    px(3, 12, 4, 3, g.dark);
    for (const [x, y] of [
      [7, 8],
      [12, 5],
      [10, 13],
      [5, 15],
      [15, 9],
    ] as const)
      px(x, y, 2, 2, g.spot);
  }, 20),
);

/** Burrower: a mole-worm with a spinning drill nose (facing right; left is mirrored). */
function makeBurrower(f: number): Sprite {
  return sprite((px) => {
    const b = {
      base: '#a0603a',
      lite: '#d0905a',
      dark: '#5a3018',
      drill: '#b8bcc8',
      drill2: '#6a6e7a',
    };
    px(1, 7, 4, 7, b.dark); // tail segment
    px(4, 5, 6, 10, b.base);
    px(9, 4, 5, 12, b.base);
    px(4, 5, 10, 2, b.lite);
    px(4, 13, 10, 2, b.dark);
    px(11, 7, 2, 2, '#ffe060'); // eye
    px(12, 7, 1, 1, '#000');
    // Drill cone
    px(14, 5, 2, 10, f ? b.drill : b.drill2);
    px(16, 7, 2, 6, f ? b.drill2 : b.drill);
    px(18, 9, 2, 2, b.drill);
    px(14, 7 + f * 2, 2, 1, '#ffffff');
    px(5, 15, 2, 2, b.dark); // little feet
    px(10, 16, 2, 2, b.dark);
  }, 20);
}
const burrowerRight = [makeBurrower(0), makeBurrower(1)];
export const burrower = { right: burrowerRight, left: burrowerRight.map(mirror) };

/** Sentry: a hovering metal orb whose red eye scans side to side. */
export const sentry: Sprite[] = [0, 1].map((f) =>
  sprite((px) => {
    const m = { base: '#7a8090', lite: '#c0c6d4', dark: '#3a3e48' };
    px(6, 2, 8, 2, m.base);
    px(4, 4, 12, 10, m.base);
    px(6, 14, 8, 2, m.base);
    px(6, 2, 6, 2, m.lite);
    px(4, 4, 3, 6, m.lite);
    px(12, 10, 4, 4, m.dark);
    px(5, 7, 10, 4, '#1a1c22'); // visor
    px(7 + f * 4, 8, 3, 2, '#ff3030');
    px(8 + f * 4, 8, 1, 1, '#ffd0d0');
    px(7, 17, 2, 2, '#ffb347'); // thrusters
    px(11, 17, 2, 2, '#ffb347');
  }, 20),
);
