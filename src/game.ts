import {
  COLS,
  DEATH_MS,
  EXIT_MS,
  EXTRA_LIFE_EVERY,
  INTRO_MS,
  MSG_MS,
  ROWS,
  SCORE,
  SIM_MS,
  START_LIVES,
} from './core/constants';
import { randomSeed } from './core/rng';
import type { InputState } from './input/input';
import type { TickInput } from './play/input';
import { isReplayValid, ReplayCursor } from './play/replay';
import { LevelRun, type RunOutcome, type RunPresenter } from './play/run';
import type { Camera } from './render/camera';
import type { ClearOutcome, SaveStore } from './save/save';
import { secondsLeft } from './world/level';
import { parSeconds, starsFor, treasureTarget } from './world/stars';
import { LEVELS, levelHash, type LevelEntry } from './world/levels';
import type { FxKind, LevelDef, SfxName } from './world/types';

export type Screen =
  'menu' | 'editor' | 'play' | 'paused' | 'dying' | 'exiting' | 'cleared' | 'gameover' | 'won';
/** live: a normal game; replay: watching a recording; test: play-testing from the editor. */
export type Mode = 'live' | 'replay' | 'test';

export interface Effect {
  x: number;
  y: number;
  /** Clock time when the effect started. */
  t0: number;
  kind: FxKind;
}

export interface ClearReport {
  levelIndex: number;
  replay: boolean;
  /** Play-testing from the editor. */
  test: boolean;
  timeMs: number;
  collected: number;
  need: number;
  /** Points scored in the level, including the time bonus. */
  levelScore: number;
  timeBonus: number;
  /** Null for replays (nothing is saved). */
  saved: ClearOutcome | null;
  /** Stars earned on this clear (bitmask, see world/stars.ts). */
  stars: number;
  treasure: number;
  par: number;
}

/**
 * The session: which screen we're on, lives and score, the current level run, and the
 * fixed-timestep loop that feeds it input (live or from a replay).
 */
export class Game implements RunPresenter {
  screen: Screen = 'menu';
  mode: Mode = 'live';
  run: LevelRun;
  levelIndex = 0;
  /** A level being play-tested from the editor (not one of LEVELS). */
  private customLevel: LevelEntry | null = null;
  /** The level being edited, kept while play-testing so the editor can come back to it. */
  editorLevel: LevelDef | null = null;
  lives = START_LIVES;
  score = 0;
  /** Score and lives when the current level began, restored on retry. */
  private levelStartScore = 0;
  private levelStartLives = START_LIVES;
  /** Lives when the current attempt began; extra lives won in a failed attempt are lost. */
  private attemptStartLives = START_LIVES;

  message = '';
  private messageMs = 0;
  private screenMs = 0;
  deathReason = '';
  lastClear: ClearReport | null = null;

  mapView = false;
  lastStepT = -Infinity;
  /** When the current attempt started (for the opening transition). */
  attemptStartT = 0;
  /** When the current level started, if its title card should show (first attempt only). */
  levelIntroT = -Infinity;
  /** When the player reached the exit. */
  exitT = 0;
  /** Effects waiting for the renderer to pick up. */
  private fxQueue: Effect[] = [];

  /** Unsimulated time carried to the next frame. */
  private acc = 0;
  private replay: ReplayCursor | null = null;
  private menuT = 0;

  /** Called whenever the screen changes (menus listen to this). */
  onScreenChange: (screen: Screen) => void = () => {};
  /** Where sounds go (the audio layer listens to this); x, y is the cell, if any. */
  onSound: (name: SfxName, x?: number, y?: number) => void = () => {};

  constructor(
    private readonly input: InputState,
    readonly camera: Camera,
    readonly save: SaveStore,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.run = new LevelRun(LEVELS[0]!, 0);
  }

  get levels(): typeof LEVELS {
    return LEVELS;
  }

  /** The level currently loaded (a built-in one, or the one being play-tested). */
  get level(): LevelEntry {
    return this.customLevel ?? LEVELS[this.levelIndex]!;
  }

  /** Fraction of the way to the next simulation tick (for smooth rendering, Phase 2). */
  get alpha(): number {
    return this.acc / SIM_MS;
  }

  /** Milliseconds into the death animation. */
  get deathElapsed(): number {
    return this.screen === 'dying' ? DEATH_MS - this.screenMs : 0;
  }

  /** Effects raised since the last call (the renderer turns them into particles). */
  takeEffects(): Effect[] {
    const fx = this.fxQueue;
    this.fxQueue = [];
    return fx;
  }

