import { TILE } from '../../core/constants';
import { CB_WALL, type Theme } from '../../core/themes';
import { E, N, S, W } from '../autotile';

/** Terrain is painted on a 20 x 20 lattice (3 px units at TILE = 60). */
const G = 20;
const U = TILE / G;
export const VARIANTS = 4;

/** Small deterministic PRNG for texture noise. */
function noise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = TILE;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}

function rect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colour: string,
): void {
  g.fillStyle = colour;
  g.fillRect(Math.round(x * U), Math.round(y * U), Math.ceil(w * U), Math.ceil(h * U));
}

/** Irregular lip depth along an edge, 1-2 units, stable per variant. */
const lip = (rnd: () => number): number[] =>
  Array.from({ length: G }, () => 1 + (rnd() < 0.45 ? 1 : 0));

/** Knock out stepped rounded corners where two adjacent sides are open. */
function roundCorners(g: CanvasRenderingContext2D, mask: number): void {
  const widths = [3, 2, 1];
  const corner = (right: boolean, bottom: boolean): void => {
    widths.forEach((w, i) => {
      const x = right ? G - w : 0;
      const y = bottom ? G - 1 - i : i;
      g.clearRect(x * U, y * U, w * U, U);
    });
  };
  if (mask & N && mask & W) corner(false, false);
  if (mask & N && mask & E) corner(true, false);
  if (mask & S && mask & W) corner(false, true);
  if (mask & S && mask & E) corner(true, true);
}

export function paintDirt(theme: Theme, variant: number, mask: number): HTMLCanvasElement {
  const [c, g] = canvas();
  const d = theme.dirt;
  const rnd = noise(1000 + variant * 97);
  rect(g, 0, 0, G, G, d.base);
  for (let i = 0; i < 18; i++) {
    const x = Math.floor(rnd() * G);
    const y = Math.floor(rnd() * G);
    rect(g, x, y, rnd() < 0.5 ? 2 : 1, 1, rnd() < 0.6 ? d.speck : d.dark);
  }
  for (let i = 0; i < 2; i++) {
    const x = 2 + Math.floor(rnd() * (G - 5));
    const y = 2 + Math.floor(rnd() * (G - 5));
    rect(g, x, y, 1, 1, d.pebble);
    rect(g, x + 1, y, 1, 1, d.speck);
    rect(g, x, y + 1, 2, 1, d.dark);
  }
  // Crumbly lips where the dirt meets open space. Light comes from above.
  const er = noise(5000 + variant * 31 + mask);
  if (mask & N)
    lip(er).forEach((h, x) => {
      rect(g, x, 0, 1, h, d.light);
      rect(g, x, h, 1, 1, d.speck);
    });
  if (mask & S) lip(er).forEach((h, x) => rect(g, x, G - h, 1, h, d.dark));
  if (mask & W) lip(er).forEach((h, y) => rect(g, 0, y, h, 1, d.speck));
  if (mask & E) lip(er).forEach((h, y) => rect(g, G - h, y, h, 1, d.dark));
  roundCorners(g, mask);
  return c;
}

export function paintWall(
  theme: Theme,
  variant: number,
  mask: number,
  colourBlind: boolean,
): HTMLCanvasElement {
  const [c, g] = canvas();
  const w = colourBlind ? CB_WALL : theme.wall;
  rect(g, 0, 0, G, G, w.mortar);
  const rnd = noise(9000 + variant * 13);
  const off = variant % 2 ? 5 : 0;
  for (let row = 0; row < 4; row++) {
    const y = row * 5;
    const shift = (row % 2 ? 5 : 0) + off;
    for (let bx = -10; bx < G; bx += 10) {
      const x0 = Math.max(0, bx + shift);
      const x1 = Math.min(G, bx + shift + 9);
      if (x1 <= x0) continue;
      rect(g, x0, y, x1 - x0, 4, w.brick);
      rect(g, x0, y, x1 - x0, 1, w.light);
      rect(g, x0, y + 3, x1 - x0, 1, w.dark);
      if (rnd() < 0.5) {
        rect(g, x0 + Math.floor(rnd() * (x1 - x0)), y + 1 + Math.floor(rnd() * 2), 1, 1, w.dark);
      }
    }
  }
  // Exposed faces: a bright cap on top, a hard dark edge below and on the sides.
  if (mask & N) rect(g, 0, 0, G, 1, w.light);
  if (mask & S) rect(g, 0, G - 1, G, 1, '#000');
  if (mask & W) rect(g, 0, 0, 1, G, w.dark);
  if (mask & E) rect(g, G - 1, 0, 1, G, '#000');
  return c;
}

