import { RULES_VERSION } from '../core/constants';
import type { LevelEntry } from '../world/catalog';
import { decodeInputs, unpackInput, type TickInput } from './input';

/** Everything needed to re-run a level attempt exactly. */
export interface Replay {
  /** Rules version the replay was recorded under. */
  rules: number;
  levelId: string;
  /** Level hash at recording time; a changed level invalidates the replay. */
  levelHash: string;
  seed: number;
  /** Encoded per-tick inputs (see InputRecorder.encode). */
  inputs: string;
  ticks: number;
}

export function isReplayValid(r: Replay | undefined, level: LevelEntry): r is Replay {
  return !!r && r.rules === RULES_VERSION && r.levelId === level.id && r.levelHash === level.hash;
}

/** Feeds a replay's inputs back one tick at a time. */
export class ReplayCursor {
  private readonly bytes: Uint8Array;
  private i = 0;

  constructor(replay: Replay) {
    this.bytes = decodeInputs(replay.inputs);
  }

  get done(): boolean {
    return this.i >= this.bytes.length;
  }

  get progress(): number {
    return this.bytes.length ? this.i / this.bytes.length : 1;
  }

  next(): TickInput | null {
    if (this.done) return null;
    return unpackInput(this.bytes[this.i++]!);
  }
}
