import { COLS, MOVE_TICKS, ROWS } from '../core/constants';
import { hash32 } from '../core/hash';
import {
  DIRS,
  gateDir,
  isColourKey,
  isDoor,
  isEnemy,
  isHeavy,
  keyColour,
  T,
  type Tile,
} from '../core/tiles';
import type { LevelEntry } from '../world/catalog';
import { treasureTarget } from '../world/stars';
import { NO_INPUT, type TickInput } from './input';
import type { Replay } from './replay';
import { LevelRun } from './run';

/**
 * An automatic player, used to prove that every level can be finished and to set fair star
 * targets. It is not clever, just careful: it plans routes on the current map (understanding ice,
 * gates, teleports, doors and brittle walls), checks each step against the real rules a few ticks
 * ahead so it doesn't walk into danger, and backtracks over its choice of what to fetch next.
 */

export interface SolveOptions {
  /** Diamonds to aim for (defaults to the level's treasure target). */
  goal?: number;
  seed?: number;
  /** Give up after simulating this many ticks in total. */
  maxTicks?: number;
  /** How many alternative targets to try at each decision. */
  branching?: number;
}

export interface SolveResult {
  ok: boolean;
  replay?: Replay;
  collected: number;
  timeMs: number;
  ticksSimulated: number;
  reason?: string;
}

const INF = 1e9;
const DEBUG = typeof process !== 'undefined' && !!process.env.SOLVER_DEBUG;
const k = (x: number, y: number): number => y * COLS + x;

interface Plan {
  dist: Float64Array;
  /** Previous cell on the best path, and the direction taken from it. */
  prev: Int32Array;
  dir: Int8Array;
}

class Budget {
  used = 0;
  constructor(readonly max: number) {}
  get spent(): boolean {
    return this.used > this.max;
  }
}

function step(run: LevelRun, input: TickInput, budget: Budget): void {
  run.step(input);
  budget.used++;
}

/** Press a direction once, then let the move complete (including any slide on ice). */
function doMove(run: LevelRun, dir: number, budget: Budget): void {
  step(run, { dir: dir + 1, fresh: true, map: false }, budget);
  for (let i = 1; i < MOVE_TICKS; i++) step(run, NO_INPUT, budget);
  for (let i = 0; i < 300 && run.world.slide >= 0 && !run.ended; i++) step(run, NO_INPUT, budget);
}

function idle(run: LevelRun, ticks: number, budget: Budget): void {
  for (let i = 0; i < ticks && !run.ended; i++) step(run, NO_INPUT, budget);
}

const dead = (run: LevelRun): boolean => run.outcome?.kind === 'died';

/** Can the player stand in or pass through this tile (given what they're carrying)? */
function walkable(t: Tile, keys: number, dynamite: number): number {
  switch (t) {
    case T.EMPTY:
    case T.ICE:
    case T.TELEPORT:
      return 1;
    case T.DIRT:
      return 1.3;
    case T.DIAMOND:
    case T.KEY:
    case T.DYNAMITE:
    case T.TIME:
    case T.KEY_RED:
    case T.KEY_BLUE:
    case T.KEY_YELLOW:
      return 1;
    case T.BRITTLE:
      return dynamite > 0 ? 40 : 0;
    default:
      if (gateDir(t) >= 0) return 1;
      if (isDoor(t)) return keys & (1 << keyColour(t)) ? 1 : 0;
      return 0;
  }
}

