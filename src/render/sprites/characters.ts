import type { Facing } from '../../world/types';
import { mirror, sprite, type Sprite } from './factory';
import { A, P } from './palette';

/** Demon: 2 frames. Wings flap, eyes flare, tail swishes. */
function makeDemon(f: number): Sprite {
  return sprite((px) => {
    const D = {
      body: '#b3202a',
      dark: '#6e0f16',
      lite: '#e0555c',
      horn: '#e8d9a0',
      eye: '#ffd24a',
      pupil: '#7a0d0d',
      fang: '#fff6e0',
      wing: '#2b1030',
      wing2: '#4a1d55',
    };
    if (f) {
      px(1, 4, 4, 4, D.wing); // wings raised
      px(15, 4, 4, 4, D.wing);
      px(2, 3, 2, 2, D.wing2);
      px(16, 3, 2, 2, D.wing2);
      px(1, 4, 4, 1, D.wing2);
      px(15, 4, 4, 1, D.wing2);
    } else {
      px(3, 7, 2, 6, D.wing); // wings folded
      px(15, 7, 2, 6, D.wing);
      px(3, 7, 2, 1, D.wing2);
      px(15, 7, 2, 1, D.wing2);
    }
    px(3, 0, 2, 2, D.horn); // horns
    px(15, 0, 2, 2, D.horn);
    px(4, 2, 2, 2, D.horn);
    px(14, 2, 2, 2, D.horn);
    px(5, 2, 10, 6, D.body); // head
    px(5, 2, 10, 1, D.lite);
    px(6, 4, 3, 2, D.eye); // glowing eyes
    px(11, 4, 3, 2, D.eye);
    px(7, 5, 1, 1, D.pupil);
    px(12, 5, 1, 1, D.pupil);
    if (f) {
      px(6, 4, 1, 1, '#fff'); // eye flare
      px(13, 4, 1, 1, '#fff');
    }
    px(6, 7, 8, 2, D.dark); // maw
    px(7, 7, 1, 2, D.fang); // fangs
    px(12, 7, 1, 2, D.fang);
    px(6, 9, 8, 5, D.body); // torso
    px(7, 9, 6, 1, D.lite);
    px(8, 11, 4, 2, D.dark); // ribbed belly
    px(4, 9, 2, 4, D.body); // arms
    px(14, 9, 2, 4, D.body);
    px(3, 12, 2, 1, D.fang); // claws
    px(15, 12, 2, 1, D.fang);
    px(7, 14, 2, 4, D.body); // legs
    px(11, 14, 2, 4, D.body);
    px(6, 18, 3, 1, D.dark); // claw feet
    px(11, 18, 3, 1, D.dark);
    if (f) {
      px(15, 14, 2, 1, D.body); // tail
      px(17, 12, 1, 2, D.body);
      px(17, 11, 1, 1, D.lite);
    } else {
      px(15, 15, 2, 1, D.body);
      px(17, 15, 1, 2, D.body);
      px(17, 17, 1, 1, D.lite);
    }
  }, 20);
}
export const demon: Sprite[] = [0, 1].map(makeDemon);

/** Spirit: 4 frames. Bobs up and down, wisps flicker. */
function makeSpirit(f: number): Sprite {
  const bob = [1, 0, 1, 2][f]!;
  return sprite((px) => {
    const y = (o: number): number => o + bob;
    px(7, y(0), 6, 2, P.spr1); // hood + body
    px(5, y(2), 10, 8, P.spr1);
    px(6, y(1), 3, 3, P.spr2); // sheen
    px(5, y(4), 2, 4, P.spr2);
    px(7, y(5), 2, 2, P.spr3); // hollow eyes
    px(12, y(5), 2, 2, P.spr3);
    px(9, y(9), 3, 1, P.spr3); // mouth
    if (f % 2) {
      px(4, y(10), 2, 4, P.spr1);
      px(8, y(10), 3, 3, P.spr1);
      px(13, y(10), 2, 4, P.spr1);
      px(5, y(15), 1, 1, P.spr1);
      px(10, y(14), 1, 1, P.spr1);
    } else {
      px(5, y(10), 2, 3, P.spr1);
      px(9, y(10), 2, 4, P.spr1);
      px(14, y(10), 2, 3, P.spr1);
      px(4, y(14), 1, 1, P.spr1);
      px(11, y(15), 1, 1, P.spr1);
      px(15, y(13), 1, 1, P.spr1);
    }
  }, 20);
}
export const spirit: Sprite[] = [0, 1, 2, 3].map(makeSpirit);