export function paintFloor(theme: Theme, variant: number, mask: number): HTMLCanvasElement {
  const [c, g] = canvas();
  const f = theme.floor;
  rect(g, 0, 0, G, G, f.base);
  const rnd = noise(3000 + variant * 7);
  for (let i = 0; i < 10; i++) {
    rect(g, Math.floor(rnd() * G), Math.floor(rnd() * G), 1 + Math.floor(rnd() * 2), 1, f.spot);
  }
  // Ambient occlusion: a soft shadow cast by solid ground on each side.
  const shade = (x0: number, y0: number, x1: number, y1: number, alpha: number): void => {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, `rgba(0,0,0,${alpha})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, TILE, TILE);
  };
  if (mask & N) shade(0, 0, 0, TILE * 0.45, 0.75);
  if (mask & W) shade(0, 0, TILE * 0.3, 0, 0.45);
  if (mask & E) shade(TILE, 0, TILE * 0.7, 0, 0.45);
  if (mask & S) shade(0, TILE, 0, TILE * 0.8, 0.25);
  return c;
}

/**
 * A hollow in the earth: the background for objects still buried in dirt (rather than the
 * black tunnel floor), shaded on the sides where solid ground surrounds it.
 */
export function paintPocket(theme: Theme, variant: number, mask: number): HTMLCanvasElement {
  const [c, g] = canvas();
  const d = theme.dirt;
  rect(g, 0, 0, G, G, d.base);
  const rnd = noise(7000 + variant * 11);
  for (let i = 0; i < 12; i++) {
    rect(g, Math.floor(rnd() * G), Math.floor(rnd() * G), 1, 1, d.speck);
  }
  g.fillStyle = 'rgba(0,0,0,0.42)';
  g.fillRect(0, 0, TILE, TILE);
  const shade = (x0: number, y0: number, x1: number, y1: number, alpha: number): void => {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, `rgba(0,0,0,${alpha})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, TILE, TILE);
  };
  if (mask & N) shade(0, 0, 0, TILE * 0.4, 0.55);
  if (mask & W) shade(0, 0, TILE * 0.25, 0, 0.35);
  if (mask & E) shade(TILE, 0, TILE * 0.75, 0, 0.35);
  return c;
}

/** A brittle wall: lighter, cracked masonry that dynamite can break. */
export function paintBrittle(
  theme: Theme,
  variant: number,
  colourBlind: boolean,
): HTMLCanvasElement {
  const c = paintWall(theme, variant, 0, colourBlind);
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(0, 0, TILE, TILE);
  const crack = (pts: [number, number][]): void => {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]!;
      const [x1, y1] = pts[i]!;
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let s = 0; s <= steps; s++) {
        const x = Math.round(x0 + ((x1 - x0) * s) / steps);
        const y = Math.round(y0 + ((y1 - y0) * s) / steps);
        rect(g, x, y, 1, 1, '#000');
      }
    }
  };
  crack([
    [3, 0],
    [6, 5],
    [5, 9],
    [9, 13],
    [8, 20],
  ]);
  crack([
    [6, 5],
    [12, 7],
    [17, 4],
    [20, 6],
  ]);
  crack([
    [9, 13],
    [14, 15],
    [16, 20],
  ]);
  return c;
}
