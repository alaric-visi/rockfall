import { TILE } from '../../core/constants';

export type Sprite = HTMLCanvasElement;
/** Fill a rectangle in grid units (the sprite is drawn on a `grid` x `grid` pixel lattice). */
export type Px = (x: number, y: number, w: number, h: number, colour: string) => void;

/** Render a TILE x TILE sprite by painting chunky pixels on a `grid`-sized lattice. */
export function sprite(draw: (px: Px, g: CanvasRenderingContext2D) => void, grid = 15): Sprite {
  const c = document.createElement('canvas');
  c.width = c.height = TILE;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const u = TILE / grid;
  const px: Px = (x, y, w, h, colour) => {
    g.fillStyle = colour;
    g.fillRect(Math.round(x * u), Math.round(y * u), Math.ceil(w * u), Math.ceil(h * u));
  };
  draw(px, g);
  return c;
}

/** Horizontally mirror a sprite (for facing-left frames). */
export function mirror(src: Sprite): Sprite {
  const m = document.createElement('canvas');
  m.width = m.height = TILE;
  const g = m.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.translate(TILE, 0);
  g.scale(-1, 1);
  g.drawImage(src, 0, 0);
  return m;
}
