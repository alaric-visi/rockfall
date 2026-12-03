import type { Mixer } from './engine';
import { hat, kick, noise, snare, tom, tone } from './instruments';
import {
  chordNotes,
  midiToHz,
  parseDrums,
  parsePattern,
  type DrumHit,
  type NoteEvent,
} from './notation';
import type { Song, Voice } from './songs';

export const STEPS_PER_BAR = 16;

/** A song with every pattern expanded to one entry per step, ready to schedule. */
export interface CompiledSong {
  song: Song;
  steps: number;
  lead: (NoteEvent | null)[];
  counter: (NoteEvent | null)[];
  bass: (NoteEvent | null)[];
  drums: DrumHit[][];
  /** Chord tones per bar. */
  chords: number[][];
  /** Root MIDI note per bar (octave 3), for the tension layer. */
  roots: number[];
}

function expandNotes(src: string | undefined, steps: number, what: string): (NoteEvent | null)[] {
  const out: (NoteEvent | null)[] = new Array(steps).fill(null);
  if (!src) return out;
  const p = parsePattern(src);
  if (!p.steps || steps % p.steps !== 0) {
    throw new Error(`${what}: ${p.steps} steps doesn't divide the song's ${steps}`);
  }
  for (let base = 0; base < steps; base += p.steps) {
    for (const e of p.events) out[base + e.step] = e;
  }
  return out;
}

export function compileSong(song: Song): CompiledSong {
  const steps = song.bars * STEPS_PER_BAR;
  if (song.chords.length !== song.bars) {
    throw new Error(`${song.id}: ${song.chords.length} chords for ${song.bars} bars`);
  }
  const drums: DrumHit[][] = Array.from({ length: steps }, () => []);
  if (song.drums) {
    const d = parseDrums(song.drums);
    if (!d.steps || steps % d.steps !== 0) {
      throw new Error(`${song.id} drums: ${d.steps} steps doesn't divide ${steps}`);
    }
    for (let i = 0; i < steps; i++) drums[i] = d.hits[i % d.steps]!;
  }
  return {
    song,
    steps,
    lead: expandNotes(song.lead, steps, `${song.id} lead`),
    counter: expandNotes(song.counter, steps, `${song.id} counter`),
    bass: expandNotes(song.bass, steps, `${song.id} bass`),
    drums,
    chords: song.chords.map((c) => chordNotes(c, 4)),
    roots: song.chords.map((c) => chordNotes(c, 3)[0]!),
  };
}

export interface Outputs {
  ctx: BaseAudioContext;
  /** Dry destination. */
  dry: AudioNode;
  /** Echo send destination. */
  echo: AudioNode;
}

/**
 * Schedule everything that happens on one step of a song at time `t`.
 * `tension` (0-1) mixes in a driving layer: hi-hats and a pulsing root note.
 */