  /** The clock the game uses (performance.now in the browser). */
  clock(): number {
    return this.now();
  }

  get secondsLeft(): number {
    return secondsLeft(this.run.world);
  }

  private setScreen(s: Screen): void {
    if (this.screen === s) return;
    this.screen = s;
    this.onScreenChange(s);
  }

  // ---------- starting and stopping ----------

  /** Start a new session at a level (fresh lives and score). */
  newGame(index = 0): void {
    this.mode = 'live';
    this.replay = null;
    this.customLevel = null;
    this.lives = START_LIVES;
    this.score = 0;
    this.startLevel(index);
  }

  private startLevel(index: number): void {
    this.levelIndex = index;
    this.levelStartScore = this.score;
    this.levelStartLives = this.lives;
    this.beginAttempt();
    this.levelIntroT = this.now();
    this.flash(this.level.def.intro, INTRO_MS);
  }

  private beginAttempt(): void {
    this.attemptStartLives = this.lives;
    this.run = new LevelRun(this.level, randomSeed(), this);
    this.resetView();
    this.input.takeFresh();
    this.input.takeAction();
    this.setScreen('play');
  }

  private resetView(): void {
    this.fxQueue = [];
    this.attemptStartT = this.now();
    this.levelIntroT = -Infinity;
    this.mapView = false;
    this.lastStepT = -Infinity;
    this.acc = 0;
    this.camera.snap(this.run.world.player.x, this.run.world.player.y);
  }

  /** Restart the current level (R). Costs no life; score goes back to the level's start. */
  restart(): void {
    if (this.mode === 'replay') return;
    if (this.screen !== 'play' && this.screen !== 'paused') return;
    this.score = this.levelStartScore;
    this.lives = this.attemptStartLives;
    this.beginAttempt();
    this.flash('RESTARTED');
  }

  /** Try the level again from the clear or game-over screen. */
  retryLevel(): void {
    this.lives = this.screen === 'gameover' ? START_LIVES : this.levelStartLives;
    this.score = this.levelStartScore;
    this.mode = 'live';
    this.startLevel(this.levelIndex);
  }

  nextLevel(): void {
    if (this.levelIndex + 1 >= LEVELS.length) {
      this.setScreen('won');
      return;
    }
    this.startLevel(this.levelIndex + 1);
  }

  /** Play back the saved best run of a level. Returns false if there isn't a valid one. */
  watchReplay(index: number): boolean {
    const level = LEVELS[index];
    const replay = level && this.save.record(level.id)?.replay;
    if (!level || !isReplayValid(replay, level)) return false;
    this.customLevel = null;
    this.mode = 'replay';
    this.levelIndex = index;
    this.replay = new ReplayCursor(replay);
    this.run = new LevelRun(level, replay.seed, this);
    this.resetView();
    this.message = '';
    this.setScreen('play');
    return true;
  }

  quitToMenu(): void {
    this.mode = 'live';
    this.replay = null;
    this.customLevel = null;
    this.message = '';
    this.run = new LevelRun(this.level, 0); // untouched level as a backdrop
    this.fxQueue = [];
    this.mapView = false;
    this.setScreen('menu');
  }

  /** Open the level editor (optionally on a level). */
  openEditor(def?: LevelDef): void {
    if (def) this.editorLevel = def;
    this.mode = 'live';
    this.replay = null;
    this.customLevel = null;
    this.message = '';
    this.mapView = false;
    this.setScreen('editor');
  }

  /** Play-test a level from the editor: unlimited lives, nothing saved. */
  playTest(def: LevelDef): void {
    this.editorLevel = def;
    this.customLevel = { id: 'editor-test', hash: levelHash(def), def, world: -1, indexInWorld: 0 };
    this.mode = 'test';
    this.replay = null;
    this.lives = START_LIVES;
    this.score = 0;
    this.levelIndex = 0;
    this.startLevel(0);
  }

  /** Restart a play-test from the cleared screen. */
  retryTest(): void {
    if (this.editorLevel) this.playTest(this.editorLevel);
  }

  togglePause(): void {
    if (this.screen === 'play') this.setScreen('paused');
    else if (this.screen === 'paused') this.setScreen('play');
  }

  toggleMap(): void {
    if (this.screen === 'play' && this.mode === 'live') this.mapView = !this.mapView;
  }

  // ---------- per-frame update ----------

