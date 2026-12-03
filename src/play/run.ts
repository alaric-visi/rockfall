import { BURROWER_EVERY, COLS, MOVE_TICKS, PHYS_TICKS, RULES_VERSION } from '../core/constants';
import { Rng } from '../core/rng';
import { DIRS } from '../core/tiles';
import { createWorld } from '../world/level';
import type { LevelEntry } from '../world/catalog';
import { physicsTick } from '../world/physics';
import { plantCharge, tryMove, updateSlide } from '../world/player';
import type {
  Facing,
  FxKind,
  MotionKind,
  MoveKind,
  SfxName,
  World,
  WorldHooks,
} from '../world/types';
import { InputRecorder, packInput, type TickInput } from './input';
import type { Replay } from './replay';

export type RunOutcome = { kind: 'died'; reason: string } | { kind: 'exited' };

/** Where a run sends things the player should see and hear. None of it affects the outcome. */
export interface RunPresenter {
  sfx(name: SfxName, x?: number, y?: number): void;
  flash(message: string, ms?: number): void;
  shake(amount: number): void;
  effect(x: number, y: number, kind: FxKind): void;
  scored(points: number): void;
  moved(): void;
  ended(outcome: RunOutcome): void;
}

export const SILENT_PRESENTER: RunPresenter = {
  sfx: () => {},
  flash: () => {},
  shake: () => {},
  effect: () => {},
  scored: () => {},
  moved: () => {},
  ended: () => {},
};

const FACINGS: readonly Facing[] = ['up', 'right', 'down', 'left'];

/** How many ticks each kind of move takes to animate (matches how often it can happen). */
const MOTION_TICKS: Record<MotionKind, number> = {
  fall: PHYS_TICKS,
  roll: PHYS_TICKS,
  spirit: PHYS_TICKS,
  monster: PHYS_TICKS * 2,
  push: MOVE_TICKS,
  burrower: PHYS_TICKS * BURROWER_EVERY,
  sentry: PHYS_TICKS,
};

/** A tile sliding from one cell to another, for the renderer to interpolate. */
export interface ActiveMotion {
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  kind: MotionKind;
  /** Tick on which the move happened. */
  start: number;
  /** Ticks the animation lasts. */
  ticks: number;
}

/** The player's most recent step. */
export interface PlayerMotion {
  fx: number;
  fy: number;
  start: number;
  kind: MoveKind;
}

/**
 * One attempt at one level: the world plus everything that decides how it plays out
 * (seeded randomness, movement cadence, the tick counter). Given the same level, seed and
 * per-tick inputs it always produces the same result, which is what makes replays work.
 */
export class LevelRun implements WorldHooks {
  world: World;
  recorder = new InputRecorder();
  private rng: Rng;

  /** Ticks simulated so far. */
  tick = 0;
  /** Points scored in this attempt (before the time bonus). */
  score = 0;
  outcome: RunOutcome | null = null;
  facing: Facing = 'down';
  /** The direction the player faces, as an index into DIRS (dynamite is planted that way). */
  facingDir = 2;
  walkPhase = 0;
  mapView = false;

  /** Tiles currently sliding between cells, keyed by destination cell (y * COLS + x). */
  readonly motions = new Map<number, ActiveMotion>();
  /** The player's last successful step. */
  playerMotion: PlayerMotion | null = null;

  private cooldown = 0;
  private prevDir = 0;

  constructor(
    readonly level: LevelEntry,
    readonly seed: number,
    private readonly presenter: RunPresenter = SILENT_PRESENTER,
  ) {
    this.world = createWorld(level.def);
    this.rng = new Rng(seed);
  }

  get ended(): boolean {
    return this.outcome !== null;
  }

  /** Advance one simulation tick with the given input. */
  step(input: TickInput): void {
    if (this.outcome) return;
    this.recorder.push(packInput(input));
    this.tick++;
    try {
      this.advance(input);
    } finally {
      this.collectMotions();
    }
  }

