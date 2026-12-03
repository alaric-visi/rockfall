import { COLS, ROWS, TILE, VIEW_H, VIEW_W } from '../core/constants';

/** Rates are tuned per 60 Hz frame, then scaled by real elapsed time so all displays match. */
const FOLLOW_PER_FRAME = 0.18;
const SHAKE_DECAY_PER_FRAME = 0.86;
const FRAME_MS = 1000 / 60;
const MAX_SHAKE = 12;

/** Smooth-follow scrolling camera with screen shake. */
export class Camera {
  x = 0;
  y = 0;
  shake = 0;

  /** Screen shake on or off (a setting; off by default with reduced motion). */
  shakeEnabled = true;

  /** Top-left pixel that centres tile (tx, ty), clamped to the world edges. */
  target(tx: number, ty: number): [number, number] {
    const x = Math.max(0, Math.min(COLS * TILE - VIEW_W, tx * TILE + TILE / 2 - VIEW_W / 2));
    const y = Math.max(0, Math.min(ROWS * TILE - VIEW_H, ty * TILE + TILE / 2 - VIEW_H / 2));
    return [x, y];
  }

  snap(tx: number, ty: number): void {
    [this.x, this.y] = this.target(tx, ty);
    this.shake = 0;
  }

  /** Ease towards tile (tx, ty); `rate` is the fraction of the gap closed per 60 Hz frame. */
  follow(tx: number, ty: number, dtMs: number, rate = FOLLOW_PER_FRAME): void {
    const [x, y] = this.target(tx, ty);
    const frames = dtMs / FRAME_MS;
    const k = 1 - Math.pow(1 - rate, frames);
    this.x += (x - this.x) * k;
    this.y += (y - this.y) * k;
    if (Math.abs(x - this.x) < 0.5) this.x = x;
    if (Math.abs(y - this.y) < 0.5) this.y = y;
    this.shake *= Math.pow(SHAKE_DECAY_PER_FRAME, frames);
    if (this.shake < 0.4) this.shake = 0;
  }

  addShake(amount: number): void {
    if (this.shakeEnabled) this.shake = Math.min(MAX_SHAKE, Math.max(this.shake, amount));
  }
}
