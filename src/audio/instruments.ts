/**
 * Chip-style voices. Each function schedules one sound at time `t` into `dest` and cleans up
 * after itself. Pulse waves at 12.5%, 25% and 50% duty give the classic console timbres.
 */

export type Wave = 'pulse12' | 'pulse25' | 'pulse50' | 'triangle' | 'sine' | 'sawtooth';

const pulseCache = new WeakMap<BaseAudioContext, Map<number, PeriodicWave>>();
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** A band-limited pulse wave with the given duty cycle, from its Fourier series. */
function pulseWave(ctx: BaseAudioContext, duty: number): PeriodicWave {
  let byDuty = pulseCache.get(ctx);
  if (!byDuty) pulseCache.set(ctx, (byDuty = new Map()));
  let w = byDuty.get(duty);
  if (!w) {
    const n = 48;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) {
      real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty) * Math.cos(k * Math.PI * duty);
      imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty) * Math.sin(k * Math.PI * duty);
    }
    w = ctx.createPeriodicWave(real, imag);
    byDuty.set(duty, w);
  }
  return w;
}

/** Half a second of white noise, shared per context. */
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const d = b.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0; // fixed noise, so renders are repeatable
      d[i] = (seed / 4294967296) * 2 - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

function setWave(ctx: BaseAudioContext, o: OscillatorNode, wave: Wave): void {
  if (wave === 'pulse12') o.setPeriodicWave(pulseWave(ctx, 0.125));
  else if (wave === 'pulse25') o.setPeriodicWave(pulseWave(ctx, 0.25));
  else if (wave === 'pulse50') o.setPeriodicWave(pulseWave(ctx, 0.5));
  else o.type = wave;
}

export interface ToneOptions {
  freq: number;
  t: number;
  /** Seconds the note is held before release. */
  dur: number;
  wave?: Wave;
  vol?: number;
  attack?: number;
  release?: number;
  /** Pitch change in Hz over the note (exponential). */
  slide?: number;
  /** Vibrato depth in cents, starting after `vibratoDelay` seconds. */
  vibrato?: number;
  vibratoDelay?: number;
  /** Extra destination (e.g. an echo send) and its level. */
  send?: AudioNode;
  sendLevel?: number;
}

export function tone(ctx: BaseAudioContext, dest: AudioNode, o: ToneOptions): void {
  const attack = o.attack ?? 0.004;
  const release = o.release ?? 0.06;
  const vol = o.vol ?? 0.1;
  const end = o.t + o.dur + release;
  const osc = ctx.createOscillator();
  setWave(ctx, osc, o.wave ?? 'pulse50');
  osc.frequency.setValueAtTime(o.freq, o.t);
  if (o.slide) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freq + o.slide), o.t + o.dur);
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, o.t);
  g.gain.exponentialRampToValueAtTime(vol, o.t + attack);
  g.gain.setValueAtTime(vol, o.t + Math.max(attack, o.dur));
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(g).connect(dest);
  if (o.send && o.sendLevel) {
    const s = ctx.createGain();
    s.gain.value = o.sendLevel;
    g.connect(s).connect(o.send);
  }
  if (o.vibrato && o.dur > (o.vibratoDelay ?? 0.15)) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.5;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, o.t);
    depth.gain.linearRampToValueAtTime(0, o.t + (o.vibratoDelay ?? 0.15));
    depth.gain.linearRampToValueAtTime(o.vibrato, o.t + (o.vibratoDelay ?? 0.15) + 0.2);
    lfo.connect(depth).connect(osc.detune);
    lfo.start(o.t);
    lfo.stop(end + 0.02);
  }
  osc.start(o.t);
  osc.stop(end + 0.02);
}

export interface NoiseOptions {
  t: number;
  dur: number;
  vol?: number;
  filter?: BiquadFilterType;
  freq?: number;
  q?: number;
  /** Filter frequency to sweep to over the duration. */
  sweepTo?: number;
}

export function noise(ctx: BaseAudioContext, dest: AudioNode, o: NoiseOptions): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.filter ?? 'highpass';
  f.frequency.setValueAtTime(o.freq ?? 1000, o.t);
  if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, o.t + o.dur);
  f.Q.value = o.q ?? 0.7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(o.vol ?? 0.1, o.t);
  g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.dur);
  src.connect(f).connect(g).connect(dest);
  src.start(o.t, Math.random() * 0.4);
  src.stop(o.t + o.dur + 0.02);
}

// ---------- drum kit ----------

export function kick(ctx: BaseAudioContext, dest: AudioNode, t: number, vol = 0.5): void {
  tone(ctx, dest, { freq: 150, slide: -105, t, dur: 0.09, wave: 'sine', vol, release: 0.06 });
  noise(ctx, dest, { t, dur: 0.02, vol: vol * 0.15, filter: 'lowpass', freq: 1200 });
}

export function snare(ctx: BaseAudioContext, dest: AudioNode, t: number, vol = 0.22): void {
  noise(ctx, dest, { t, dur: 0.14, vol, filter: 'bandpass', freq: 1800, q: 0.6 });
  tone(ctx, dest, { freq: 210, slide: -60, t, dur: 0.05, wave: 'triangle', vol: vol * 0.8 });
}

export function hat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  open = false,
  vol = 0.06,
): void {
  noise(ctx, dest, { t, dur: open ? 0.16 : 0.035, vol, filter: 'highpass', freq: 7000 });
}

export function tom(ctx: BaseAudioContext, dest: AudioNode, t: number, vol = 0.3): void {
  tone(ctx, dest, { freq: 220, slide: -110, t, dur: 0.12, wave: 'triangle', vol });
}
