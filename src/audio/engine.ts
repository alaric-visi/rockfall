/**
 * The mixer: every sound goes through here.
 *
 *   music voices ─► musicIn ─┬────────────────► musicFilter ─► musicGain ─┐
 *                            └► echo (delay+fb) ─┘                        │
 *   sound effects ─► (per-sound pan/filter) ─► sfxGain ───────────────────┼─► master ─► compressor ─► out
 *   menu sounds ─────────────────────────────► uiGain ────────────────────┘
 *
 * The graph is built by `buildMixer`, which also works on an OfflineAudioContext so music can be
 * rendered and checked without speakers (see the tests).
 */

export interface Mixer {
  ctx: BaseAudioContext;
  /** Where music voices connect (dry). */
  musicIn: GainNode;
  /** Where music voices send their echo. */
  echoIn: GainNode;
  echoDelay: DelayNode;
  /** Low-pass used to muffle the music while paused or on the survey map. */
  musicFilter: BiquadFilterNode;
  /** Music volume (settings) — fades and ducking happen on musicIn. */
  musicGain: GainNode;
  sfx: GainNode;
  ui: GainNode;
  master: GainNode;
}

export function buildMixer(ctx: BaseAudioContext, out: AudioNode = ctx.destination): Mixer {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 10;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.2;
  compressor.connect(out);

  const master = ctx.createGain();
  master.connect(compressor);

  const musicGain = ctx.createGain();
  musicGain.connect(master);
  const musicFilter = ctx.createBiquadFilter();
  musicFilter.type = 'lowpass';
  musicFilter.frequency.value = 20000;
  musicFilter.Q.value = 0.5;
  musicFilter.connect(musicGain);
  const musicIn = ctx.createGain();
  musicIn.connect(musicFilter);

  // Echo: a damped feedback delay, a staple of chiptune mixes.
  const echoIn = ctx.createGain();
  const echoDelay = ctx.createDelay(1.5);
  echoDelay.delayTime.value = 0.3;
  const echoFeedback = ctx.createGain();
  echoFeedback.gain.value = 0.32;
  const echoTone = ctx.createBiquadFilter();
  echoTone.type = 'lowpass';
  echoTone.frequency.value = 2600;
  echoIn.connect(echoDelay);
  echoDelay.connect(echoTone);
  echoTone.connect(echoFeedback);
  echoFeedback.connect(echoDelay);
  echoTone.connect(musicFilter);

  const sfx = ctx.createGain();
  sfx.connect(master);
  const ui = ctx.createGain();
  ui.connect(master);

  return { ctx, musicIn, echoIn, echoDelay, musicFilter, musicGain, sfx, ui, master };
}

let mixer: Mixer | null = null;
const readyListeners: ((m: Mixer) => void)[] = [];

export interface AudioSettings {
  masterVolume: number;
  sfxOn: boolean;
  sfxVolume: number;
  musicOn: boolean;
  musicVolume: number;
}

let settings: AudioSettings = {
  masterVolume: 0.9,
  sfxOn: true,
  sfxVolume: 0.8,
  musicOn: true,
  musicVolume: 0.6,
};

/** The live mixer, or null until the player has interacted with the page. */
export const getMixer = (): Mixer | null => mixer;

/** Run `fn` once audio exists (immediately if it already does). */
export function onAudioReady(fn: (m: Mixer) => void): void {
  if (mixer) fn(mixer);
  else readyListeners.push(fn);
}

type AudioContextCtor = typeof AudioContext;

/** Browsers only allow audio after a user gesture, so call this from input handlers. */
export function ensureAudio(): Mixer | null {
  if (mixer) {
    const ctx = mixer.ctx as AudioContext;
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    return mixer;
  }
  try {
    const Ctor: AudioContextCtor | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor({ latencyHint: 'interactive' });
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    mixer = buildMixer(ctx);
    applyAudioSettings(settings);
    readyListeners.splice(0).forEach((fn) => fn(mixer!));
    return mixer;
  } catch {
    return null;
  }
}

/** Music sits a little under the effects at equal slider positions. */
const MUSIC_TRIM = 0.75;
const SFX_TRIM = 1.1;

export function applyAudioSettings(s: AudioSettings): void {
  settings = { ...s };
  if (!mixer) return;
  const masterTarget = s.masterVolume;
  const sfxTarget = s.sfxOn ? s.sfxVolume * SFX_TRIM : 0;
  const uiTarget = s.sfxOn ? s.sfxVolume * 0.7 : 0;
  const musicTarget = s.musicOn ? s.musicVolume * MUSIC_TRIM : 0;
  const ctx = mixer.ctx;
  if (ctx.state !== 'running') {
    mixer.master.gain.value = masterTarget;
    mixer.sfx.gain.value = sfxTarget;
    mixer.ui.gain.value = uiTarget;
    mixer.musicGain.gain.value = musicTarget;
    return;
  }
  const t = ctx.currentTime;
  mixer.master.gain.setTargetAtTime(masterTarget, t, 0.03);
  mixer.sfx.gain.setTargetAtTime(sfxTarget, t, 0.03);
  mixer.ui.gain.setTargetAtTime(uiTarget, t, 0.03);
  mixer.musicGain.gain.setTargetAtTime(musicTarget, t, 0.05);
}

export const audioSettings = (): AudioSettings => settings;

/** Muffle the music (pause menu, survey map) or restore it. */
export function setMusicMuffled(on: boolean): void {
  if (!mixer) return;
  const f = mixer.musicFilter.frequency;
  f.cancelScheduledValues(mixer.ctx.currentTime);
  f.setTargetAtTime(on ? 650 : 20000, mixer.ctx.currentTime, on ? 0.08 : 0.15);
}
