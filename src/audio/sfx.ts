import type { SfxName } from '../world/types';
import { getMixer, type Mixer } from './engine';
import { noise, tone } from './instruments';
import { midiToHz } from './notation';
import { spatial } from './spatial';

export type UiSound = 'uiMove' | 'uiSelect' | 'uiBack';

/** Listener position in tiles (the player). */
const listener = { x: 0, y: 0 };
export function setListener(x: number, y: number): void {
  listener.x = x;
  listener.y = y;
}

/** Don't stack the same sound more than once per this many seconds. */
const THROTTLE_S = 0.035;
const lastPlayed = new Map<string, number>();

/** Consecutive diamonds climb a major scale. */
const GEM_LADDER = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
let gemCombo = 0;
let lastGemT = -10;

type Play = (ctx: BaseAudioContext, out: AudioNode, t: number) => void;

const jitter = (cents: number): number => Math.pow(2, ((Math.random() * 2 - 1) * cents) / 1200);

const SOUNDS: Record<SfxName, Play> = {
  step: (c, o, t) =>
    tone(c, o, { freq: 140 * jitter(60), t, dur: 0.02, wave: 'pulse25', vol: 0.025 }),
  dig: (c, o, t) => {
    noise(c, o, {
      t,
      dur: 0.07,
      vol: 0.09,
      filter: 'lowpass',
      freq: 900 * jitter(300),
      sweepTo: 300,
    });
    tone(c, o, { freq: 85 * jitter(100), t, dur: 0.04, wave: 'triangle', vol: 0.07 });
  },
  gem: (c, o, t) => {
    if (t - lastGemT > 1.4) gemCombo = 0;
    lastGemT = t;
    const shift = GEM_LADDER[Math.min(gemCombo++, GEM_LADDER.length - 1)]!;
    const base = 81 + shift; // A5 upwards
    tone(c, o, { freq: midiToHz(base), t, dur: 0.05, wave: 'pulse25', vol: 0.06 });
    tone(c, o, { freq: midiToHz(base + 7), t: t + 0.06, dur: 0.08, wave: 'pulse25', vol: 0.05 });
    tone(c, o, { freq: midiToHz(base + 19), t: t + 0.06, dur: 0.1, wave: 'triangle', vol: 0.03 });
  },
  push: (c, o, t) => {
    noise(c, o, { t, dur: 0.12, vol: 0.07, filter: 'lowpass', freq: 500, sweepTo: 200 });
    tone(c, o, { freq: 70, t, dur: 0.08, wave: 'sawtooth', vol: 0.03 });
  },
  roll: (c, o, t) => noise(c, o, { t, dur: 0.14, vol: 0.05, filter: 'bandpass', freq: 380, q: 2 }),
  thud: (c, o, t) => {
    tone(c, o, { freq: 95 * jitter(80), slide: -50, t, dur: 0.09, wave: 'sine', vol: 0.32 });
    noise(c, o, { t, dur: 0.1, vol: 0.09, filter: 'lowpass', freq: 600 });
  },
  heavyThud: (c, o, t) => {
    tone(c, o, { freq: 60, slide: -30, t, dur: 0.2, wave: 'sine', vol: 0.42 });
    noise(c, o, { t, dur: 0.22, vol: 0.12, filter: 'lowpass', freq: 300 });
  },
  shatter: (c, o, t) => {
    noise(c, o, { t, dur: 0.18, vol: 0.12, filter: 'highpass', freq: 3000 });
    for (let i = 0; i < 4; i++) {
      tone(c, o, {
        freq: 1800 + Math.random() * 1600,
        t: t + i * 0.025,
        dur: 0.03,
        wave: 'triangle',
        vol: 0.04,
      });
    }
  },
  key: (c, o, t) =>
    [76, 83, 88, 95].forEach((m, i) =>
      tone(c, o, { freq: midiToHz(m), t: t + i * 0.065, dur: 0.07, wave: 'pulse25', vol: 0.05 }),
    ),
  crack: (c, o, t) => {
    noise(c, o, { t, dur: 0.06, vol: 0.08, filter: 'bandpass', freq: 2200, q: 3 });
    tone(c, o, { freq: 300, slide: -180, t, dur: 0.08, wave: 'sawtooth', vol: 0.03 });
  },
  hatch: (c, o, t) => {
    tone(c, o, {
      freq: 120,
      slide: 260,
      t,
      dur: 0.22,
      wave: 'sawtooth',
      vol: 0.06,
      vibrato: 60,
      vibratoDelay: 0,
    });
    noise(c, o, { t, dur: 0.15, vol: 0.06, filter: 'bandpass', freq: 1200 });
  },
  eat: (c, o, t) => {
    tone(c, o, { freq: 420, slide: -300, t, dur: 0.12, wave: 'pulse25', vol: 0.06 });
    tone(c, o, { freq: 300, slide: -220, t: t + 0.1, dur: 0.1, wave: 'pulse25', vol: 0.05 });
  },
  cage: (c, o, t) =>
    [72, 79, 84, 88].forEach((m, i) =>
      tone(c, o, {
        freq: midiToHz(m),
        t: t + i * 0.07,
        dur: 0.12,
        wave: 'triangle',
        vol: 0.07,
        vibrato: 15,
      }),
    ),
  open: (c, o, t) =>
    [67, 72, 76, 79, 84].forEach((m, i) =>
      tone(c, o, { freq: midiToHz(m), t: t + i * 0.08, dur: 0.14, wave: 'pulse12', vol: 0.06 }),
    ),
  die: (c, o, t) => {
    tone(c, o, { freq: 520, slide: -440, t, dur: 0.35, wave: 'sawtooth', vol: 0.07 });
    noise(c, o, { t, dur: 0.3, vol: 0.08, filter: 'lowpass', freq: 1200, sweepTo: 200 });
  },
  life: (c, o, t) =>
    [72, 76, 79, 84, 88].forEach((m, i) =>
      tone(c, o, { freq: midiToHz(m), t: t + i * 0.06, dur: 0.07, wave: 'pulse25', vol: 0.055 }),
    ),
  win: () => {}, // handled as a music stinger
  teleport: (c, o, t) => {
    tone(c, o, {
      freq: 300,
      slide: 1500,
      t,
      dur: 0.18,
      wave: 'sine',
      vol: 0.08,
      vibrato: 80,
      vibratoDelay: 0,
    });
    tone(c, o, { freq: 1800, slide: -1400, t: t + 0.12, dur: 0.16, wave: 'pulse12', vol: 0.04 });
  },
  door: (c, o, t) => {
    noise(c, o, { t, dur: 0.25, vol: 0.07, filter: 'bandpass', freq: 700, q: 4, sweepTo: 300 });
    tone(c, o, { freq: 220, slide: 110, t, dur: 0.12, wave: 'pulse25', vol: 0.05 });
    tone(c, o, { freq: 330, t: t + 0.12, dur: 0.1, wave: 'pulse25', vol: 0.05 });
  },
  locked: (c, o, t) => {
    tone(c, o, { freq: 150, t, dur: 0.06, wave: 'pulse50', vol: 0.06 });
    tone(c, o, { freq: 140, t: t + 0.08, dur: 0.08, wave: 'pulse50', vol: 0.06 });
  },
  pickup: (c, o, t) =>
    [60, 67, 72].forEach((m, i) =>
      tone(c, o, { freq: midiToHz(m), t: t + i * 0.05, dur: 0.05, wave: 'pulse50', vol: 0.05 }),
    ),
  fuse: (c, o, t) => noise(c, o, { t, dur: 0.6, vol: 0.05, filter: 'highpass', freq: 5000 }),
  explode: (c, o, t) => {
    tone(c, o, { freq: 90, slide: -60, t, dur: 0.35, wave: 'sine', vol: 0.5 });
    noise(c, o, { t, dur: 0.9, vol: 0.32, filter: 'lowpass', freq: 3000, sweepTo: 120 });
    noise(c, o, { t, dur: 0.15, vol: 0.15, filter: 'highpass', freq: 2000 });
  },
  time: (c, o, t) =>
    [84, 79, 88, 91].forEach((m, i) =>
      tone(c, o, { freq: midiToHz(m), t: t + i * 0.06, dur: 0.09, wave: 'triangle', vol: 0.07 }),
    ),
  grind: (c, o, t) => {
    noise(c, o, { t, dur: 0.22, vol: 0.08, filter: 'bandpass', freq: 260, q: 1.5 });
    tone(c, o, { freq: 55, t, dur: 0.18, wave: 'sawtooth', vol: 0.04 });
  },
  burrow: (c, o, t) =>
    noise(c, o, { t, dur: 0.12, vol: 0.06, filter: 'lowpass', freq: 600, sweepTo: 250 }),
  transform: (c, o, t) => {
    for (let i = 0; i < 6; i++) {
      tone(c, o, {
        freq: midiToHz(72 + i * 4),
        t: t + i * 0.05,
        dur: 0.08,
        wave: 'pulse12',
        vol: 0.05,
      });
    }
    noise(c, o, { t, dur: 0.4, vol: 0.05, filter: 'highpass', freq: 4000 });
  },
  bump: (c, o, t) => tone(c, o, { freq: 110, t, dur: 0.03, wave: 'triangle', vol: 0.06 }),
};