/** The alien: four facings x two walk frames, plus an idle blink. */
function makeAlien(face: Facing, stepFrame: number, blink = false): Sprite {
  return sprite((px) => {
    const legs = (l: number, r: number): void => {
      // l / r: 1 = that foot lifted
      px(7, 14, 2, 4 - l, A.skin);
      px(6, 18 - l, 3, 1, A.dark);
      px(11, 14, 2, 4 - r, A.skin);
      px(11, 18 - r, 3, 1, A.dark);
    };
    if (face === 'down' || face === 'up') {
      px(5, 0, 2, 2, A.bulb); // antenna bulbs
      px(13, 0, 2, 2, A.bulb);
      px(6, 2, 1, 2, A.dark); // stalks
      px(13, 2, 1, 2, A.dark);
      px(6, 3, 8, 1, A.skin); // domed head
      px(5, 4, 10, 2, A.skin);
      px(4, 6, 12, 4, A.skin);
      px(5, 10, 10, 1, A.skin);
      px(5, 4, 2, 2, A.lite); // sheen
      if (face === 'down') {
        if (blink) {
          px(6, 7, 3, 1, A.dark);
          px(11, 7, 3, 1, A.dark);
        } else {
          px(6, 6, 3, 3, A.eye); // big black eyes
          px(11, 6, 3, 3, A.eye);
          px(6, 6, 1, 1, A.glint);
          px(11, 6, 1, 1, A.glint);
        }
        px(9, 9, 2, 1, A.mouth);
      } else {
        px(7, 6, 6, 4, A.pack); // backpack (from behind)
        px(8, 7, 4, 1, A.pack2);
        px(9, 8, 2, 1, A.pack2);
      }
      px(7, 11, 6, 3, A.skin); // body + belly
      px(8, 11, 4, 2, A.lite);
      px(5, 11, 2, 3, A.skin); // arms
      px(13, 11, 2, 3, A.skin);
    } else {
      // right profile (left is mirrored)
      px(9, 0, 2, 2, A.bulb); // one antenna
      px(10, 2, 1, 2, A.dark);
      px(6, 3, 9, 2, A.skin);
      px(5, 5, 11, 5, A.skin);
      px(6, 10, 9, 1, A.skin);
      px(6, 5, 2, 2, A.lite);
      if (blink) px(11, 7, 3, 1, A.dark);
      else {
        px(11, 6, 3, 3, A.eye); // one big eye
        px(11, 6, 1, 1, A.glint);
      }
      px(14, 9, 1, 1, A.mouth);
      px(5, 11, 3, 3, A.pack); // pack on the back
      px(7, 11, 6, 3, A.skin);
      px(9, 11, 3, 2, A.lite);
      px(11, 11, 2, 3, A.skin); // near arm
    }
    legs(stepFrame ? 1 : 0, stepFrame ? 0 : 1);
  }, 20);
}

const right = [makeAlien('right', 0), makeAlien('right', 1)];
export const alien: Record<Facing, Sprite[]> & { blink: Sprite } = {
  down: [makeAlien('down', 0), makeAlien('down', 1)],
  up: [makeAlien('up', 0), makeAlien('up', 1)],
  right,
  left: right.map(mirror),
  blink: makeAlien('down', 0, true),
};

/** Alien death: shock, stagger, collapse, then the little soul departs. */
export const death: Sprite[] = [
  sprite((px) => {
    // shock: X eyes, antennae splayed
    px(3, 0, 2, 2, A.bulb);
    px(15, 0, 2, 2, A.bulb);
    px(5, 2, 1, 2, A.dark);
    px(14, 2, 1, 2, A.dark);
    px(6, 3, 8, 1, A.skin);
    px(5, 4, 10, 2, A.skin);
    px(4, 6, 12, 4, A.skin);
    px(5, 10, 10, 1, A.skin);
    for (const [x, y] of [
      [6, 6],
      [8, 6],
      [7, 7],
      [6, 8],
      [8, 8],
      [11, 6],
      [13, 6],
      [12, 7],
      [11, 8],
      [13, 8],
    ])
      px(x!, y!, 1, 1, A.eye);
    px(8, 9, 4, 1, A.mouth);
    px(7, 11, 6, 3, A.skin);
    px(4, 10, 2, 3, A.skin);
    px(14, 10, 2, 3, A.skin);
    px(7, 14, 2, 4, A.skin);
    px(11, 14, 2, 4, A.skin);
  }, 20),
  sprite((px) => {
    // stagger: sinking, first stars
    px(9, 2, 1, 1, A.bulb);
    px(13, 3, 1, 1, A.bulb);
    px(5, 6, 10, 1, A.skin);
    px(4, 7, 12, 4, A.skin);
    px(5, 11, 10, 1, A.skin);
    px(6, 8, 2, 2, A.dark);
    px(12, 8, 2, 2, A.dark);
    px(6, 12, 8, 3, A.skin);
    px(4, 15, 3, 3, A.skin);
    px(13, 15, 3, 3, A.skin);
    px(2, 3, 1, 1, '#ffd24a');
    px(16, 2, 1, 1, '#ffd24a');
  }, 20),
  sprite((px) => {
    // collapse: flattened, dizzy stars
    px(4, 13, 12, 3, A.skin);
    px(3, 16, 14, 2, A.skin);
    px(5, 14, 4, 1, A.lite);
    px(6, 14, 2, 1, A.dark);
    px(12, 14, 2, 1, A.dark);
    px(3, 8, 2, 2, '#ffd24a');
    px(15, 7, 2, 2, '#ffd24a');
    px(9, 5, 2, 2, '#ffd24a');
    px(4, 9, 1, 1, '#fff');
    px(16, 8, 1, 1, '#fff');
  }, 20),
  sprite((px) => {
    // a tiny soul floats away
    px(4, 16, 12, 2, A.dark);
    px(8, 3, 4, 4, '#d8f9ff');
    px(9, 2, 2, 1, '#d8f9ff');
    px(8, 7, 1, 2, '#d8f9ff');
    px(11, 7, 1, 2, '#d8f9ff');
    px(9, 4, 1, 1, '#1e6d86');
    px(11, 4, 1, 1, '#1e6d86');
    px(6, 10, 1, 1, '#d8f9ff');
    px(13, 9, 1, 1, '#d8f9ff');
  }, 20),
];

