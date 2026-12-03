import type { Wave } from './instruments';
import { eighths } from './notation';

/**
 * All music is original and written for Rockfall. Each pattern is one token per sixteenth-note
 * step (see notation.ts); a pattern shorter than the song repeats to fill it.
 */
export interface Voice {
  wave: Wave;
  vol: number;
  /** Vibrato depth in cents on held notes. */
  vibrato?: number;
  /** Echo send level. */
  echo?: number;
}

export interface Song {
  id: string;
  title: string;
  bpm: number;
  bars: number;
  /** One chord symbol per bar (drives arpeggios, stabs, pads and the tension layer). */
  chords: string[];
  lead?: string;
  leadVoice?: Voice;
  /** A second melodic line (harmony or counter-melody). */
  counter?: string;
  counterVoice?: Voice;
  bass?: string;
  bassVoice?: Voice;
  drums?: string;
  /** Arpeggiate the bar's chord: every `rate` steps, `style` order, in `octave`. */
  arp?: { voice: Voice; rate: number; octave: number; style: 'up' | 'updown' | 'down' };
  /** Short off-beat chord stabs. */
  stab?: { voice: Voice; octave: number };
  /** Soft sustained chord per bar. */
  pad?: { voice: Voice; octave: number };
  /** Overall echo send for the song. */
  echo: number;
  loop: boolean;
}

const BEAT = 'k . h . s . h . k . h k s . h h';

// ---------------------------------------------------------------- title

const title: Song = {
  id: 'title',
  title: 'Rockfall',
  bpm: 112,
  bars: 8,
  chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'],
  lead: `
    E5 - - . G5 - - . C6 - - - B5 - G5 - | D5 - - . G5 - - . B5 - - - A5 - G5 - |
    C5 - - . E5 - - . A5 - - - G5 - E5 - | F5 - - - - - E5 - D5 - - - C5 - - - |
    G5 - - . C6 - - . E6 - - - D6 - C6 - | B5 - - . G5 - - . D6 - - - C6 - B5 - |
    A5 - - - C6 - - - A5 - - - F5 - - - | G5 - - - - - - - D5 - E5 - F5 - - -`,
  leadVoice: { wave: 'pulse25', vol: 0.05, vibrato: 14, echo: 0.3 },
  bass: [
    eighths('C2 C3 G2 C3 C2 C3 G2 C3'),
    eighths('G2 G2 D3 G2 G2 G2 D3 B2'),
    eighths('A2 A2 E3 A2 A2 A2 E3 A2'),
    eighths('F2 F2 C3 F2 F2 F2 C3 F2'),
    eighths('C2 C3 G2 C3 C2 C3 G2 C3'),
    eighths('G2 G2 D3 G2 G2 G2 D3 B2'),
    eighths('F2 F2 C3 F2 F2 F2 C3 A2'),
    eighths('G2 G2 D3 G2 G2 G2 B2 D3'),
  ].join(' | '),
  bassVoice: { wave: 'triangle', vol: 0.16 },
  drums: `${BEAT} | `.repeat(7) + 'k . h . s . h . k . s . s s s s',
  arp: { voice: { wave: 'pulse12', vol: 0.022 }, rate: 1, octave: 4, style: 'up' },
  echo: 0.22,
  loop: true,
};

// ---------------------------------------------------------------- topsoil

const digSite: Song = {
  id: 'topsoil',
  title: 'Dig Site',
  bpm: 112,
  bars: 8,
  chords: ['Am', 'C', 'F', 'E', 'F', 'G', 'Em', 'E7'],
  lead: `
    A4 . C5 . E5 . D5 C5 B4 - - - A4 - - - | G4 . C5 . E5 . G5 . E5 . D5 . C5 - - - |
    F4 . A4 . C5 . D5 . C5 . A4 . F4 - - - | E4 . G#4 . B4 . C5 B4 G#4 . E4 . . . . . |
    A4 - - . C5 - - . F5 - - - E5 - D5 - | D5 - - . B4 - - . G4 - - - A4 - B4 - |
    E5 - - . G5 - - . B5 - - - A5 - G5 - | B5 - - - G#5 - - - E5 - - - D5 - B4 -`,
  leadVoice: { wave: 'pulse50', vol: 0.042, vibrato: 10, echo: 0.2 },
  bass: [
    eighths('A2 A2 E3 A2 A2 A2 G2 A2'),
    eighths('C3 C3 G3 C3 C3 C3 G2 C3'),
    eighths('F2 F2 C3 F2 F2 F2 A2 F2'),
    eighths('E2 E2 B2 E2 E2 E2 B2 G2'),
    eighths('F2 F2 C3 F2 F2 C3 F2 C3'),
    eighths('G2 G2 D3 G2 G2 D3 G2 D3'),
    eighths('E2 E2 B2 E2 E2 B2 E2 B2'),
    eighths('E2 E2 B2 E2 G#2 G#2 B2 D3'),
  ].join(' | '),
  bassVoice: { wave: 'triangle', vol: 0.16 },
  drums: 'k . h . s . h . k . h . s . h h',
  arp: { voice: { wave: 'pulse12', vol: 0.018 }, rate: 2, octave: 4, style: 'updown' },
  echo: 0.2,
  loop: true,
};

