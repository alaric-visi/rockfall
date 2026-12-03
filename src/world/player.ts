import { COLS, FUSE_TICKS, ROWS, SCORE, SIM_MS, TIME_CRYSTAL_SECONDS } from '../core/constants';
import { DIRS, gateDir, KEY_NAMES, keyColour, T } from '../core/tiles';
import { collectGem } from './rules';
import type { MoveKind, World, WorldHooks } from './types';

const dirIndex = (dx: number, dy: number): number =>
  DIRS.findIndex(([x, y]) => x === dx && y === dy);

/**
 * Try to move the player one tile. Digs dirt, collects items, pushes rocks and eggs sideways,
 * opens doors with the right key, rides teleports and respects one-way gates.
 * Returns what the step did, or null if the player didn't move.
 */
export function tryMove(w: World, h: WorldHooks, dx: number, dy: number): MoveKind | null {
  const nx = w.player.x + dx;
  const ny = w.player.y + dy;
  if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) return null;
  const dir = dirIndex(dx, dy);

  // Standing on a one-way gate: you can't go back the way it points from.
  const here = gateDir(w.grid[w.player.y]![w.player.x]!);
  if (here >= 0 && dir === (here + 2) % 4) {
    h.sfx('bump');
    return null;
  }

  let kind: MoveKind = 'step';
  const t = w.grid[ny]![nx]!;
  let keepTile = false; // floor tiles (ice, gates, teleports) stay under the player

  switch (t) {
    case T.WALL:
    case T.SAFE:
    case T.CRACK:
    case T.CAGE:
    case T.BRITTLE:
    case T.FUNGUS:
    case T.CHARGE:
    case T.BOULDER: // too heavy to push
      return null;
    case T.MONSTER:
      h.die('The demon got you');
      return null;
    case T.SPIRIT:
      h.die('A spirit touched you');
      return null;
    case T.BURROWER:
      h.die('The burrower got you');
      return null;
    case T.SENTRY:
      h.die('You walked into a sentry');
      return null;
    case T.EXIT:
      if (w.exit.open) h.reachExit();
      else h.flash(`PORTAL SEALED — NEED ${w.need - w.collected} MORE`);
      return null;
    case T.ROCK:
    case T.EGG: {
      if (dy !== 0) return null; // only sideways pushes
      const bx = nx + dx;
      if (bx < 0 || bx >= COLS || w.grid[ny]![bx] !== T.EMPTY) return null;
      w.grid[ny]![bx] = t;
      w.falling[ny]![bx] = false;
      w.primed[ny]![bx] = false;
      w.fallDist[ny]![bx] = 0;
      w.falling[ny]![nx] = false;
      w.primed[ny]![nx] = false;
      w.motionLog.push({ fx: nx, fy: ny, tx: bx, ty: ny, kind: 'push' });
      h.sfx('push');
      kind = 'push';
      break;
    }
    case T.DIRT:
      h.sfx('dig');
      h.effect(nx, ny, 'dig');
      kind = 'dig';
      break;
    case T.DIAMOND:
      h.effect(nx, ny, 'collect');
      collectGem(w, h);
      kind = 'collect';
      break;
    case T.KEY:
      h.effect(nx, ny, 'key');
      h.addScore(SCORE.key);
      h.sfx('key');
      kind = 'collect';
      h.flash('SAFES UNLOCKED!');
      for (const row of w.grid) {
        for (let x = 0; x < COLS; x++) if (row[x] === T.SAFE) row[x] = T.DIAMOND;
      }
      break;
    case T.KEY_RED:
    case T.KEY_BLUE:
    case T.KEY_YELLOW: {
      const c = keyColour(t);
      w.keys |= 1 << c;
      h.effect(nx, ny, 'key');
      h.addScore(SCORE.colourKey);
      h.sfx('key');
      h.flash(`${KEY_NAMES[c].toUpperCase()} KEY — OPENS ${KEY_NAMES[c].toUpperCase()} DOORS`);
      kind = 'collect';
      break;
    }
    case T.DOOR_RED:
    case T.DOOR_BLUE:
    case T.DOOR_YELLOW: {
      const c = keyColour(t);
      if (!(w.keys & (1 << c))) {
        h.sfx('locked');
        h.flash(`LOCKED — FIND THE ${KEY_NAMES[c].toUpperCase()} KEY`);
        return null;
      }
      h.effect(nx, ny, 'door');
      h.sfx('door');
      break;
    }
    case T.DYNAMITE:
      w.dynamite++;
      h.effect(nx, ny, 'pickup');
      h.sfx('pickup');
      h.flash(`DYNAMITE x${w.dynamite} — SPACE TO LIGHT`);
      kind = 'collect';
      break;
    case T.TIME:
      w.ticksLeft += Math.round((TIME_CRYSTAL_SECONDS * 1000) / SIM_MS);
      h.effect(nx, ny, 'time');
      h.sfx('time');
      h.flash(`+${TIME_CRYSTAL_SECONDS} SECONDS`);
      kind = 'collect';
      break;
    case T.GATE_N:
    case T.GATE_E:
    case T.GATE_S:
    case T.GATE_W:
      if (gateDir(t) !== dir) {
        h.sfx('bump');
        return null;
      }
      keepTile = true;
      h.sfx('step');
      break;
    case T.ICE:
      keepTile = true;
      break;
    case T.TELEPORT: {
      const i = w.teleports.findIndex((p) => p.x === nx && p.y === ny);
      const dest = w.teleports.length > 1 ? w.teleports[(i + 1) % w.teleports.length]! : null;
      if (!dest) {
        keepTile = true;
        break;
      }
      h.effect(nx, ny, 'teleport');
      h.effect(dest.x, dest.y, 'teleport');
      h.sfx('teleport');
      w.player.x = dest.x;
      w.player.y = dest.y;
      w.slide = -1;
      return 'teleport';
    }
    default:
      h.sfx('step');
  }

  if (!keepTile) w.grid[ny]![nx] = T.EMPTY;
  w.player.x = nx;
  w.player.y = ny;
  return kind;
}

/** After a step: keep sliding if the player has landed on ice, otherwise stop. */
export function updateSlide(w: World, moved: MoveKind | null, dir: number): void {
  const onIce = w.grid[w.player.y]![w.player.x] === T.ICE;
  w.slide = moved && moved !== 'teleport' && onIce ? dir : -1;
}

/** Light a charge in the cell the player is facing. Returns true if one was planted. */
export function plantCharge(w: World, h: WorldHooks, facing: number): boolean {
  if (w.dynamite <= 0) {
    h.flash('NO DYNAMITE');
    h.sfx('bump');
    return false;
  }
  const [dx, dy] = DIRS[facing]!;
  const x = w.player.x + dx;
  const y = w.player.y + dy;
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS || w.grid[y]![x] !== T.EMPTY) {
    h.flash('NEED A CLEAR SPACE TO PLANT IT');
    h.sfx('bump');
    return false;
  }
  w.dynamite--;
  w.grid[y]![x] = T.CHARGE;
  w.fuses.set(y * COLS + x, FUSE_TICKS);
  h.sfx('fuse', x, y);
  h.flash('FUSE LIT — RUN!');
  return true;
}
