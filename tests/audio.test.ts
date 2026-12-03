import { describe, expect, it } from 'vitest';
import { LOW_TIME } from '../src/core/constants';
import { THEMES } from '../src/core/themes';
import { decideMusic, DANGER_RADIUS, type MusicSnapshot } from '../src/audio/director';
import {
  chordNotes,
  eighths,
  midiToHz,
  noteToMidi,
  parseDrums,
  parsePattern,
} from '../src/audio/notation';
import { compileSong, STEPS_PER_BAR } from '../src/audio/sequencer';
import { SONGS, STINGERS } from '../src/audio/songs';
import { spatial } from '../src/audio/spatial';

describe('notation', () => {
  it('reads note names', () => {
    expect(noteToMidi('A4')).toBe(69);
    expect(noteToMidi('C4')).toBe(60);
    expect(noteToMidi('C#5')).toBe(73);
    expect(noteToMidi('Bb3')).toBe(58);
    expect(noteToMidi('E#4')).toBe(65);
    expect(noteToMidi('X9')).toBeNaN();
    expect(midiToHz(69)).toBeCloseTo(440);
  });

  it('turns holds and rests into note lengths', () => {
    const p = parsePattern('A4 - - . C5 | - . E5');
    expect(p.steps).toBe(8);
    expect(p.events).toEqual([
      { step: 0, midi: 69, len: 3 },
      { step: 4, midi: 72, len: 2 },
      { step: 7, midi: 76, len: 1 },
    ]);
    expect(() => parsePattern('A4 H2')).toThrow(/Unknown note "H2"/);
  });

  it('reads drums and chords', () => {
    expect(parseDrums('k . kh s').hits).toEqual([['k'], [], ['k', 'h'], ['s']]);
    expect(() => parseDrums('k x')).toThrow();
    expect(chordNotes('Am', 4)).toEqual([69, 72, 76]);
    expect(chordNotes('G7', 3)).toEqual([55, 59, 62, 65]);
    expect(() => chordNotes('Hm')).toThrow();
  });

  it('eighths helper spaces notes two steps apart', () => {
    expect(eighths('A2 E3')).toBe('A2 . E3 .');
  });
});

describe('songs', () => {
  const all = [...Object.values(SONGS), ...Object.values(STINGERS)];

  it.each(all.map((s) => [s.id, s] as const))('%s compiles with whole bars', (_, song) => {
    const cs = compileSong(song);
    expect(cs.steps).toBe(song.bars * STEPS_PER_BAR);
    for (const src of [song.lead, song.counter, song.bass]) {
      if (src) expect(parsePattern(src).steps % STEPS_PER_BAR).toBe(0);
    }
    if (song.drums) expect(parseDrums(song.drums).steps % STEPS_PER_BAR).toBe(0);
    const notes = [...cs.lead, ...cs.counter, ...cs.bass].filter((e) => e).map((e) => e!.midi);
    for (const m of notes) {
      expect(m).toBeGreaterThanOrEqual(28); // E1
      expect(m).toBeLessThanOrEqual(100); // E7
    }
  });

  it('every theme has its own looping track, and there is a title track', () => {
    for (const name of Object.keys(THEMES)) expect(SONGS[name]?.loop).toBe(true);
    expect(SONGS.title?.loop).toBe(true);
  });

  it('stingers play once', () => {
    for (const s of Object.values(STINGERS)) expect(s.loop).toBe(false);
  });
});

describe('spatial sound', () => {
  it('is full volume and centred at the listener', () => {
    expect(spatial(0, 0)).toEqual({ gain: 1, pan: 0, cutoff: 18000 });
  });

  it('gets quieter and duller with distance, and pans to the side', () => {
    const near = spatial(3, 0);
    const far = spatial(12, 0);
    expect(far.gain).toBeLessThan(near.gain);
    expect(far.cutoff).toBeLessThan(near.cutoff);
    expect(spatial(-6, 0).pan).toBeLessThan(0);
    expect(spatial(6, 0).pan).toBeGreaterThan(0);
    expect(spatial(7, 0).gain).toBeCloseTo(0.5);
  });

  it('is silent beyond the maximum distance', () => {
    expect(spatial(30, 0).gain).toBe(0);
  });
});

describe('music direction', () => {
  const base: MusicSnapshot = {
    screen: 'play',
    theme: 'crypt',
    secondsLeft: 200,
    mapView: false,
    dangerDistance: Infinity,
  };

  it('plays the title on the menu and the theme track in a level', () => {
    expect(decideMusic({ ...base, screen: 'menu' }).song).toBe('title');
    expect(decideMusic(base).song).toBe('crypt');
    expect(decideMusic({ ...base, theme: undefined }).song).toBe('topsoil');
    expect(decideMusic({ ...base, theme: 'nonsense' }).song).toBe('topsoil');
  });

  it('goes quiet for deaths, clears and game over', () => {
    for (const screen of ['dying', 'exiting', 'cleared', 'gameover', 'won'] as const) {
      expect(decideMusic({ ...base, screen }).song).toBeNull();
    }
  });

  it('muffles while paused or on the survey map', () => {
    expect(decideMusic({ ...base, screen: 'paused' }).muffled).toBe(true);
    expect(decideMusic({ ...base, mapView: true }).muffled).toBe(true);
    expect(decideMusic(base).muffled).toBe(false);
  });

  it('builds tension as time runs out or danger approaches', () => {
    expect(decideMusic(base).tension).toBe(0);
    const late = decideMusic({ ...base, secondsLeft: LOW_TIME - 1 });
    expect(late.tension).toBe(1);
    expect(late.tempo).toBeGreaterThan(1);
    const near = decideMusic({ ...base, dangerDistance: 2 }).tension;
    const far = decideMusic({ ...base, dangerDistance: DANGER_RADIUS - 1 }).tension;
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
  });
});