/** Shared head (right profile) for action poses. `lean` shifts the head forward. */
function profileHead(px: Parameters<Parameters<typeof sprite>[0]>[0], lean: number): void {
  px(9 + lean, 0, 2, 2, A.bulb);
  px(10 + lean, 2, 1, 2, A.dark);
  px(6 + lean, 3, 9, 2, A.skin);
  px(5 + lean, 5, 11, 5, A.skin);
  px(6 + lean, 10, 9, 1, A.skin);
  px(6 + lean, 5, 2, 2, A.lite);
  px(11 + lean, 6, 3, 3, A.eye);
  px(11 + lean, 6, 1, 1, A.glint);
  px(14 + lean, 9, 1, 1, A.mouth);
}

/** Pushing a rock (facing right): leaning in, arms out, feet braced. */
function makePush(f: number): Sprite {
  return sprite((px) => {
    profileHead(px, 1);
    px(4, 11, 3, 3, A.pack);
    px(6, 11, 7, 3, A.skin);
    px(8, 11, 3, 2, A.lite);
    px(13, 10, 4, 2, A.skin); // arms straight out
    px(16, 9, 2, 3, A.lite); // palms
    // braced legs, alternating
    px(5, 14, 2, 3 + f, A.skin);
    px(4, 17 + f, 3, 1, A.dark);
    px(10, 14, 2, 4 - f, A.skin);
    px(10, 18 - f, 3, 1, A.dark);
  }, 20);
}

/** Digging (facing right): arm swings up, then down into the dirt. */
function makeDig(f: number): Sprite {
  return sprite((px) => {
    profileHead(px, 0);
    px(5, 11, 3, 3, A.pack);
    px(7, 11, 6, 3, A.skin);
    px(9, 11, 3, 2, A.lite);
    if (f) {
      px(13, 12, 3, 2, A.skin); // arm down and forward
      px(16, 13, 2, 2, A.lite);
    } else {
      px(12, 8, 2, 3, A.skin); // arm raised
      px(13, 6, 2, 2, A.lite);
    }
    px(7, 14, 2, 4, A.skin);
    px(6, 18, 3, 1, A.dark);
    px(11, 14, 2, 4, A.skin);
    px(11, 18, 3, 1, A.dark);
  }, 20);
}

/** Celebrating (facing the player): arms up, big grin. */
function makeCheer(f: number): Sprite {
  return sprite((px) => {
    px(5, 0, 2, 2, A.bulb);
    px(13, 0, 2, 2, A.bulb);
    px(6, 2, 1, 2, A.dark);
    px(13, 2, 1, 2, A.dark);
    px(6, 3, 8, 1, A.skin);
    px(5, 4, 10, 2, A.skin);
    px(4, 6, 12, 4, A.skin);
    px(5, 10, 10, 1, A.skin);
    px(5, 4, 2, 2, A.lite);
    px(6, 6, 3, 2, A.eye); // happy squint
    px(11, 6, 3, 2, A.eye);
    px(6, 6, 3, 1, A.skin);
    px(11, 6, 3, 1, A.skin);
    px(8, 8, 4, 2, A.mouth); // open grin
    px(9, 9, 2, 1, '#ff7a8a');
    px(7, 11, 6, 3, A.skin);
    px(8, 11, 4, 2, A.lite);
    const up = f ? 1 : 0;
    px(3, 6 - up, 2, 5, A.skin); // arms up
    px(15, 6 - up, 2, 5, A.skin);
    px(3, 4 - up, 2, 2, A.lite);
    px(15, 4 - up, 2, 2, A.lite);
    px(7, 14, 2, 4, A.skin);
    px(6, 18, 3, 1, A.dark);
    px(11, 14, 2, 4, A.skin);
    px(11, 18, 3, 1, A.dark);
  }, 20);
}

const pushRight = [makePush(0), makePush(1)];
const digRight = [makeDig(0), makeDig(1)];

/** Action poses for the player. Left-facing frames are mirrored. */
export const alienAction = {
  push: { right: pushRight, left: pushRight.map(mirror) },
  dig: { right: digRight, left: digRight.map(mirror) },
  cheer: [makeCheer(0), makeCheer(1)],
};
