import { Texture } from 'pixi.js';
import { themeFor } from '../../core/themes';
import { alien, alienAction, death, demon, items, spirit, tiles, type Sprite } from '../sprites';
import { pixel, ring, shard, softCircle, spark, verticalFade } from '../textures/fx';
import {
  paintBrittle,
  paintDirt,
  paintFloor,
  paintPocket,
  paintWall,
  VARIANTS,
} from '../textures/terrain';

const pixelTex = (c: Sprite): Texture => {
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
};
const smoothTex = (c: HTMLCanvasElement): Texture => {
  const t = Texture.from(c);
  t.source.scaleMode = 'linear';
  return t;
};
const list = (cs: Sprite[]): Texture[] => cs.map(pixelTex);

/** Textures that don't depend on the theme. */
export function createSharedTextures() {
  return {
    rock: pixelTex(tiles.rock),
    egg: pixelTex(tiles.egg),
    crack: list(tiles.crack),
    diamond: list(tiles.diamond),
    key: pixelTex(tiles.key),
    safe: pixelTex(tiles.safe),
    cage: pixelTex(tiles.cage),
    exit: { closed: pixelTex(tiles.exits.closed), open: list(tiles.exits.open) },
    exitCB: {
      closed: pixelTex(tiles.exitsColourBlind.closed),
      open: list(tiles.exitsColourBlind.open),
    },
    demon: list(demon),
    spirit: list(spirit),
    alien: {
      down: list(alien.down),
      up: list(alien.up),
      left: list(alien.left),
      right: list(alien.right),
      blink: pixelTex(alien.blink),
    },
    push: { left: list(alienAction.push.left), right: list(alienAction.push.right) },
    dig: { left: list(alienAction.dig.left), right: list(alienAction.dig.right) },
    cheer: list(alienAction.cheer),
    death: list(death),
    colourKeys: list(items.colourKeys),
    doors: list(items.doors),
    dynamite: pixelTex(items.dynamite),
    charge: list(items.charge),
    timeCrystal: list(items.timeCrystal),
    boulder: pixelTex(items.boulder),
    teleport: list(items.teleport),
    gates: list(items.gates),
    ice: pixelTex(items.ice),
    fungus: list(items.fungus),
    burrower: { left: list(items.burrower.left), right: list(items.burrower.right) },
    sentry: list(items.sentry),
    fx: {
      soft: smoothTex(softCircle()),
      pixel: pixelTex(pixel()),
      spark: pixelTex(spark()),
      shard: smoothTex(shard()),
      ring: smoothTex(ring()),
      fade: smoothTex(verticalFade()),
    },
  };
}
export type SharedTextures = ReturnType<typeof createSharedTextures>;

export interface TerrainTextures {
  /** [variant][mask] */
  dirt: Texture[][];
  wall: Texture[][];
  floor: Texture[][];
  pocket: Texture[][];
  /** [variant] */
  brittle: Texture[];
}

const terrainCache = new Map<string, TerrainTextures>();

/** Autotiled terrain for a theme: 4 variants x 16 neighbour masks each of dirt, wall and floor. */
export function terrainFor(themeName: string | undefined, colourBlind: boolean): TerrainTextures {
  const theme = themeFor(themeName);
  const key = `${theme.name}|${colourBlind}`;
  let t = terrainCache.get(key);
  if (!t) {
    const build = (paint: (v: number, m: number) => HTMLCanvasElement): Texture[][] =>
      Array.from({ length: VARIANTS }, (_, v) =>
        Array.from({ length: 16 }, (_, m) => pixelTex(paint(v, m))),
      );
    t = {
      dirt: build((v, m) => paintDirt(theme, v, m)),
      wall: build((v, m) => paintWall(theme, v, m, colourBlind)),
      floor: build((v, m) => paintFloor(theme, v, m)),
      pocket: build((v, m) => paintPocket(theme, v, m)),
      brittle: Array.from({ length: VARIANTS }, (_, v) =>
        pixelTex(paintBrittle(theme, v, colourBlind)),
      ),
    };
    terrainCache.set(key, t);
  }
  return t;
}