/** Shortest paths from the player on the current map (Dijkstra with danger costs). */
function plan(run: LevelRun, avoid: Set<number>, exitOk: boolean): Plan {
  const w = run.world;
  const g = w.grid;
  const dist = new Float64Array(COLS * ROWS).fill(INF);
  const prev = new Int32Array(COLS * ROWS).fill(-1);
  const dirs = new Int8Array(COLS * ROWS).fill(-1);
  const start = k(w.player.x, w.player.y);
  dist[start] = 0;
  // A small binary heap would be faster; the map is small enough for a bucketed scan.
  const open: number[] = [start];
  const done = new Uint8Array(COLS * ROWS);
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist[open[i]!]! < dist[open[bi]!]!) bi = i;
    const cur = open[bi]!;
    open[bi] = open[open.length - 1]!;
    open.pop();
    if (done[cur]) continue;
    done[cur] = 1;
    const cx = cur % COLS;
    const cy = (cur - cx) / COLS;
    const here = gateDir(g[cy]![cx]!);
    for (let d = 0; d < 4; d++) {
      if (here >= 0 && d === (here + 2) % 4) continue;
      const [dx, dy] = DIRS[d]!;
      let nx = cx + dx;
      let ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const t = g[ny]![nx]!;
      let cost: number;
      if (t === T.EXIT) {
        if (!exitOk || !w.exit.open) continue;
        cost = 1;
      } else if ((t === T.ROCK || t === T.EGG) && dy === 0) {
        // A sideways push into empty space (the plan is redone after every step anyway).
        const bx = nx + dx;
        if (bx < 0 || bx >= COLS || g[ny]![bx] !== T.EMPTY) continue;
        cost = 4;
      } else {
        cost = walkable(t, w.keys, w.dynamite);
        if (!cost) continue;
        const gd = gateDir(t);
        if (gd >= 0 && gd !== d) continue;
      }
      if (t === T.TELEPORT && w.teleports.length > 1) {
        const i = w.teleports.findIndex((p) => p.x === nx && p.y === ny);
        const dest = w.teleports[(i + 1) % w.teleports.length]!;
        nx = dest.x;
        ny = dest.y;
      } else if (t === T.ICE) {
        // Slide until something stops us.
        for (let guard = 0; guard < COLS + ROWS && g[ny]![nx] === T.ICE; guard++) {
          const sx = nx + dx;
          const sy = ny + dy;
          if (sx < 0 || sy < 0 || sx >= COLS || sy >= ROWS) break;
          const st = g[sy]![sx]!;
          if (!walkable(st, w.keys, 0) || gateDir(st) >= 0 || st === T.TELEPORT) break;
          nx = sx;
          ny = sy;
        }
      }
      const nk = k(nx, ny);
      if (avoid.has(nk)) cost += 50;
      // Danger: something heavy overhead, or a creature next door.
      if (ny > 0 && isHeavy(g[ny - 1]![nx]!)) cost += 6;
      for (const [ex, ey] of DIRS) {
        const ax = nx + ex;
        const ay = ny + ey;
        if (ax >= 0 && ay >= 0 && ax < COLS && ay < ROWS && isEnemy(g[ay]![ax]!)) cost += 10;
      }
      const nd = dist[cur]! + cost;
      if (nd < dist[nk]!) {
        dist[nk] = nd;
        prev[nk] = cur;
        dirs[nk] = d;
        open.push(nk);
      }
    }
  }
  return { dist, prev, dir: dirs };
}

/** First direction to take from the player towards `target`, or -1. */
function firstStep(p: Plan, from: number, target: number): { dir: number; next: number } | null {
  if (p.dist[target]! >= INF) return null;
  let cur = target;
  let guard = 0;
  while (p.prev[cur] !== from && guard++ < COLS * ROWS) {
    cur = p.prev[cur]!;
    if (cur < 0) return null;
  }
  return { dir: p.dir[cur]!, next: cur };
}

/** Is it safe to take this step? Try it, carry on along the route a little, then try to escape. */
function safeToStep(run: LevelRun, dir: number, target: number, budget: Budget): boolean {
  const probe = run.clone();
  doMove(probe, dir, budget);
  if (dead(probe)) return false;
  for (let i = 0; i < 3 && !probe.ended; i++) {
    const p = plan(probe, new Set(), true);
    const s = firstStep(p, k(probe.world.player.x, probe.world.player.y), target);
    if (!s) break;
    doMove(probe, s.dir, budget);
    if (dead(probe)) return false;
  }
  if (probe.ended) return !dead(probe);
  // Standing still for a moment, or ducking aside, must be survivable.
  for (const d of [-1, 0, 1, 2, 3]) {
    const e = probe.clone();
    if (d >= 0) doMove(e, d, budget);
    idle(e, 10, budget);
    if (!dead(e)) return true;
  }
  return false;
}

