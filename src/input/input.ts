export type Direction = 'left' | 'right' | 'up' | 'down';

/** Direction to the TickInput code: 1 + index into DIRS (up, right, down, left). */
const CODE: Record<Direction, number> = { up: 1, right: 2, down: 3, left: 4 };
/** When several directions are held, the first in this list wins. */
const PRIORITY: readonly Direction[] = ['left', 'right', 'up', 'down'];

/** Which movement directions are held, from any input device. */
export class InputState {
  private readonly held: Record<Direction, boolean> = {
    left: false,
    right: false,
    up: false,
    down: false,
  };
  private fresh = false;
  private action = false;
  /** A direction pressed since the last tick, kept even if already released (quick taps). */
  private tapped: Direction | null = null;

  /** The action button (Space): lights dynamite. Counted once per press. */
  pressAction(): void {
    this.action = true;
  }

  /** True once after each action press. */
  takeAction(): boolean {
    const a = this.action;
    this.action = false;
    return a;
  }

  /** Ignores repeats while already held, so OS key-repeat doesn't count as a new press. */
  press(d: Direction): void {
    if (this.held[d]) return;
    this.held[d] = true;
    this.fresh = true;
    this.tapped = d;
  }

  release(d: Direction): void {
    this.held[d] = false;
  }

  releaseAll(): void {
    for (const d of PRIORITY) this.held[d] = false;
    this.fresh = false;
    this.action = false;
    this.tapped = null;
  }

  /**
   * The held direction as a TickInput code (0 = none). A tap released before the tick still
   * counts, so quick presses always take a step.
   */
  dirCode(): number {
    const d = PRIORITY.find((p) => this.held[p]) ?? this.tapped;
    return d ? CODE[d] : 0;
  }

  /** True once after each fresh press (call after dirCode each tick). */
  takeFresh(): boolean {
    const f = this.fresh;
    this.fresh = false;
    this.tapped = null;
    return f;
  }
}
