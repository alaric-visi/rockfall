/**
 * A tiny tracker notation for music, one token per sixteenth-note step:
 *   "A4"  play A in octave 4 (sharps "C#5", flats "Bb3")
 *   "-"   keep holding the previous note
 *   "."   silence
 * Bar lines "|" are ignored and only help readability. Drum tokens are letters:
 *   k kick, s snare, h closed hat, o open hat, t tom (combine: "kh"), "." nothing.
 */

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "A4" → 69 (MIDI). Returns NaN for anything that isn't a note. */
export function noteToMidi(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return NaN;
  const base = NOTE_INDEX[m[1]!]!;
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + base + acc;
}

export const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** A note event: starts at `step`, lasts `len` steps. */
export interface NoteEvent {
  step: number;
  midi: number;
  len: number;
}

export interface Pattern {
  steps: number;
  events: NoteEvent[];
}

const tokens = (src: string): string[] => src.split(/[\s|]+/).filter(Boolean);

export function parsePattern(src: string): Pattern {
  const toks = tokens(src);
  const events: NoteEvent[] = [];
  let open: NoteEvent | null = null;
  toks.forEach((tok, step) => {
    if (tok === '-') {
      if (open) open.len++;
      return;
    }
    open = null;
    if (tok === '.') return;
    const midi = noteToMidi(tok);
    if (Number.isNaN(midi)) throw new Error(`Unknown note "${tok}" at step ${step}`);
    open = { step, midi, len: 1 };
    events.push(open);
  });
  return { steps: toks.length, events };
}

export type DrumHit = 'k' | 's' | 'h' | 'o' | 't';

export function parseDrums(src: string): { steps: number; hits: DrumHit[][] } {
  const toks = tokens(src);
  const hits = toks.map((tok, step) => {
    if (tok === '.') return [];
    const letters = [...tok];
    for (const l of letters) {
      if (!'kshot'.includes(l)) throw new Error(`Unknown drum "${l}" at step ${step}`);
    }
    return letters as DrumHit[];
  });
  return { steps: toks.length, hits };
}

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  dim: [0, 3, 6],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
};

/** "Am7" → MIDI notes of the chord with its root in the given octave. */
export function chordNotes(symbol: string, octave = 4): number[] {
  const m = /^([A-G][#b]?)(.*)$/.exec(symbol);
  const intervals = m && QUALITIES[m[2]!];
  if (!m || !intervals) throw new Error(`Unknown chord "${symbol}"`);
  const root = noteToMidi(`${m[1]}${octave}`);
  return intervals.map((i) => root + i);
}

// ---------- composing helpers ----------

/** Eight notes per bar, each held for two steps: "A2 A2 E3 A2 ..." */
export const eighths = (notes: string): string =>
  tokens(notes)
    .map((n) => `${n} .`)
    .join(' ');

/** Repeat a pattern n times. */
export const rep = (pattern: string, n: number): string =>
  Array.from({ length: n }, () => pattern).join(' | ');
