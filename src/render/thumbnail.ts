import { COLS, ROWS } from '../core/constants';
import { CB_WALL, themeFor } from '../core/themes';
import type { LevelDef } from '../world/types';

const cache = new Map<string, string>();

/** A small overview image of a level (as a data URL), in its theme's colours. */
export function levelThumbnail(def: LevelDef, colourBlind: boolean, scale = 3): string {
  const key = `${def.name}|${def.theme}|${colourBlind}|${def.map.join('')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const th = themeFor(def.theme);
  const wall = colourBlind ? CB_WALL.brick : th.wall.brick;
  const colours: Record<string, string> = {
    '#': wall,
    '.': th.dirt.base,
    ' ': '#06070a',
    O: '#9a9aa6',
    '*': '#59f0ff',
    E: '#f2e3b8',
    K: '#ffd24a',
    S: '#3f6fb0',
    M: '#ff3040',
    G: '#d8f9ff',
    C: '#c7a445',
    P: '#ffb347',
    X: colourBlind ? '#7ec8ff' : '#2affc0',
    T: '#c060f0',
    r: '#ff5a5a',
    b: '#4f9bff',
    y: '#ffd24a',
    R: '#8a1e1e',
    B: '#1a3a86',
    Y: '#8f6a12',
    d: '#c8282a',
    W: colourBlind ? '#a4aeb8' : th.wall.light,
    F: '#3fae6a',
    '+': '#ffb347',
    Q: '#5a5a68',
    '^': '#2a2e38',
    '>': '#2a2e38',
    v: '#2a2e38',
    '<': '#2a2e38',
    I: '#9ad4f0',
    U: '#d0905a',
    N: '#ff6060',
    Z: '#ff6060',
  };
  const c = document.createElement('canvas');
  c.width = COLS * scale;
  c.height = ROWS * scale;
  const g = c.getContext('2d')!;
  for (let y = 0; y < ROWS; y++) {
    const row = def.map[y] ?? '';
    for (let x = 0; x < COLS; x++) {
      g.fillStyle = colours[row[x] ?? '#'] ?? wall;
      g.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
