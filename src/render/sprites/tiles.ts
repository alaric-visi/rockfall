import { sprite, type Sprite } from './factory';
import { P } from './palette';

export const dirt = sprite((px) => {
  px(0, 0, 15, 15, P.dirt1);
  [
    [1, 2],
    [5, 1],
    [10, 3],
    [3, 7],
    [8, 6],
    [12, 9],
    [2, 12],
    [7, 11],
    [13, 13],
    [6, 14],
  ].forEach(([x, y]) => px(x!, y!, 2, 1, P.dirt2));
  [
    [4, 4],
    [11, 6],
    [1, 9],
    [9, 13],
    [13, 2],
    [6, 8],
  ].forEach(([x, y]) => px(x!, y!, 1, 1, P.dirt3));
});

export const wall = sprite((px) => {
  px(0, 0, 15, 15, P.mortar);
  const brick = (x: number, y: number, w: number): void => {
    px(x, y, w, 3, P.wall1);
    px(x, y, w, 1, P.wall2);
    px(x, y + 2, w, 1, P.wall3);
  };
  brick(0, 0, 7);
  brick(8, 0, 7);
  brick(0, 4, 3);
  brick(4, 4, 7);
  brick(12, 4, 3);
  brick(0, 8, 7);
  brick(8, 8, 7);
  brick(0, 12, 3);
  brick(4, 12, 7);
  brick(12, 12, 3);
});

export const rock = sprite((px) => {
  px(3, 1, 9, 1, P.rock1);
  px(2, 2, 11, 2, P.rock1);
  px(1, 4, 13, 7, P.rock1);
  px(2, 11, 11, 2, P.rock1);
  px(3, 13, 9, 1, P.rock1);
  px(4, 2, 5, 2, P.rock2);
  px(3, 4, 3, 3, P.rock2);
  px(9, 9, 4, 3, P.rock3);
  px(4, 11, 7, 2, P.rock3);
  px(11, 4, 2, 5, P.rock3);
});

/** Diamond: 4 frames, a glint sweeps across the facets. */
function makeDiamond(f: number): Sprite {
  return sprite((px) => {
    for (let i = 0; i < 9; i++) px(9 - i, 2 + i, 2 + 2 * i, 1, P.gem1); // upper facets
    for (let i = 0; i < 8; i++) px(1 + i, 11 + i, 18 - 2 * i, 1, P.gem1); // lower facets
    px(12, 8, 4, 5, P.gem3); // shaded facets
    px(5, 13, 4, 3, P.gem3);
    const gx = [6, 8, 11, 13][f]!; // sweeping glint
    px(gx, 6, 1, 6, P.gem2);
    px(gx + 1, 5, 1, 6, P.gem2);
    if (f === 2) {
      px(15, 3, 1, 1, '#fff'); // corner sparkle
      px(16, 2, 1, 1, P.gem2);
    }
    if (f === 0) px(4, 14, 1, 1, '#fff');
  }, 20);
}
export const diamond: Sprite[] = [0, 1, 2, 3].map(makeDiamond);

export const egg = sprite((px) => {
  px(6, 2, 3, 1, P.egg1);
  px(5, 3, 5, 2, P.egg1);
  px(4, 5, 7, 4, P.egg1);
  px(3, 9, 9, 3, P.egg1);
  px(4, 12, 7, 1, P.egg1);
  px(5, 13, 5, 1, P.egg1);
  px(6, 3, 2, 3, P.egg2);
  px(5, 5, 2, 2, P.egg2);
  px(9, 9, 3, 3, P.egg3);
  px(6, 12, 4, 1, P.egg3);
});

/** Cracked egg: 2 frames, the shell trembles as something stirs inside. */
export const crack: Sprite[] = [0, 1].map((f) =>
  sprite((px, g) => {
    g.drawImage(egg, 0, 0);
    const o = f ? 1 : 0;
    px(7 + o, 3, 1, 4, P.egg3);
    px(6 + o, 6, 1, 2, P.egg3);
    px(8 - o, 7, 1, 3, P.egg3);
    px(5, 9 + o, 1, 1, P.egg3);
    px(9, 4 + o, 1, 2, P.egg3);
    if (f) {
      px(4, 2, 1, 1, P.egg3); // shell chips
      px(10, 8, 1, 1, P.egg3);
      px(7, 5, 1, 1, '#7a0d0d'); // something glints within
    }
  }),
);

