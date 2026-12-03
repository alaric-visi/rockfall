/** Small white textures for particles and lights; tinted at runtime. */

function make(
  size: number,
  draw: (g: CanvasRenderingContext2D, s: number) => void,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  return c;
}

/** Soft radial falloff, for lights and glows. */
export const softCircle = (): HTMLCanvasElement =>
  make(128, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.15)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });

/** Square pixel chunk. */
export const pixel = (): HTMLCanvasElement =>
  make(4, (g, s) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, s, s);
  });

/** Four-point star sparkle. */
export const spark = (): HTMLCanvasElement =>
  make(16, (g) => {
    g.fillStyle = '#fff';
    g.fillRect(7, 0, 2, 16);
    g.fillRect(0, 7, 16, 2);
    g.fillRect(5, 5, 6, 6);
  });

/** Small diamond-shaped shard. */
export const shard = (): HTMLCanvasElement =>
  make(8, (g) => {
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(4, 0);
    g.lineTo(8, 4);
    g.lineTo(4, 8);
    g.lineTo(0, 4);
    g.fill();
  });

/** Thin ring, for pickups. */
export const ring = (): HTMLCanvasElement =>
  make(64, (g, s) => {
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2 - 3, 0, Math.PI * 2);
    g.stroke();
  });

/** Vertical gradient, opaque at the top and clear at the bottom. */
export const verticalFade = (): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1, 256);
  return c;
};