const UI: Record<UiSound, Play> = {
  uiMove: (c, o, t) => tone(c, o, { freq: 880, t, dur: 0.015, wave: 'pulse12', vol: 0.04 }),
  uiSelect: (c, o, t) => {
    tone(c, o, { freq: 660, t, dur: 0.03, wave: 'pulse25', vol: 0.05 });
    tone(c, o, { freq: 990, t: t + 0.04, dur: 0.05, wave: 'pulse25', vol: 0.05 });
  },
  uiBack: (c, o, t) => {
    tone(c, o, { freq: 660, t, dur: 0.03, wave: 'pulse25', vol: 0.045 });
    tone(c, o, { freq: 440, t: t + 0.04, dur: 0.05, wave: 'pulse25', vol: 0.045 });
  },
};

function throttled(name: string, t: number): boolean {
  const last = lastPlayed.get(name) ?? -1;
  if (t - last < THROTTLE_S) return true;
  lastPlayed.set(name, t);
  return false;
}

/** A per-sound chain: gain → low-pass → stereo pan → effects bus. */
function chain(m: Mixer, gain: number, pan: number, cutoff: number): AudioNode {
  const ctx = m.ctx;
  const g = ctx.createGain();
  g.gain.value = gain;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  g.connect(f);
  let last: AudioNode = f;
  if (pan !== 0 && 'createStereoPanner' in ctx) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    f.connect(p);
    last = p;
  }
  last.connect(m.sfx);
  setTimeout(() => last.disconnect(), 2000);
  return g;
}

/** Play a game sound, positioned relative to the listener if a cell is given. */
export function playSfx(name: SfxName, x?: number, y?: number): void {
  const m = getMixer();
  if (!m) return;
  const t = m.ctx.currentTime;
  if (throttled(name, t)) return;
  const s = x === undefined || y === undefined ? null : spatial(x - listener.x, y - listener.y);
  if (s && s.gain < 0.04) return;
  const out = s ? chain(m, s.gain, s.pan, s.cutoff) : m.sfx;
  SOUNDS[name](m.ctx, out, t);
}

export function playUi(name: UiSound): void {
  const m = getMixer();
  if (!m) return;
  const t = m.ctx.currentTime;
  if (throttled(name, t)) return;
  UI[name](m.ctx, m.ui, t);
}