export const key = sprite((px) => {
  px(3, 3, 4, 4, P.key1);
  px(4, 4, 2, 2, '#000');
  px(6, 5, 7, 2, P.key1);
  px(11, 7, 2, 2, P.key1);
  px(9, 7, 1, 2, P.key1);
  px(3, 3, 4, 1, P.key2);
  px(6, 5, 7, 1, P.key2);
  px(3, 6, 4, 1, P.key3);
  px(11, 8, 2, 1, P.key3);
});

export const safe = sprite((px) => {
  px(1, 1, 13, 13, P.safe1);
  px(1, 1, 13, 1, P.safe2);
  px(1, 1, 1, 13, P.safe2);
  px(1, 13, 13, 1, P.safe3);
  px(13, 1, 1, 13, P.safe3);
  px(5, 5, 5, 5, P.safe3);
  px(6, 6, 3, 3, P.safe2);
  px(7, 7, 1, 1, P.key1);
  px(2, 2, 1, 1, P.safe3);
  px(12, 2, 1, 1, P.safe3);
  px(2, 12, 1, 1, P.safe3);
  px(12, 12, 1, 1, P.safe3);
});

export const cage = sprite((px) => {
  px(1, 1, 13, 2, P.cage1);
  px(1, 12, 13, 2, P.cage1);
  px(1, 1, 13, 1, P.cage2);
  px(1, 13, 13, 1, P.cage3);
  for (const x of [2, 5, 8, 11]) {
    px(x, 3, 2, 9, P.cage1);
    px(x, 3, 1, 9, P.cage2);
  }
  px(1, 1, 1, 13, P.cage1);
  px(13, 1, 1, 13, P.cage1);
});

interface ExitPalette {
  frame: string;
  core: string;
  dark: string;
  edge: string;
  hot: string;
}
const EXIT_NORMAL: ExitPalette = {
  frame: P.exit1,
  core: P.exit2,
  dark: P.exit3,
  edge: '#0f6b52',
  hot: '#bffff0',
};
/** Colour-blind friendly portal: blue and white rather than green. */
const EXIT_CB: ExitPalette = {
  frame: '#7ec8ff',
  core: '#123a66',
  dark: '#0a2240',
  edge: '#1f5a94',
  hot: '#e8f6ff',
};

function makeExits(c: ExitPalette): { closed: Sprite; open: Sprite[] } {
  const closed = sprite((px) => {
    px(1, 1, 13, 13, c.dark);
    px(2, 2, 11, 11, c.core);
    px(6, 6, 3, 3, c.dark);
    px(2, 2, 11, 1, c.edge);
    px(2, 2, 1, 11, c.edge);
  });
  const open = [
    sprite((px) => {
      px(1, 1, 13, 13, c.core);
      px(3, 3, 9, 9, c.frame);
      px(5, 5, 5, 5, c.hot);
      px(7, 7, 1, 1, '#ffffff');
      px(1, 1, 13, 1, c.frame);
      px(1, 13, 13, 1, c.frame);
    }),
    sprite((px) => {
      px(1, 1, 13, 13, c.core);
      px(4, 4, 7, 7, c.frame);
      px(6, 6, 3, 3, c.hot);
      px(2, 7, 1, 1, c.frame);
      px(12, 7, 1, 1, c.frame);
      px(7, 2, 1, 1, c.frame);
      px(7, 12, 1, 1, c.frame);
    }),
  ];
  return { closed, open };
}

export const exits = makeExits(EXIT_NORMAL);
export const exitsColourBlind = makeExits(EXIT_CB);
export const exitClosed = exits.closed;
export const exitOpen = exits.open;

export const empty = sprite((px) => px(0, 0, 15, 15, P.empty));
