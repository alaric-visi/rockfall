/** How a sound at a distance from the listener should be heard. Pure maths, unit-tested. */
export interface Spatial {
  /** 0-1 loudness. */
  gain: number;
  /** -1 (left) to 1 (right). */
  pan: number;
  /** Low-pass cutoff in Hz: distant sounds lose their highs, as if through rock. */
  cutoff: number;
}

/** Distance (in tiles) at which a sound is at half volume. */
export const HALF_DISTANCE = 7;
/** Beyond this many tiles, sounds aren't played at all. */
export const MAX_DISTANCE = 22;

export function spatial(dx: number, dy: number): Spatial {
  const d = Math.hypot(dx, dy);
  if (d > MAX_DISTANCE) return { gain: 0, pan: 0, cutoff: 0 };
  const gain = 1 / (1 + (d / HALF_DISTANCE) ** 2);
  const pan = Math.max(-0.85, Math.min(0.85, dx / 9));
  const cutoff = d <= 4 ? 18000 : Math.max(500, 18000 * Math.exp(-(d - 4) / 3.5));
  return { gain, pan, cutoff };
}
