import { LOW_TIME } from '../core/constants';
import type { Game, Screen } from '../game';
import type { SfxName } from '../world/types';
import { onAudioReady, setMusicMuffled } from './engine';
import { MusicPlayer } from './sequencer';
import { playSfx, setListener } from './sfx';
import { SONGS, STINGERS } from './songs';

export interface MusicSnapshot {
  screen: Screen;
  theme: string | undefined;
  secondsLeft: number;
  mapView: boolean;
  /** Tiles to the nearest demon or spirit (Infinity if none). */
  dangerDistance: number;
}

export interface MusicDecision {
  /** Looping track to play, or null for silence. */
  song: string | null;
  /** 0-1 intensity of the tension layer. */
  tension: number;
  /** Tempo multiplier. */
  tempo: number;
  /** Low-pass the music (paused, survey map). */
  muffled: boolean;
}

/** Danger starts to raise the tension within this many tiles. */
export const DANGER_RADIUS = 7;

/** What the music should be doing for a given game state. Pure, so it's unit-tested. */
export function decideMusic(s: MusicSnapshot): MusicDecision {
  const inLevel = s.screen === 'play' || s.screen === 'paused';
  const song =
    s.screen === 'menu' || s.screen === 'editor'
      ? 'title'
      : inLevel
        ? SONGS[s.theme ?? '']
          ? s.theme!
          : 'topsoil'
        : null;
  let tension = 0;
  let tempo = 1;
  if (inLevel) {
    if (s.secondsLeft < LOW_TIME) {
      tension = 1;
      tempo = 1.2;
    }
    if (s.dangerDistance < DANGER_RADIUS) {
      tension = Math.max(tension, 0.75 * (1 - s.dangerDistance / DANGER_RADIUS));
    }
  }
  return { song, tension, tempo, muffled: s.screen === 'paused' || (inLevel && s.mapView) };
}

/**
 * Connects the game to the audio: plays its sounds (positioned around the player) and keeps the
 * music in step with what's happening.
 */
export class AudioDirector {
  private music: MusicPlayer | null = null;
  private lastScreen: Screen | null = null;
  private lastIntroT = -Infinity;
  private muffled = false;

  constructor(private readonly game: Game) {
    game.onSound = (name, x, y) => this.sound(name, x, y);
    onAudioReady((m) => {
      this.music = new MusicPlayer(m, SONGS, STINGERS);
    });
  }

  /** For debugging: the looping track currently playing. */
  get nowPlaying(): string | null {
    return this.music?.playing ?? null;
  }

  private sound(name: SfxName, x?: number, y?: number): void {
    if (name === 'win') return this.music?.stinger('clear', 0.05);
    playSfx(name, x, y);
    if (name === 'die') this.music?.stinger('death', 0.05);
  }

  private dangerDistance(): number {
    const w = this.game.run.world;
    let best = Infinity;
    for (const e of [...w.monsters, ...w.spirits]) {
      best = Math.min(best, Math.abs(e.x - w.player.x) + Math.abs(e.y - w.player.y));
    }
    return best;
  }

  update(): void {
    const g = this.game;
    const p = g.run.world.player;
    setListener(p.x, p.y);
    const music = this.music;
    if (!music) return;

    const d = decideMusic({
      screen: g.screen,
      theme: g.run.world.theme,
      secondsLeft: g.secondsLeft,
      mapView: g.mapView,
      dangerDistance: this.dangerDistance(),
    });

    if (d.song) music.play(d.song, g.screen === 'menu' ? 1.2 : 0.4);
    else music.stop(g.screen === 'dying' ? 0.12 : 0.6);
    music.setTension(d.tension);
    music.tempo = d.tempo;
    if (d.muffled !== this.muffled) {
      this.muffled = d.muffled;
      setMusicMuffled(d.muffled);
    }

    // Stingers on screen changes and level starts.
    if (g.screen !== this.lastScreen) {
      if (g.screen === 'gameover') music.stinger('gameover', 0);
      if (g.screen === 'won') music.stinger('won', 0);
      this.lastScreen = g.screen;
    }
    if (g.levelIntroT !== this.lastIntroT) {
      this.lastIntroT = g.levelIntroT;
      if (g.screen === 'play' && g.mode !== 'replay') music.stinger('start', 0.3);
    }
  }
}