// ---------------------------------------------------------------- clay

const clayPits: Song = {
  id: 'clay',
  title: 'Clay Pits',
  bpm: 118,
  bars: 8,
  chords: ['Dm7', 'G7', 'Dm7', 'Am7', 'Bbmaj7', 'C', 'Dm7', 'A7'],
  lead: `
    D5 . F5 . A5 - . G5 . F5 . D5 - . . . | . . B4 . D5 . F5 . E5 . D5 . B4 - - . |
    D5 . F5 . A5 - . C6 - . A5 . G5 - F5 . | E5 - - . C5 . A4 . G4 . A4 . . . . . |
    D5 - . F5 - . A5 - - . G5 . F5 . D5 . | E5 - . G5 - . C6 - - . B5 . G5 . E5 . |
    F5 - E5 - D5 - C5 - A4 - - . C5 . D5 . | C#5 - - - E5 - - - G5 - - - A5 - - -`,
  leadVoice: { wave: 'pulse25', vol: 0.05, vibrato: 8, echo: 0.25 },
  bass: `
    D2 . . D3 . D2 . . F2 . G2 . . A2 C3 . | G2 . . G3 . G2 . . B2 . D3 . . F3 D3 . |
    D2 . . D3 . D2 . . F2 . G2 . . A2 C3 . | A2 . . A3 . A2 . . C3 . D3 . . E3 G3 . |
    Bb2 . . Bb3 . Bb2 . . D3 . F3 . . A3 F3 . | C3 . . C4 . C3 . . E3 . G3 . . C4 G3 . |
    D2 . . D3 . D2 . . F2 . G2 . . A2 C3 . | A2 . . A3 . A2 . . C#3 . E3 . . G3 E3 .`,
  bassVoice: { wave: 'triangle', vol: 0.18 },
  drums: 'k . h k s . h . . k h . s . h h',
  stab: { voice: { wave: 'pulse12', vol: 0.02 }, octave: 4 },
  echo: 0.18,
  loop: true,
};

// ---------------------------------------------------------------- slate

const slateDeeps: Song = {
  id: 'slate',
  title: 'Slate Deeps',
  bpm: 92,
  bars: 8,
  chords: ['Em', 'Cmaj7', 'Am7', 'B7', 'Em', 'Cmaj7', 'G', 'D'],
  lead: `
    B4 - - - - - - - G4 - - - A4 - B4 - | E5 - - - - - - - D5 - - - B4 - - - |
    C5 - - - - - B4 - A4 - - - G4 - - - | F#4 - - - - - - - D#5 - - - - - - - |
    G5 - - - F#5 - E5 - B4 - - - - - - - | E5 - - - G5 - - - B5 - - - A5 - G5 - |
    B5 - - - A5 - G5 - D5 - - - - - E5 - | F#5 - - - - - - - - - - - . . . .`,
  leadVoice: { wave: 'pulse12', vol: 0.05, vibrato: 18, echo: 0.45 },
  bass: `
    E2 - - - - - - - E3 - - - B2 - - - | C2 - - - - - - - C3 - - - G2 - - - |
    A1 - - - - - - - A2 - - - E2 - - - | B1 - - - - - - - B2 - - - F#2 - - - |
    E2 - - - - - - - E3 - - - B2 - - - | C2 - - - - - - - C3 - - - G2 - - - |
    G1 - - - - - - - G2 - - - D2 - - - | D2 - - - - - - - D3 - - - A2 - - -`,
  bassVoice: { wave: 'triangle', vol: 0.2 },
  drums: 'k . . . . . . . s . . . . . h .',
  arp: { voice: { wave: 'pulse12', vol: 0.02, echo: 0.4 }, rate: 1, octave: 4, style: 'up' },
  echo: 0.35,
  loop: true,
};

