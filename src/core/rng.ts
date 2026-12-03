/** Seeded PRNG (mulberry32): fast, 32-bit state, and identical on every platform. */
export class Rng {
  private state_: number;

  constructor(seed: number) {
    this.state_ = seed >>> 0;
  }

  /** Internal state, so a run can be copied exactly (used by the solver). */
  get state(): number {
    return this.state_;
  }
  set state(v: number) {
    this.state_ = v >>> 0;
  }

  /** A float in [0, 1). */
  next(): number {
    this.state_ = (this.state_ + 0x6d2b79f5) >>> 0;
    let t = this.state_;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

/** A fresh random 32-bit seed. */
export const randomSeed = (): number => Math.floor(Math.random() * 4294967296) >>> 0;