/**
 * Break the brittle wall at `wallKey` (next to the player). The charge has to go in an empty cell
 * beside the wall, planted while facing it, so: back off two cells, step forward one (now facing
 * the wall with the cell we left empty in front), plant, back off again and wait for the bang.
 */
function blast(run: LevelRun, wallKey: number, budget: Budget): boolean {
  const w = run.world;
  const px = w.player.x;
  const py = w.player.y;
  const wx = wallKey % COLS;
  const wy = (wallKey - wx) / COLS;
  const d = DIRS.findIndex(([dx, dy]) => px + dx === wx && py + dy === wy);
  if (d < 0) return false;
  const back = (d + 2) % 4;
  const [bx, by] = DIRS[back]!;
  for (let i = 1; i <= 2; i++) {
    const t = w.grid[py + by * i]?.[px + bx * i];
    if (t === undefined || !(t === T.EMPTY || t === T.DIRT)) {
      return false;
    }
  }
  const trial = run.clone();
  doMove(trial, back, budget);
  doMove(trial, back, budget);
  doMove(trial, d, budget);
  const p = trial.world.player;
  if (dead(trial) || p.x !== px + bx || p.y !== py + by || trial.facingDir !== d) return false;
  if (trial.world.grid[py]![px] !== T.EMPTY) return false;
  step(trial, { dir: 0, fresh: false, map: false, action: true }, budget);
  if ((trial.world.grid[py]![px] as Tile) !== T.CHARGE) return false;
  doMove(trial, back, budget);
  const q = trial.world.player;
  if (Math.max(Math.abs(q.x - px), Math.abs(q.y - py)) < 2) return false;
  for (let i = 0; i < 80 && trial.world.fuses.size && !trial.ended; i++)
    step(trial, NO_INPUT, budget);
  idle(trial, 8, budget);
  if (dead(trial) || trial.world.grid[wy]![wx] === T.BRITTLE) return false;
  adopt(run, trial);
  return true;
}

/** Make `run` continue from `other`'s state (the two must share a history). */
function adopt(run: LevelRun, other: LevelRun): void {
  Object.assign(run, other.clone());
}

type TravelResult = 'arrived' | 'dead' | 'stuck';

/** Walk to a target cell, re-planning every step. */
function travel(run: LevelRun, target: number, budget: Budget): TravelResult {
  const avoid = new Set<number>();
  let waits = 0;
  for (let steps = 0; steps < 400; steps++) {
    if (budget.spent) return 'stuck';
    if (run.ended) return dead(run) ? 'dead' : 'arrived';
    const w = run.world;
    const here = k(w.player.x, w.player.y);
    if (here === target) return 'arrived';
    const isExit = target === k(w.exit.x, w.exit.y);
    const p = plan(run, avoid, isExit);
    const s = firstStep(p, here, target);
    if (!s) {
      if (waits++ > 4) return 'stuck';
      idle(run, 8, budget);
      continue;
    }
    if (w.grid[(s.next - (s.next % COLS)) / COLS]![s.next % COLS] === T.BRITTLE) {
      if (!blast(run, s.next, budget)) return dead(run) ? 'dead' : 'stuck';
      continue;
    }
    if (safeToStep(run, s.dir, target, budget)) {
      doMove(run, s.dir, budget);
      if (dead(run)) return 'dead';
      continue;
    }
    // Not safe now: maybe after a short wait (a rock settles, a creature passes).
    const waited = run.clone();
    idle(waited, 6, budget);
    if (!dead(waited) && safeToStep(waited, s.dir, target, budget)) {
      idle(run, 6, budget);
      continue;
    }
    avoid.add(s.next);
    if (avoid.size > 12) return 'stuck';
  }
  return 'stuck';
}