// ---------------------------------------------------------------- crypt

const theCrypt: Song = {
  id: 'crypt',
  title: 'The Crypt',
  bpm: 90,
  bars: 8,
  chords: ['Am', 'Dm', 'E', 'Am', 'F', 'Dm', 'E', 'E7'],
  lead: `
    A4 . . C5 . . E5 . . G#5 - - A5 - - - | F5 - - E5 - - D5 - - C5 - - D5 - - - |
    B4 - - C5 - - B4 - - G#4 - - E4 - - - | A4 - - - - - - - . . . . . . . . |
    C5 . . F5 . . A5 . . G5 - - F5 - - - | D5 . . F5 . . A5 . . B5 - - A5 - - - |
    G#5 - - - E5 - - - D5 - - - B4 - - - | G#4 - - - B4 - - - D5 - - - E5 - - -`,
  leadVoice: { wave: 'pulse50', vol: 0.04, vibrato: 28, echo: 0.5 },
  bass: `
    A2 . . . E2 . . . A2 . . . E2 . . . | D2 . . . A2 . . . D2 . . . A2 . . . |
    E2 . . . B1 . . . E2 . . . B1 . . . | A2 . . . E2 . . . A2 . . . E2 . . . |
    F2 . . . C2 . . . F2 . . . C2 . . . | D2 . . . A2 . . . D2 . . . A2 . . . |
    E2 . . . B1 . . . E2 . . . B1 . . . | E2 . . . D2 . . . E2 . . . G#2 . . .`,
  bassVoice: { wave: 'triangle', vol: 0.2 },
  drums: 'k . . . . . h . s . . . . . h o',
  arp: { voice: { wave: 'pulse12', vol: 0.016, echo: 0.5 }, rate: 2, octave: 4, style: 'down' },
  pad: { voice: { wave: 'triangle', vol: 0.025 }, octave: 3 },
  echo: 0.4,
  loop: true,
};

// ---------------------------------------------------------------- magma

const magmaCore: Song = {
  id: 'magma',
  title: 'Magma Core',
  bpm: 136,
  bars: 8,
  chords: ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'E', 'C#'],
  lead: `
    F#5 . F#5 . A5 . F#5 . C#6 - . B5 . A5 - . | A5 . A5 . F#5 . D5 . E5 - . F#5 . E5 - . |
    E5 . E5 . C#5 . A4 . B4 - . C#5 . E5 - . | B4 - - - G#4 - - - E5 - - - B4 - - - |
    F#5 - E5 - F#5 - A5 - C#6 - - - A5 - - - | D6 - C#6 - B5 - A5 - F#5 - - - A5 - - - |
    G#5 - F#5 - E5 - F#5 - G#5 - - - B5 - - - | C#6 - - - - - - - G#5 - - - C#6 - - -`,
  leadVoice: { wave: 'pulse25', vol: 0.05, vibrato: 10, echo: 0.2 },
  counter: `
    . . . . A4 - - - . . . . C#5 - - - | . . . . F#4 - - - . . . . A4 - - - |
    . . . . C#4 - - - . . . . E4 - - - | . . . . E4 - - - . . . . G#4 - - - |
    A4 - - - - - - - C#5 - - - - - - - | F#4 - - - - - - - A4 - - - - - - - |
    B4 - - - - - - - G#4 - - - - - - - | E#4 - - - - - - - G#4 - - - - - - -`,
  counterVoice: { wave: 'pulse12', vol: 0.025 },
  bass: [
    eighths('F#2 F#3 F#2 F#3 F#2 F#3 E2 E3'),
    eighths('D2 D3 D2 D3 D2 D3 D2 D3'),
    eighths('A1 A2 A1 A2 A1 A2 A1 A2'),
    eighths('E2 E3 E2 E3 E2 E3 E2 E3'),
    eighths('F#2 F#3 F#2 F#3 F#2 F#3 E2 E3'),
    eighths('D2 D3 D2 D3 D2 D3 D2 D3'),
    eighths('E2 E3 E2 E3 E2 E3 E2 E3'),
    eighths('C#2 C#3 C#2 C#3 C#2 C#3 G#2 C#3'),
  ].join(' | '),
  bassVoice: { wave: 'triangle', vol: 0.18 },
  drums: 'k . h . s . h k k . h . s . h h | k . h . s . h k k . h . s t t t',
  echo: 0.15,
  loop: true,
};