export function scheduleStep(
  out: Outputs,
  cs: CompiledSong,
  step: number,
  t: number,
  stepDur: number,
  tension = 0,
): void {
  const { ctx, dry, echo } = out;
  const s = cs.song;
  const bar = Math.floor(step / STEPS_PER_BAR);
  const inBar = step % STEPS_PER_BAR;
  const chord = cs.chords[bar]!;

  // Pattern arrays hold each note at the step where it starts.
  const play = (e: NoteEvent | null, v: Voice | undefined, gate = 0.9): void => {
    if (!e || !v) return;
    tone(ctx, dry, {
      freq: midiToHz(e.midi),
      t,
      dur: Math.max(0.03, e.len * stepDur * gate),
      wave: v.wave,
      vol: v.vol,
      vibrato: v.vibrato,
      send: echo,
      sendLevel: v.echo ?? s.echo,
      release: 0.05,
    });
  };

  play(cs.lead[step]!, s.leadVoice);
  play(cs.counter[step]!, s.counterVoice);
  const b = cs.bass[step];
  if (b && s.bassVoice) {
    tone(ctx, dry, {
      freq: midiToHz(b.midi),
      t,
      dur: Math.max(0.04, b.len * stepDur * 0.85),
      wave: s.bassVoice.wave,
      vol: s.bassVoice.vol,
      release: 0.04,
    });
  }

  // Arpeggio.
  if (s.arp && inBar % s.arp.rate === 0) {
    const shift = (s.arp.octave - 4) * 12;
    const notes = chord.map((n) => n + shift);
    const order =
      s.arp.style === 'down'
        ? [...notes].reverse()
        : s.arp.style === 'updown'
          ? [...notes, ...notes.slice(1, -1).reverse()]
          : [...notes, notes[0]! + 12];
    const n = order[Math.floor(inBar / s.arp.rate) % order.length]!;
    tone(ctx, dry, {
      freq: midiToHz(n),
      t,
      dur: stepDur * s.arp.rate * 0.7,
      wave: s.arp.voice.wave,
      vol: s.arp.voice.vol,
      send: echo,
      sendLevel: s.arp.voice.echo ?? s.echo,
      release: 0.03,
    });
  }

  // Off-beat chord stabs.
  if (s.stab && inBar % 4 === 2) {
    for (const n of chord) {
      tone(ctx, dry, {
        freq: midiToHz(n + (s.stab.octave - 4) * 12),
        t,
        dur: stepDur * 0.6,
        wave: s.stab.voice.wave,
        vol: s.stab.voice.vol,
        release: 0.03,
      });
    }
  }

  // Sustained pad at the top of each bar.
  if (s.pad && inBar === 0) {
    for (const n of chord) {
      tone(ctx, dry, {
        freq: midiToHz(n + (s.pad.octave - 4) * 12),
        t,
        dur: stepDur * STEPS_PER_BAR * 0.95,
        wave: s.pad.voice.wave,
        vol: s.pad.voice.vol,
        attack: stepDur * 4,
        release: stepDur * 2,
        send: echo,
        sendLevel: 0.3,
      });
    }
  }

  // Drums.
  for (const hit of cs.drums[step]!) {
    if (hit === 'k') kick(ctx, dry, t, 0.45);
    else if (hit === 's') snare(ctx, dry, t, 0.2);
    else if (hit === 'h') hat(ctx, dry, t, false, 0.05);
    else if (hit === 'o') hat(ctx, dry, t, true, 0.05);
    else if (hit === 't') tom(ctx, dry, t, 0.25);
  }

  // Tension layer: sixteenth hats and a pulsing root, faded in by `tension`.
  if (tension > 0.02) {
    hat(ctx, dry, t, false, 0.03 * tension * (inBar % 2 ? 0.6 : 1));
    if (inBar % 2 === 0) {
      const root = cs.roots[bar]!;
      tone(ctx, dry, {
        freq: midiToHz(root + (inBar % 4 === 2 ? 12 : 0)),
        t,
        dur: stepDur * 0.7,
        wave: 'pulse12',
        vol: 0.03 * tension,
        release: 0.02,
      });
    }
    if (tension > 0.6 && inBar % 8 === 4) {
      noise(ctx, dry, {
        t,
        dur: stepDur * 2,
        vol: 0.02 * tension,
        filter: 'bandpass',
        freq: 3000,
        sweepTo: 9000,
      });
    }
  }
}

/** Seconds per sixteenth-note step at a tempo. */
export const stepSeconds = (bpm: number): number => 60 / bpm / 4;

interface Playing {
  cs: CompiledSong;
  bus: GainNode;
  echo: GainNode;
  step: number;
  nextT: number;
  stopped: boolean;
}

const LOOKAHEAD = 0.15;
const TICK_MS = 25;

/**
 * Plays songs into a mixer: one looping track at a time (with crossfades), one-shot stingers on
 * top (ducking the track), and a tension layer controlled from outside.
 */