function signature(run: LevelRun): string {
  const w = run.world;
  return `${w.player.x},${w.player.y},${w.collected},${w.keys},${w.dynamite},${hash32(
    w.grid.map((r) => r.join(',')).join('|'),
  )}`;
}

/** What to fetch next, nearest first. */
function targets(run: LevelRun, goal: number, branching: number): number[] {
  const w = run.world;
  const p = plan(run, new Set(), true);
  const doors = new Set<number>();
  let brittle = false;
  let safes = false;
  for (const row of w.grid) {
    for (const t of row) {
      if (isDoor(t)) doors.add(keyColour(t));
      if (t === T.BRITTLE) brittle = true;
      if (t === T.SAFE) safes = true;
    }
  }
  const gems: [number, number][] = [];
  const tools: [number, number][] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = w.grid[y]![x]!;
      const d = p.dist[k(x, y)]!;
      if (d >= INF) continue;
      if (t === T.DIAMOND && w.collected < goal) gems.push([k(x, y), d]);
      else if (t === T.KEY && safes) tools.push([k(x, y), d * 0.5]);
      else if (isColourKey(t) && doors.has(keyColour(t)) && !(w.keys & (1 << keyColour(t)))) {
        tools.push([k(x, y), d * 0.5]);
      } else if (t === T.DYNAMITE && brittle) tools.push([k(x, y), d * 0.7]);
      else if (t === T.TIME && w.ticksLeft < 25 * 90) tools.push([k(x, y), d * 0.8]);
    }
  }
  const exitK = k(w.exit.x, w.exit.y);
  const out = [...gems, ...tools].sort((a, b) => a[1] - b[1]).map(([c]) => c);
  if (w.exit.open && (w.collected >= goal || !gems.length) && p.dist[exitK]! < INF) {
    out.unshift(exitK); // go home when the job's done
  }
  return out.slice(0, branching);
}

/** Try to finish a level. Returns a replay of the successful run. */
export function solve(level: LevelEntry, opts: SolveOptions = {}): SolveResult {
  const goal = opts.goal ?? treasureTarget(level.def);
  const budget = new Budget(opts.maxTicks ?? 250_000);
  const branching = opts.branching ?? 3;
  const seen = new Set<string>();
  let best: LevelRun | null = null;

  const search = (run: LevelRun, depth: number): LevelRun | null => {
    if (budget.spent || depth > 200) return null;
    if (run.ended) return dead(run) ? null : run;
    const sig = signature(run);
    if (seen.has(sig)) return null;
    seen.add(sig);
    let choices = targets(run, goal, branching);
    if (!choices.length) {
      // Nothing reachable: wait for something to change (fungus, a rock, a door of rubble).
      const waited = run.clone();
      idle(waited, 30, budget);
      if (dead(waited)) return null;
      choices = targets(waited, goal, branching);
      if (!choices.length) return null;
      return search(waited, depth + 1);
    }
    for (const target of choices) {
      const next = run.clone();
      const r = travel(next, target, budget);
      if (DEBUG)
        console.log(
          depth,
          run.world.player,
          'to',
          target % COLS,
          Math.floor(target / COLS),
          r,
          next.world.collected,
          next.world.keys,
        );
      if (r === 'dead' || budget.spent) continue;
      if (next.ended) return dead(next) ? null : next;
      if (r === 'stuck' && k(next.world.player.x, next.world.player.y) !== target) continue;
      if (!best || next.world.collected > best.world.collected) best = next;
      const done = search(next, depth + 1);
      if (done) return done;
    }
    return null;
  };

  const start = new LevelRun(level, opts.seed ?? 1);
  idle(start, 2, budget);
  const done = search(start, 0);
  const last = done ?? best;
  return {
    ok: !!done,
    replay: done?.toReplay(),
    collected: last?.world.collected ?? 0,
    timeMs: (done?.tick ?? 0) * 40,
    ticksSimulated: budget.used,
    reason: done ? undefined : budget.spent ? 'ran out of search budget' : 'no route found',
  };
}