// ---------------------------------------------------------------- stingers

const start: Song = {
  id: 'start',
  title: 'Ready',
  bpm: 150,
  bars: 1,
  chords: ['C'],
  lead: 'C5 E5 G5 C6 - - - - . . . . . . . .',
  leadVoice: { wave: 'pulse25', vol: 0.05, echo: 0.3 },
  bass: 'C3 - - - - - - - . . . . . . . .',
  bassVoice: { wave: 'triangle', vol: 0.15 },
  drums: 'k . . . . . . . . . . . . . . .',
  echo: 0.3,
  loop: false,
};

const clear: Song = {
  id: 'clear',
  title: 'Level Clear',
  bpm: 140,
  bars: 2,
  chords: ['C', 'C'],
  lead: 'G4 . G4 . G4 . C5 - - - - - E5 - G5 - | C6 - - - - - - - - - - - . . . .',
  leadVoice: { wave: 'pulse25', vol: 0.06, vibrato: 12, echo: 0.3 },
  counter: 'E4 . E4 . E4 . G4 - - - - - C5 - E5 - | G5 - - - - - - - - - - - . . . .',
  counterVoice: { wave: 'pulse12', vol: 0.03 },
  bass: 'C3 . C3 . C3 . E3 - - - - - G2 - - - | C3 - - - - - - - - - - - . . . .',
  bassVoice: { wave: 'triangle', vol: 0.16 },
  drums: 'k . k . k . s . . . . . s . s . | k . . . . . . . o . . . . . . .',
  echo: 0.3,
  loop: false,
};

const death: Song = {
  id: 'death',
  title: 'Ouch',
  bpm: 120,
  bars: 1,
  chords: ['E'],
  lead: 'E5 - D#5 - D5 - C#5 - C5 - - - - - - -',
  leadVoice: { wave: 'pulse50', vol: 0.045, vibrato: 30 },
  bass: 'E3 - - - D#3 - - - D3 - - - C#3 - - -',
  bassVoice: { wave: 'triangle', vol: 0.14 },
  echo: 0.2,
  loop: false,
};

const gameOver: Song = {
  id: 'gameover',
  title: 'Game Over',
  bpm: 80,
  bars: 2,
  chords: ['Am', 'Am'],
  lead: 'A4 - - - G4 - - - F4 - - - E4 - - - | E4 - - - - - - - . . . . . . . .',
  leadVoice: { wave: 'pulse25', vol: 0.05, vibrato: 20, echo: 0.4 },
  bass: 'A2 - - - - - - - D2 - - - - - - - | A1 - - - - - - - . . . . . . . .',
  bassVoice: { wave: 'triangle', vol: 0.16 },
  echo: 0.4,
  loop: false,
};

const victory: Song = {
  id: 'won',
  title: 'Victory',
  bpm: 132,
  bars: 4,
  chords: ['C', 'F', 'G', 'C'],
  lead: `
    C5 . E5 . G5 . C6 - - - B5 - C6 - - - | A5 . F5 . A5 . C6 - - - D6 - E6 - - - |
    D6 - C6 - B5 - G5 - A5 - B5 - C6 - - - | C6 - - - - - - - - - - - . . . .`,
  leadVoice: { wave: 'pulse25', vol: 0.055, vibrato: 12, echo: 0.3 },
  bass: [
    eighths('C3 C3 G2 C3 C3 C3 G2 C3'),
    eighths('F2 F2 C3 F2 F2 F2 C3 F2'),
    eighths('G2 G2 D3 G2 G2 G2 D3 G2'),
    'C3 - - - - - - - . . . . . . . .',
  ].join(' | '),
  bassVoice: { wave: 'triangle', vol: 0.16 },
  drums: `${BEAT} | ${BEAT} | k . h . s . h . k . s . s s s s | k . . . . . . . o . . . . . . .`,
  arp: { voice: { wave: 'pulse12', vol: 0.02 }, rate: 1, octave: 5, style: 'up' },
  echo: 0.25,
  loop: false,
};

/** Looping background tracks, by id (theme names plus "title"). */
export const SONGS: Record<string, Song> = {
  title,
  topsoil: digSite,
  clay: clayPits,
  slate: slateDeeps,
  crypt: theCrypt,
  magma: magmaCore,
};

/** One-shot stingers played over (or instead of) the music. */
export const STINGERS: Record<string, Song> = {
  start,
  clear,
  death,
  gameover: gameOver,
  won: victory,
};
