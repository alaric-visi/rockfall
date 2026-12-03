/**
 * The player's input for one simulation tick, packed into a byte for recording:
 * bits 0-2 direction (0 none, 1 up, 2 right, 3 down, 4 left), bit 3 fresh press,
 * bit 4 survey map open, bit 5 action (light dynamite).
 */
export interface TickInput {
  /** 0 = none, otherwise 1 + index into DIRS (up, right, down, left). */
  dir: number;
  /** A key was newly pressed since the last tick (so the first step is immediate). */
  fresh: boolean;
  /** The survey map is open (physics and movement pause; the clock runs). */
  map: boolean;
  /** The action button was pressed this tick (lights dynamite). */
  action?: boolean;
}

export const NO_INPUT: TickInput = { dir: 0, fresh: false, map: false };

export const packInput = (i: TickInput): number =>
  (i.dir & 7) | (i.fresh ? 8 : 0) | (i.map ? 16 : 0) | (i.action ? 32 : 0);

export const unpackInput = (b: number): TickInput => ({
  dir: b & 7,
  fresh: (b & 8) !== 0,
  map: (b & 16) !== 0,
  action: (b & 32) !== 0,
});

/** Records one input byte per tick as run-length pairs. */
export class InputRecorder {
  private readonly runs: [number, number][] = [];

  push(byte: number): void {
    const last = this.runs.at(-1);
    if (last && last[0] === byte) last[1]++;
    else this.runs.push([byte, 1]);
  }

  clone(): InputRecorder {
    const c = new InputRecorder();
    for (const [b, n] of this.runs) c.runs.push([b, n]);
    return c;
  }

  get length(): number {
    return this.runs.reduce((n, r) => n + r[1], 0);
  }

  /** Compact text form: "<byte, 2 base-36 digits><count base36>" pairs, comma separated. */
  encode(): string {
    return this.runs.map(([b, n]) => b.toString(36).padStart(2, '0') + n.toString(36)).join(',');
  }
}

/** Expand an encoded input stream back into one byte per tick. Throws on malformed data. */
export function decodeInputs(text: string): Uint8Array {
  if (!text) return new Uint8Array(0);
  const pairs = text.split(',').map((p) => {
    const b = parseInt(p.slice(0, 2), 36);
    const n = parseInt(p.slice(2), 36);
    if (!Number.isInteger(b) || b < 0 || b > 63 || !Number.isInteger(n) || n < 1) {
      throw new Error(`Bad replay segment "${p}"`);
    }
    return [b, n] as const;
  });
  const out = new Uint8Array(pairs.reduce((s, [, n]) => s + n, 0));
  let i = 0;
  for (const [b, n] of pairs) {
    out.fill(b, i, i + n);
    i += n;
  }
  return out;
}