  private advance(input: TickInput): void {
    this.mapView = input.map;
    const w = this.world;

    w.ticksLeft--; // the clock never stops, even on the survey map
    if (w.ticksLeft <= 0) {
      this.die('Out of time');
      return;
    }
    if (input.map) {
      this.prevDir = input.dir;
      return;
    }

    if (this.tick % PHYS_TICKS === 0) {
      physicsTick(w, this);
      if (this.outcome) return;
    }

    if (input.action) plantCharge(w, this, this.facingDir);

    // On ice the player keeps sliding and ignores the controls until something stops them.
    const sliding = w.slide >= 0;
    const dirCode = sliding ? w.slide + 1 : input.dir;
    if (!sliding && (input.fresh || dirCode !== this.prevDir)) this.cooldown = 0;
    this.prevDir = input.dir;
    if (this.cooldown > 0) this.cooldown--;
    if (dirCode && this.cooldown === 0) {
      const d = dirCode - 1;
      const [dx, dy] = DIRS[d]!;
      this.facing = FACINGS[d]!; // turn even if blocked
      this.facingDir = d;
      const { x: fx, y: fy } = w.player;
      const kind = tryMove(w, this, dx, dy);
      if (this.outcome) return;
      updateSlide(w, kind, d);
      if (kind) {
        this.walkPhase ^= 1;
        // A teleport is instant: don't animate a slide across the map.
        const from = kind === 'teleport' ? w.player : { x: fx, y: fy };
        this.playerMotion = { fx: from.x, fy: from.y, start: this.tick, kind };
        this.presenter.moved();
      }
      this.cooldown = MOVE_TICKS;
    }
  }

  /**
   * An independent copy of this run in its current state (for the solver's look-ahead and
   * backtracking). The copy plays on identically given the same inputs.
   */
  clone(presenter: RunPresenter = SILENT_PRESENTER): LevelRun {
    const c = new LevelRun(this.level, this.seed, presenter);
    c.world = structuredClone(this.world);
    c.rng.state = this.rng.state;
    c.recorder = this.recorder.clone();
    c.tick = this.tick;
    c.score = this.score;
    c.outcome = this.outcome ? { ...this.outcome } : null;
    c.facing = this.facing;
    c.facingDir = this.facingDir;
    c.walkPhase = this.walkPhase;
    c.mapView = this.mapView;
    c.cooldown = this.cooldown;
    c.prevDir = this.prevDir;
    return c;
  }

  /** Move this tick's motions from the world's log into the active set; drop finished ones. */
  private collectMotions(): void {
    const log = this.world.motionLog;
    for (const m of log) {
      this.motions.delete(m.fy * COLS + m.fx); // the tile left that cell
      this.motions.set(m.ty * COLS + m.tx, { ...m, start: this.tick, ticks: MOTION_TICKS[m.kind] });
    }
    log.length = 0;
    for (const [k, m] of this.motions) if (this.tick - m.start >= m.ticks) this.motions.delete(k);
  }

  toReplay(): Replay {
    return {
      rules: RULES_VERSION,
      levelId: this.level.id,
      levelHash: this.level.hash,
      seed: this.seed,
      inputs: this.recorder.encode(),
      ticks: this.tick,
    };
  }

  // ---------- WorldHooks ----------

  sfx(name: SfxName, x?: number, y?: number): void {
    this.presenter.sfx(name, x, y);
  }
  flash(message: string, ms?: number): void {
    this.presenter.flash(message, ms);
  }
  shake(amount: number): void {
    this.presenter.shake(amount);
  }
  effect(x: number, y: number, kind: FxKind): void {
    this.presenter.effect(x, y, kind);
  }
  addScore(points: number): void {
    this.score += points;
    this.presenter.scored(points);
  }
  die(reason: string): void {
    if (this.outcome) return;
    this.outcome = { kind: 'died', reason };
    this.presenter.ended(this.outcome);
  }
  reachExit(): void {
    if (this.outcome) return;
    this.outcome = { kind: 'exited' };
    this.presenter.ended(this.outcome);
  }
  isPlaying(): boolean {
    return !this.outcome;
  }
  random(): number {
    return this.rng.next();
  }
}