  update(dtMs: number): void {
    if (this.screen === 'play') {
      this.acc += dtMs;
      while (this.acc >= SIM_MS && this.screen === 'play') {
        this.acc -= SIM_MS;
        this.tick();
      }
    } else {
      this.acc = 0;
    }

    if (this.screen === 'menu' || this.screen === 'editor') {
      // Attract mode: drift slowly over the level behind the menus.
      this.menuT += dtMs;
      const tx = COLS / 2 + Math.sin(this.menuT / 9000) * (COLS / 2 - 7);
      const ty = ROWS / 2 + Math.sin(this.menuT / 13000) * (ROWS / 2 - 4);
      this.camera.follow(tx, ty, dtMs, 0.02);
    } else {
      this.camera.follow(this.run.world.player.x, this.run.world.player.y, dtMs);
    }

    if (this.messageMs > 0) {
      this.messageMs -= dtMs;
      if (this.messageMs <= 0) this.message = '';
    }
    if (this.screen === 'dying' || this.screen === 'exiting') {
      this.screenMs -= dtMs;
      if (this.screenMs <= 0) {
        if (this.screen === 'dying') this.afterDeath();
        else this.setScreen('cleared');
      }
    }
  }

  private tick(): void {
    let input: TickInput;
    if (this.mode === 'replay') {
      const next = this.replay?.next();
      if (!next) return this.quitToMenu();
      input = next;
    } else {
      input = {
        dir: this.input.dirCode(),
        fresh: this.input.takeFresh(),
        map: this.mapView,
        action: this.input.takeAction(),
      };
    }
    this.run.step(input);
    if (this.mode === 'replay') this.mapView = this.run.mapView;
  }

  private afterDeath(): void {
    if (this.mode === 'replay') return this.quitToMenu();
    if (this.mode === 'test') {
      // Play-testing: no lives lost, just try again.
      this.beginAttempt();
      this.flash(`${this.deathReason.toUpperCase()} — TRY AGAIN`);
      return;
    }
    this.lives = this.attemptStartLives - 1;
    this.score = this.levelStartScore;
    if (this.lives <= 0) {
      this.lives = 0;
      this.setScreen('gameover');
      return;
    }
    this.beginAttempt();
    this.flash(`${this.deathReason.toUpperCase()} — TRY AGAIN`);
  }

  private addSessionScore(points: number): void {
    const before = this.score;
    this.score += points;
    const lifeGain =
      Math.floor(this.score / EXTRA_LIFE_EVERY) - Math.floor(before / EXTRA_LIFE_EVERY);
    if (lifeGain > 0) {
      this.lives += lifeGain;
      this.onSound('life');
      this.flash('EXTRA LIFE!');
    }
  }

  private levelCleared(): void {
    const run = this.run;
    const timeBonus = Math.ceil(secondsLeft(run.world)) * SCORE.timeBonusPerSecond;
    const levelScore = run.score + timeBonus;
    const timeMs = run.tick * SIM_MS;
    this.onSound('win');
    let saved: ClearOutcome | null = null;
    const def = run.level.def;
    const stars = starsFor(def, run.world.collected, timeMs);
    if (this.mode === 'live') {
      this.addSessionScore(timeBonus);
      saved = this.save.recordClear(run.level, {
        score: levelScore,
        timeMs,
        stars,
        replay: run.toReplay(),
      });
    }
    this.lastClear = {
      levelIndex: this.levelIndex,
      replay: this.mode === 'replay',
      test: this.mode === 'test',
      timeMs,
      collected: run.world.collected,
      need: run.world.need,
      levelScore,
      timeBonus,
      saved,
      stars,
      treasure: treasureTarget(def),
      par: parSeconds(def),
    };
    this.message = '';
    this.exitT = this.now();
    this.screenMs = EXIT_MS;
    this.setScreen('exiting');
  }

  // ---------- RunPresenter ----------

  sfx(name: SfxName, x?: number, y?: number): void {
    this.onSound(name, x, y);
  }

  flash(message: string, ms = MSG_MS): void {
    this.message = message;
    this.messageMs = ms;
  }

  shake(amount: number): void {
    this.camera.addShake(amount);
  }

  effect(x: number, y: number, kind: FxKind): void {
    this.fxQueue.push({ x, y, t0: this.now(), kind });
    if (this.fxQueue.length > 200) this.fxQueue.shift(); // nobody is drawing: don't grow forever
  }

  scored(points: number): void {
    if (this.mode !== 'replay') this.addSessionScore(points);
  }

  moved(): void {
    this.lastStepT = this.now();
  }

  ended(outcome: RunOutcome): void {
    this.mapView = false;
    if (outcome.kind === 'exited') return this.levelCleared();
    this.deathReason = outcome.reason;
    this.onSound('die');
    this.screenMs = DEATH_MS;
    this.setScreen('dying');
  }
}