export class MusicPlayer {
  private current: Playing | null = null;
  private readonly compiled = new Map<string, CompiledSong>();
  private tension = 0;
  private targetTension = 0;
  /** Speeds the track up (1 = normal). */
  tempo = 1;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly mixer: Mixer,
    private readonly songs: Record<string, Song>,
    private readonly stingers: Record<string, Song>,
  ) {}

  get playing(): string | null {
    return this.current && !this.current.stopped ? this.current.cs.song.id : null;
  }

  private compile(song: Song): CompiledSong {
    let cs = this.compiled.get(song.id);
    if (!cs) this.compiled.set(song.id, (cs = compileSong(song)));
    return cs;
  }

  private start(): void {
    if (!this.timer) this.timer = setInterval(() => this.pump(), TICK_MS);
  }

  /** A dry bus and a matching echo-send bus for one track, so fades apply to both. */
  private newBus(level: number): { bus: GainNode; echo: GainNode } {
    const { ctx } = this.mixer;
    const bus = ctx.createGain();
    bus.gain.value = level;
    bus.connect(this.mixer.musicIn);
    const echo = ctx.createGain();
    echo.gain.value = level;
    echo.connect(this.mixer.echoIn);
    return { bus, echo };
  }

  /** Apply the same gain automation to a track's dry and echo buses. */
  private automate(p: { bus: GainNode; echo: GainNode }, fn: (g: AudioParam) => void): void {
    fn(p.bus.gain);
    fn(p.echo.gain);
  }

  /** Switch to a looping track (crossfading), or keep going if it's already playing. */
  play(id: string, fade = 0.6): void {
    const song = this.songs[id];
    if (!song) return;
    if (this.playing === id) return;
    this.stop(fade);
    const { ctx } = this.mixer;
    const t = ctx.currentTime;
    const buses = this.newBus(0.0001);
    this.automate(buses, (g) => {
      g.setValueAtTime(0.0001, t);
      g.exponentialRampToValueAtTime(1, t + Math.max(0.05, fade));
    });
    this.current = {
      cs: this.compile(song),
      ...buses,
      step: 0,
      nextT: t + 0.06,
      stopped: false,
    };
    this.start();
  }

  /** Fade the current track out. */
  stop(fade = 0.5): void {
    const c = this.current;
    if (!c || c.stopped) return;
    c.stopped = true;
    const t = this.mixer.ctx.currentTime;
    this.automate(c, (g) => {
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(0.0001, g.value), t);
      g.exponentialRampToValueAtTime(0.0001, t + Math.max(0.03, fade));
    });
    setTimeout(
      () => {
        c.bus.disconnect();
        c.echo.disconnect();
      },
      (fade + 3) * 1000,
    );
  }

  /** Play a one-shot over the music, ducking it while the stinger sounds. */
  stinger(id: string, duck = 0.15): void {
    const song = this.stingers[id];
    if (!song) return;
    const { ctx } = this.mixer;
    const cs = this.compile(song);
    const { bus, echo } = this.newBus(1);
    const stepDur = stepSeconds(song.bpm);
    const t0 = ctx.currentTime + 0.03;
    for (let i = 0; i < cs.steps; i++) {
      scheduleStep({ ctx, dry: bus, echo }, cs, i, t0 + i * stepDur, stepDur);
    }
    const len = cs.steps * stepDur;
    const c = this.current;
    if (c && !c.stopped) {
      this.automate(c, (g) => {
        g.cancelScheduledValues(t0);
        g.setTargetAtTime(duck, t0, 0.03);
        g.setTargetAtTime(1, t0 + len, 0.3);
      });
    }
    setTimeout(
      () => {
        bus.disconnect();
        echo.disconnect();
      },
      (len + 4) * 1000,
    );
  }

  /** 0 = calm, 1 = full tension layer. Eases towards the target. */
  setTension(x: number): void {
    this.targetTension = Math.min(1, Math.max(0, x));
  }

  private pump(): void {
    const c = this.current;
    const ctx = this.mixer.ctx;
    if (ctx.state !== 'running') return;
    this.tension += (this.targetTension - this.tension) * 0.08;
    if (!c || c.stopped) return;
    const stepDur = stepSeconds(c.cs.song.bpm * this.tempo);
    // Resync after a backgrounded tab or suspended AudioContext instead of bursting caught-up steps.
    if (c.nextT < ctx.currentTime - 0.25) {
      c.nextT = ctx.currentTime + 0.04;
    }
    while (c.nextT < ctx.currentTime + LOOKAHEAD) {
      const t = Math.max(c.nextT, ctx.currentTime);
      scheduleStep({ ctx, dry: c.bus, echo: c.echo }, c.cs, c.step, t, stepDur, this.tension);
      c.nextT += stepDur;
      c.step++;
      if (c.step >= c.cs.steps) {
        if (!c.cs.song.loop) {
          c.stopped = true;
          return;
        }
        c.step = 0;
      }
    }
  }
}
