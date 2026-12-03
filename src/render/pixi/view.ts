import {
  Application,
  Container,
  Graphics,
  Rectangle,
  RenderTexture,
  Sprite,
  Text,
  Texture,
  type TextStyleOptions,
} from 'pixi.js';
import {
  COLS,
  DEATH_MS,
  EXIT_MS,
  MOVE_TICKS,
  PHYS_TICKS,
  ROWS,
  SCORE,
  TILE,
  VIEW_H,
  VIEW_W,
} from '../../core/constants';
import { themeFor, type Theme } from '../../core/themes';
import { isPlayerFloor, keyColour, T, type Tile } from '../../core/tiles';
import type { Effect, Game } from '../../game';
import type { ActiveMotion } from '../../play/run';
import { cellVariant, dirtMask, floorMask, wallMask } from '../autotile';
import { VARIANTS } from '../textures/terrain';
import {
  createSharedTextures,
  terrainFor,
  type SharedTextures,
  type TerrainTextures,
} from './assets';
import { CrtFilter } from './crt';
import { Particles, pick, rand } from './particles';
import { SpritePool } from './pool';

export interface ViewSettings {
  lighting: boolean;
  crt: boolean;
  colourBlind: boolean;
  reducedMotion: boolean;
}

const HALF = TILE / 2;
const DEATH_FRAME_MS = 267;
const IRIS_OPEN_MS = 450;
const IRIS_CLOSE_MS = 380;
const INTRO_CARD_MS = 2400;
const FONT = "'JetBrains Mono', 'Courier New', monospace";

const hex = (s: string): number => parseInt(s.replace('#', ''), 16);
/** Light and particle tints for red, blue and yellow keys and doors. */
const KEY_TINTS = [0xff5a5a, 0x4f9bff, 0xffd24a];
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);
const lerpColour = (a: number, b: number, t: number): number => {
  const ch = (shift: number): number =>
    Math.round(((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

interface FloatText {
  text: Text;
  x: number;
  y: number;
  age: number;
}

/**
 * The WebGL renderer. It only reads game state; everything here is presentation.
 * Moving tiles and the player are drawn between cells using the run's motion records and the
 * fraction of a tick that has elapsed, so movement is smooth at any frame rate.
 */
export class PixiView {
  private readonly tex: SharedTextures;
  private terrain!: TerrainTextures;
  private terrainKey = '';
  private theme: Theme = themeFor(undefined);

  // Scene graph (back to front).
  private readonly world = new Container();
  private readonly floors = new SpritePool();
  private readonly ground = new SpritePool();
  private readonly objects = new SpritePool();
  private readonly player = new Sprite();
  private readonly litParticles = new Particles(500);
  private readonly lightSprite: Sprite;
  private readonly glows = new SpritePool();
  private readonly glowParticles = new Particles(700);
  private readonly floaters = new Container();
  private readonly overlay = new Container();

  // Lighting pass (rendered to a texture, multiplied over the world).
  private readonly lightScene = new Container();
  private readonly lightRT: RenderTexture;
  private readonly ambientDeep: Sprite;
  private readonly ambientTop: Sprite;
  private readonly lights = new SpritePool();

  // Overlay pieces.
  private readonly mapLayer = new Container();
  private readonly map = new Graphics();
  private mapTick = -1;
  private readonly bannerBar = new Graphics();
  private readonly bannerText: Text;
  private readonly replayTag = new Container();
  private readonly introCard = new Container();
  private readonly introLevel: Text;
  private readonly introName: Text;
  private readonly iris = new Graphics();

  private readonly crt: CrtFilter | null;
  private settings: ViewSettings = {
    lighting: true,
    crt: true,
    colourBlind: false,
    reducedMotion: false,
  };

  /** Cells that have been open tunnel at some point in this run (vs objects still buried). */
  private tunnel = new Uint8Array(COLS * ROWS);
  private tunnelRun: unknown = null;
  private tunnelTick = -1;

  private floatPool: FloatText[] = [];
  private floatLive: FloatText[] = [];
  private landings = new Map<number, number>();
  /** Which way each burrower last moved (keyed by cell), so it faces that way at rest. */
  private burrowerLeft = new Map<number, boolean>();
  private lastNow = 0;
  private moteClock = 0;
  private glintClock = 0;
  private portalClock = 0;

  static async create(canvas: HTMLCanvasElement): Promise<PixiView> {
    const app = new Application();
    await app.init({
      canvas,
      width: VIEW_W,
      height: VIEW_H,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: false,
      antialias: false,
      background: 0x04070c,
      // ?renderer=canvas forces the non-WebGL fallback (no lighting or CRT), for testing.
      preference:
        new URLSearchParams(location.search).get('renderer') === 'canvas'
          ? 'canvas'
          : ['webgl', 'canvas'],
      autoStart: false,
      sharedTicker: false,
    });
    app.ticker.stop();
    return new PixiView(app);
  }

  private constructor(private readonly app: Application) {
    this.tex = createSharedTextures();
    const stage = app.stage;
    const res = app.renderer.resolution;

    this.world.addChild(this.floors.container, this.ground.container, this.objects.container);
    this.player.anchor.set(0.5);
    this.world.addChild(this.player, this.litParticles.container);

    this.lightRT = RenderTexture.create({ width: VIEW_W, height: VIEW_H, resolution: 0.5 });
    this.ambientDeep = new Sprite(Texture.WHITE);
    this.ambientDeep.setSize(VIEW_W, VIEW_H);
    this.ambientTop = new Sprite(this.tex.fx.fade);
    this.ambientTop.setSize(VIEW_W, VIEW_H);
    this.lights.container.blendMode = 'add';
    this.lightScene.addChild(this.ambientDeep, this.ambientTop, this.lights.container);
    this.lightSprite = new Sprite(this.lightRT);
    this.lightSprite.blendMode = 'multiply';

    const glowWorld = new Container();
    this.glows.container.blendMode = 'add';
    glowWorld.addChild(this.glows.container, this.glowParticles.container, this.floaters);
    this.glowWorld = glowWorld;

    stage.addChild(this.world, this.lightSprite, glowWorld, this.overlay);

    // Overlay: survey map, banner, replay tag, level card, iris.
    this.bannerText = new Text({ text: '', style: this.style(15, 0x57ff8a) });
    this.bannerText.anchor.set(0.5);
    this.bannerText.position.set(VIEW_W / 2, VIEW_H - 17);
    this.buildReplayTag();
    this.introLevel = new Text({
      text: '',
      style: { ...this.style(16, 0x57ff8a), letterSpacing: 6 },
    });
    this.introName = new Text({
      text: '',
      style: { ...this.style(40, 0xffb347), letterSpacing: 2 },
    });
    this.introLevel.anchor.set(0.5);
    this.introName.anchor.set(0.5);
    this.introCard.addChild(this.introLevel, this.introName);
    this.overlay.addChild(
      this.map,
      this.bannerBar,
      this.bannerText,
      this.replayTag,
      this.introCard,
      this.iris,
    );

    const isWebGL = app.renderer.name === 'webgl';
    this.crt = isWebGL ? new CrtFilter(3 * res) : null;
    stage.filterArea = new Rectangle(0, 0, VIEW_W, VIEW_H);
  }

  private readonly glowWorld: Container;

  /** True if the GPU path is active (lighting and CRT need it). */
  get gpu(): boolean {
    return this.crt !== null;
  }

  applySettings(s: ViewSettings): void {
    this.settings = s;
    this.app.stage.filters = s.crt && this.crt ? [this.crt] : [];
    this.terrainKey = ''; // colour-blind changes the walls
  }

  private style(size: number, fill: number): TextStyleOptions {
    return {
      fontFamily: FONT,
      fontWeight: '700',
      fontSize: size,
      fill,
      stroke: { color: 0x000000, width: Math.max(3, size / 5) },
    };
  }

  private buildReplayTag(): void {
    const bg = new Graphics()
      .rect(0, 0, 150, 30)
      .fill(0x000000)
      .stroke({ color: 0xffffff, alpha: 0.25, width: 1 });
    const dot = new Graphics().circle(16, 15, 6).fill(0xff5d5d);
    dot.label = 'dot';
    const label = new Text({ text: 'REPLAY', style: this.style(15, 0xffb347) });
    label.position.set(30, 6);
    const esc = new Text({
      text: 'ESC',
      style: { ...this.style(12, 0x9aa3ad), stroke: undefined },
    });
    esc.position.set(108, 8);
    this.replayTag.addChild(bg, dot, label, esc);
    this.replayTag.position.set(12, 12);
  }

  // ---------------------------------------------------------------- frame

  draw(game: Game, now: number): void {
    const dt = Math.min(100, Math.max(0, now - (this.lastNow || now)));
    this.lastNow = now;
    const run = game.run;
    const world = run.world;
    const s = this.settings;
    const menu = game.screen === 'menu' || game.screen === 'editor';

    // Theme and terrain textures.
    const themeName = world.theme;
    const key = `${themeName}|${s.colourBlind}`;
    if (key !== this.terrainKey) {
      this.terrainKey = key;
      this.theme = themeFor(themeName);
      this.terrain = terrainFor(themeName, s.colourBlind);
      this.litParticles.clear();
      this.glowParticles.clear();
    }

    // Camera (with shake).
    const cam = game.camera;
    const jx = cam.shake ? Math.round((Math.random() * 2 - 1) * cam.shake) : 0;
    const jy = cam.shake ? Math.round((Math.random() * 2 - 1) * cam.shake) : 0;
    const cx = Math.round(cam.x) + jx;
    const cy = Math.round(cam.y) + jy;
    this.world.position.set(-cx, -cy);
    this.glowWorld.position.set(-cx, -cy);

    const x0 = Math.max(0, Math.floor(cx / TILE) - 1);
    const x1 = Math.min(COLS - 1, Math.ceil((cx + VIEW_W) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(cy / TILE) - 1);
    const y1 = Math.min(ROWS - 1, Math.ceil((cy + VIEW_H) / TILE) + 1);

    const physTick = Math.floor(run.tick / PHYS_TICKS);
    const alpha = game.alpha;
    const frame = {
      gem: Math.floor(now / 160) % 4,
      demon: Math.floor(now / 230) % 2,
      spirit: Math.floor(now / 170) % 4,
      crack: Math.floor(now / 90) % 2,
      exit: physTick % 2,
    };
    const exitTex = s.colourBlind ? this.tex.exitCB : this.tex.exit;
    const lit = s.lighting && this.gpu;

    this.floors.begin();
    this.ground.begin();
    this.objects.begin();
    this.glows.begin();
    this.lights.begin();

    for (const fx of game.takeEffects()) this.spawnEffect(fx, now);
    this.trackTunnels(run);

    const diamonds: [number, number][] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = world.grid[y]![x]!;
        const v = cellVariant(x, y, VARIANTS);
        if (t === T.WALL) {
          this.ground
            .next(this.terrain.wall[v]![wallMask(world.grid, x, y)]!)
            .position.set(x * TILE, y * TILE);
          continue;
        }
        if (t === T.BRITTLE) {
          this.ground.next(this.terrain.brittle[v]!).position.set(x * TILE, y * TILE);
          continue;
        }
        const open = isPlayerFloor(t) || this.tunnel[y * COLS + x] === 1;
        this.floors
          .next((open ? this.terrain.floor : this.terrain.pocket)[v]![floorMask(world.grid, x, y)]!)
          .position.set(x * TILE, y * TILE);
        if (t === T.DIRT) {
          this.ground
            .next(this.terrain.dirt[v]![dirtMask(world.grid, x, y, this.isTunnel)]!)
            .position.set(x * TILE, y * TILE);
          continue;
        }
        if (t === T.EMPTY) continue;
        this.drawObject(
          t,
          x,
          y,
          run.motions.get(y * COLS + x),
          run.tick,
          alpha,
          frame,
          exitTex,
          world.exit.open,
          world.primed[y]![x]!,
          physTick,
          now,
        );
        if (t === T.DIAMOND) diamonds.push([x, y]);
        if (lit) this.objectLight(t, x, y, world.exit.open, now);
      }
    }

    // Player.
    const [ppx, ppy] = this.drawPlayer(game, now, alpha, menu);

    // Ambient particles, portal swirl, diamond glints.
    this.ambient(game, dt, cx, cy, diamonds, world, menu);

    this.floors.end();
    this.ground.end();
    this.objects.end();
    this.glows.end();

    // Lighting.
    this.lightSprite.visible = lit;
    this.glows.container.visible = lit;
    if (lit) {
      const amb = (row: number): number =>
        lerpColour(this.theme.ambientTop, this.theme.ambientDeep, clamp01(row / ROWS));
      const boost = menu ? 0.35 : 0;
      this.ambientTop.tint = lerpColour(amb(cy / TILE), 0xffffff, boost);
      this.ambientDeep.tint = lerpColour(amb((cy + VIEW_H) / TILE), 0xffffff, boost);
      if (!menu && game.screen !== 'dying') {
        const flicker = 1 + Math.sin(now / 90) * 0.015 + Math.sin(now / 37) * 0.01;
        this.light(ppx, ppy, 5.2 * flicker, this.theme.lamp, 1);
      }
      this.lights.end();
      this.lights.container.position.set(-cx, -cy);
      this.app.renderer.render({ container: this.lightScene, target: this.lightRT, clear: true });
    } else {
      this.lights.end();
    }

    this.litParticles.update(dt);
    this.glowParticles.update(dt);
    this.updateFloaters(dt);
    this.drawOverlay(game, now, ppx - cx, ppy - cy);

    if (this.crt && s.crt) this.crt.time = now / 1000;
    this.app.render();
  }

  private readonly isTunnel = (x: number, y: number): boolean =>
    x < 0 || y < 0 || x >= COLS || y >= ROWS ? false : this.tunnel[y * COLS + x] === 1;

  /** Mark every open cell (and the player's) as tunnel; once open, always drawn as tunnel. */
  private trackTunnels(run: Game['run']): void {
    if (run !== this.tunnelRun) {
      this.tunnelRun = run;
      this.tunnel.fill(0);
      this.tunnelTick = -1;
    }
    if (run.tick === this.tunnelTick) return;
    this.tunnelTick = run.tick;
    const g = run.world.grid;
    for (let y = 0; y < ROWS; y++) {
      const row = g[y]!;
      for (let x = 0; x < COLS; x++) if (isPlayerFloor(row[x]!)) this.tunnel[y * COLS + x] = 1;
    }
    const p = run.world.player;
    this.tunnel[p.y * COLS + p.x] = 1;
  }

  // ---------------------------------------------------------------- objects

  private drawObject(
    t: Tile,
    x: number,
    y: number,
    motion: ActiveMotion | undefined,
    tick: number,
    alpha: number,
    frame: { gem: number; demon: number; spirit: number; crack: number; exit: number },
    exitTex: SharedTextures['exit'],
    exitOpen: boolean,
    primed: boolean,
    physTick: number,
    now: number,
  ): void {
    let tex: Texture;
    switch (t) {
      case T.ROCK:
        tex = this.tex.rock;
        break;
      case T.EGG:
        tex = this.tex.egg;
        break;
      case T.CRACK:
        tex = this.tex.crack[frame.crack]!;
        break;
      case T.DIAMOND:
        tex = this.tex.diamond[frame.gem]!;
        break;
      case T.MONSTER:
        tex = this.tex.demon[frame.demon]!;
        break;
      case T.SPIRIT:
        tex = this.tex.spirit[frame.spirit]!;
        break;
      case T.KEY:
        tex = this.tex.key;
        break;
      case T.SAFE:
        tex = this.tex.safe;
        break;
      case T.CAGE:
        tex = this.tex.cage;
        break;
      case T.EXIT:
        tex = exitOpen ? exitTex.open[frame.exit]! : exitTex.closed;
        break;
      case T.KEY_RED:
      case T.KEY_BLUE:
      case T.KEY_YELLOW:
        tex = this.tex.colourKeys[keyColour(t)]!;
        break;
      case T.DOOR_RED:
      case T.DOOR_BLUE:
      case T.DOOR_YELLOW:
        tex = this.tex.doors[keyColour(t)]!;
        break;
      case T.DYNAMITE:
        tex = this.tex.dynamite;
        break;
      case T.CHARGE:
        tex = this.tex.charge[frame.crack]!;
        break;
      case T.TIME:
        tex = this.tex.timeCrystal[Math.floor(now / 600) % 2]!;
        break;
      case T.BOULDER:
        tex = this.tex.boulder;
        break;
      case T.TELEPORT:
        tex = this.tex.teleport[Math.floor(now / 110) % 4]!;
        break;
      case T.GATE_N:
      case T.GATE_E:
      case T.GATE_S:
      case T.GATE_W:
        tex = this.tex.gates[t - T.GATE_N]!;
        break;
      case T.ICE:
        tex = this.tex.ice;
        break;
      case T.FUNGUS:
        tex = this.tex.fungus[Math.floor(now / 420 + (x + y) * 0.37) % 2]!;
        break;
      case T.BURROWER: {
        const k = y * COLS + x;
        if (motion?.kind === 'burrower') this.burrowerLeft.set(k, motion.tx < motion.fx);
        const left = this.burrowerLeft.get(k) ?? false;
        tex = this.tex.burrower[left ? 'left' : 'right'][Math.floor(now / 90) % 2]!;
        break;
      }
      case T.SENTRY:
        tex = this.tex.sentry[Math.floor(now / 450) % 2]!;
        break;
      default:
        return;
    }
    const sp = this.objects.next(tex);
    sp.anchor.set(0.5);
    let px = x * TILE + HALF;
    let py = y * TILE + HALF;

    const moving =
      motion &&
      ((motion.kind === 'monster' && t === T.MONSTER) ||
        (motion.kind === 'spirit' && t === T.SPIRIT) ||
        (motion.kind === 'burrower' && t === T.BURROWER) ||
        (motion.kind === 'sentry' && t === T.SENTRY) ||
        ((motion.kind === 'fall' || motion.kind === 'roll' || motion.kind === 'push') &&
          (t === T.ROCK || t === T.EGG || t === T.BOULDER)));
    if (moving) {
      const p = clamp01((tick - motion.start + alpha) / motion.ticks);
      px = (motion.fx + (motion.tx - motion.fx) * p) * TILE + HALF;
      py = (motion.fy + (motion.ty - motion.fy) * p) * TILE + HALF;
      if (motion.kind === 'roll' || motion.kind === 'push') {
        sp.rotation = Math.sign(motion.tx - motion.fx) * (Math.PI / 2) * p;
      }
      if (t === T.MONSTER && motion.tx < motion.fx) sp.scale.x = -1;
    } else if (primed && (t === T.ROCK || t === T.EGG || t === T.BOULDER)) {
      sp.rotation = physTick % 2 ? 0.09 : -0.09; // wobble warning
    }

    // Landing squash.
    const landed = this.landings.get(y * COLS + x);
    if (landed !== undefined && (t === T.ROCK || t === T.CRACK || t === T.BOULDER)) {
      const k = (now - landed) / 200;
      if (k < 1) {
        const sq = Math.sin(k * Math.PI) * 0.14;
        sp.scale.set(1 + sq, 1 - sq);
        py += sq * HALF;
      } else this.landings.delete(y * COLS + x);
    }
    if (t === T.SPIRIT) sp.alpha = 0.9;
    sp.position.set(px, py);

    if (this.settings.lighting && this.gpu) this.objectGlow(t, px, py, frame.gem, exitOpen, now);
  }

  private objectGlow(
    t: Tile,
    px: number,
    py: number,
    gem: number,
    exitOpen: boolean,
    now: number,
  ): void {
    const glow = (size: number, tint: number, a: number): void => {
      const g = this.glows.next(this.tex.fx.soft);
      g.anchor.set(0.5);
      g.position.set(px, py);
      g.setSize(size * TILE, size * TILE);
      g.tint = tint;
      g.alpha = a;
    };
    if (t === T.DIAMOND) glow(1.5, 0x59f0ff, 0.12 + (gem === 2 ? 0.08 : 0));
    else if (t === T.EXIT && exitOpen) {
      glow(2.6, this.settings.colourBlind ? 0x7ec8ff : 0x2affc0, 0.28 + Math.sin(now / 180) * 0.08);
    } else if (t === T.SPIRIT) glow(1.6, 0x7fe7ff, 0.2);
    else if (t === T.TELEPORT) glow(1.7, 0xc060f0, 0.22 + Math.sin(now / 150) * 0.06);
    else if (t === T.TIME) glow(1.4, 0xffb347, 0.2);
    else if (t === T.CHARGE) glow(1.6, 0xff8a30, 0.25 + Math.random() * 0.15);
    else if (keyColour(t) >= 0 && t >= T.KEY_RED && t <= T.KEY_YELLOW) {
      glow(1.3, KEY_TINTS[keyColour(t)]!, 0.18);
    } else if (t === T.KEY) glow(1.4, 0xffd24a, 0.2);
  }

  private objectLight(t: Tile, x: number, y: number, exitOpen: boolean, now: number): void {
    const lx = x * TILE + HALF;
    const ly = y * TILE + HALF;
    switch (t) {
      case T.DIAMOND:
        return this.light(lx, ly, 1.4, 0x59f0ff, 0.55);
      case T.EXIT:
        return this.light(
          lx,
          ly,
          exitOpen ? 3.2 + Math.sin(now / 200) * 0.2 : 1.6,
          this.settings.colourBlind ? 0x7ec8ff : 0x2affc0,
          exitOpen ? 0.95 : 0.35,
        );
      case T.SPIRIT:
        return this.light(lx, ly, 2, 0x7fe7ff, 0.6);
      case T.MONSTER:
        return this.light(lx, ly, 1.6, 0xff4040, 0.5);
      case T.CRACK:
        return this.light(lx, ly, 1.2, 0xff3020, 0.35 + Math.random() * 0.2);
      case T.KEY:
        return this.light(lx, ly, 1.8, 0xffd24a, 0.7);
      case T.SAFE:
        return this.light(lx, ly, 1.1, 0x7aa3d8, 0.3);
      case T.CHARGE:
        return this.light(lx, ly, 2.3 + Math.random() * 0.3, 0xff9a40, 0.85);
      case T.TELEPORT:
        return this.light(lx, ly, 1.9, 0xc060f0, 0.6);
      case T.TIME:
        return this.light(lx, ly, 1.6, 0xffb347, 0.6);
      case T.FUNGUS:
        return this.light(lx, ly, 1.0, 0x6ee08a, 0.28);
      case T.SENTRY:
        return this.light(lx, ly, 1.4, 0xff4040, 0.45);
      case T.KEY_RED:
      case T.KEY_BLUE:
      case T.KEY_YELLOW:
        return this.light(lx, ly, 1.5, KEY_TINTS[keyColour(t)]!, 0.55);
      case T.DOOR_RED:
      case T.DOOR_BLUE:
      case T.DOOR_YELLOW:
        return this.light(lx, ly, 1.0, KEY_TINTS[keyColour(t)]!, 0.25);
    }
  }

  /** Add a light to the lightmap. Positions are world pixels; radius is in tiles. */
  private light(x: number, y: number, radius: number, tint: number, a: number): void {
    const l = this.lights.next(this.tex.fx.soft);
    l.anchor.set(0.5);
    l.position.set(x, y);
    l.setSize(radius * 2 * TILE, radius * 2 * TILE);
    l.tint = tint;
    l.alpha = a;
  }

  // ---------------------------------------------------------------- player

  /** Draws the player and returns its centre in world pixels. */
  private drawPlayer(game: Game, now: number, alpha: number, menu: boolean): [number, number] {
    const run = game.run;
    const sp = this.player;
    const { x, y } = run.world.player;
    sp.visible = !menu;
    sp.rotation = 0;
    sp.scale.set(1);
    sp.alpha = 1;
    let px = x * TILE + HALF;
    let py = y * TILE + HALF;
    if (menu) return [px, py];

    const tx = this.tex;
    if (game.screen === 'dying') {
      const f = Math.min(3, Math.floor(game.deathElapsed / DEATH_FRAME_MS));
      sp.texture = tx.death[f]!;
      sp.position.set(px, py);
      return [px, py];
    }

    if (game.screen === 'exiting' || game.screen === 'cleared') {
      // Hop towards the portal, then spin down into it.
      const e = now - game.exitT;
      const ex = run.world.exit.x * TILE + HALF;
      const ey = run.world.exit.y * TILE + HALF;
      const k = easeOut(clamp01(e / 450));
      px += (ex - px) * k;
      py += (ey - py) * k - Math.sin(clamp01(e / 450) * Math.PI) * TILE * 0.5;
      const shrink = clamp01((e - 450) / 450);
      sp.texture = tx.cheer[Math.floor(now / 140) % 2]!;
      sp.scale.set(1 - shrink);
      sp.rotation = shrink * Math.PI * 3;
      sp.position.set(px, py);
      if (e < 900 && Math.random() < 0.5) {
        this.burst(px, py, 1, {
          tex: tx.fx.spark,
          tints: [0xffffff, 0xffd24a, 0x2affc0],
          speed: [60, 140],
          life: 500,
          additive: true,
          scale: [0.6, 0],
        });
      }
      return [px, py];
    }

    const pm = run.playerMotion;
    const p = pm ? clamp01((run.tick - pm.start + alpha) / MOVE_TICKS) : 1;
    if (pm && p < 1) {
      px = (pm.fx + (x - pm.fx) * p) * TILE + HALF;
      py = (pm.fy + (y - pm.fy) * p) * TILE + HALF;
    }
    const sideways = run.facing === 'left' || run.facing === 'right';
    const walking = now - game.lastStepT < 200 || p < 1;
    if (walking) {
      py -= Math.abs(Math.sin(p * Math.PI)) * 3;
      if (pm?.kind === 'push' && sideways) {
        sp.texture = tx.push[run.facing as 'left' | 'right'][run.walkPhase]!;
      } else if (pm?.kind === 'dig' && sideways) {
        sp.texture = tx.dig[run.facing as 'left' | 'right'][p < 0.5 ? 0 : 1]!;
      } else {
        sp.texture = tx.alien[run.facing][run.walkPhase]!;
      }
    } else {
      const idle = now - Math.max(game.lastStepT, game.attemptStartT);
      let face = run.facing;
      if (idle > 4000) {
        face = (['down', 'left', 'down', 'right'] as const)[Math.floor(idle / 1400) % 4]!;
      }
      const blink = face === 'down' && now % 3400 < 160;
      sp.texture = blink ? tx.alien.blink : tx.alien[face][0]!;
      const breath = Math.sin(now / 420) * 0.02;
      sp.scale.set(1 - breath / 2, 1 + breath);
      py -= breath * HALF;
    }
    sp.position.set(px, py);
    return [px, py];
  }

  // ---------------------------------------------------------------- particles

  private burst(
    x: number,
    y: number,
    n: number,
    o: {
      tex: Texture;
      tints: number[];
      speed: [number, number];
      life: number;
      gravity?: number;
      additive?: boolean;
      scale?: [number, number];
      up?: number;
      spin?: boolean;
      lit?: boolean;
      drag?: number;
    },
  ): void {
    const count = this.settings.reducedMotion ? Math.ceil(n / 2) : n;
    const sys = o.lit ? this.litParticles : this.glowParticles;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rand(o.speed[0], o.speed[1]);
      sys.emit({
        texture: o.tex,
        x: x + rand(-6, 6),
        y: y + rand(-6, 6),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - (o.up ?? 0),
        ay: o.gravity ?? 0,
        drag: o.drag ?? 0.15,
        life: o.life * rand(0.7, 1.2),
        tint: pick(o.tints),
        scale: o.scale?.[0] ?? 1,
        scaleEnd: o.scale?.[1] ?? 0,
        additive: o.additive,
        rotation: Math.random() * Math.PI,
        spin: o.spin ? rand(-10, 10) : 0,
        fadeLate: true,
      });
    }
  }

  private flashAt(x: number, y: number, tint: number, size: number): void {
    this.glowParticles.emit({
      texture: this.tex.fx.soft,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 220,
      tint,
      scale: (size * TILE) / 128,
      scaleEnd: (size * TILE * 1.4) / 128,
      alpha: 0.9,
      additive: true,
    });
  }

  private ringAt(x: number, y: number, tint: number, size: number): void {
    this.glowParticles.emit({
      texture: this.tex.fx.ring,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 380,
      tint,
      scale: 0.3,
      scaleEnd: (size * TILE) / 64,
      additive: true,
    });
  }

  private spawnEffect(fx: Effect, now: number): void {
    const x = fx.x * TILE + HALF;
    const y = fx.y * TILE + HALF;
    const f = this.tex.fx;
    const d = this.theme.dirt;
    switch (fx.kind) {
      case 'dust':
        this.landings.set(fx.y * COLS + fx.x, now);
        this.burst(x, y + 24, 9, {
          tex: f.soft,
          tints: [hex(d.pebble), 0x8a8070],
          speed: [20, 70],
          life: 550,
          scale: [0.12, 0.3],
          up: 30,
          lit: true,
          drag: 0.1,
        });
        return;
      case 'dig':
        this.burst(x, y, 9, {
          tex: f.pixel,
          tints: [hex(d.base), hex(d.light), hex(d.dark), hex(d.pebble)],
          speed: [60, 170],
          life: 520,
          gravity: 700,
          scale: [2.4, 1.2],
          up: 90,
          spin: true,
          lit: true,
          drag: 0.5,
        });
        return;
      case 'collect':
        this.burst(x, y, 14, {
          tex: f.spark,
          tints: [0x59f0ff, 0xc8fbff, 0xffffff],
          speed: [80, 220],
          life: 520,
          additive: true,
          scale: [0.9, 0],
          drag: 0.04,
        });
        this.ringAt(x, y, 0x59f0ff, 1.3);
        this.floatText(x, y, `+${SCORE.gem}`, 0x9ef6ff);
        return;
      case 'key':
        this.burst(x, y, 20, {
          tex: f.spark,
          tints: [0xffd24a, 0xfff2b0, 0xffffff],
          speed: [90, 260],
          life: 650,
          additive: true,
          scale: [1, 0],
          drag: 0.04,
        });
        this.ringAt(x, y, 0xffd24a, 2);
        this.floatText(x, y, `+${SCORE.key}`, 0xffd24a);
        return;
      case 'shatter':
        this.flashAt(x, y, 0xc8fbff, 1.2);
        this.burst(x, y, 16, {
          tex: f.shard,
          tints: [0x59f0ff, 0xc8fbff, 0x1a7f97],
          speed: [100, 260],
          life: 650,
          gravity: 600,
          additive: true,
          scale: [1.4, 0.6],
          up: 80,
          spin: true,
          drag: 0.4,
        });
        return;
      case 'hatch':
        this.flashAt(x, y, 0xff5040, 1.6);
        this.burst(x, y, 12, {
          tex: f.pixel,
          tints: [0xf2e3b8, 0xfff8e0, 0xb09a63],
          speed: [80, 200],
          life: 600,
          gravity: 700,
          scale: [2.4, 1.4],
          up: 100,
          spin: true,
          lit: true,
          drag: 0.4,
        });
        return;
      case 'squash':
        this.burst(x, y, 18, {
          tex: f.pixel,
          tints: [0xb3202a, 0x6e0f16, 0xe0555c, 0x7fe7ff],
          speed: [80, 220],
          life: 600,
          gravity: 800,
          scale: [2.6, 1.2],
          up: 60,
          lit: true,
          drag: 0.4,
        });
        this.floatText(x, y, `+${SCORE.squash}`, 0xff8a6a);
        return;
      case 'cage':
        this.burst(x, y, 20, {
          tex: f.soft,
          tints: [0x7fe7ff, 0xd8f9ff],
          speed: [20, 70],
          life: 900,
          additive: true,
          scale: [0.25, 0],
          up: 110,
          drag: 0.3,
        });
        this.ringAt(x, y, 0x7fe7ff, 1.6);
        this.floatText(x, y, `+${SCORE.cage}`, 0x9ef6ff);
        return;
      case 'explode':
        this.flashAt(x, y, 0xffc070, 3.2);
        this.ringAt(x, y, 0xffa040, 3.5);
        this.burst(x, y, 26, {
          tex: f.spark,
          tints: [0xffd24a, 0xff8a30, 0xffffff],
          speed: [120, 380],
          life: 650,
          additive: true,
          scale: [1.2, 0],
          drag: 0.08,
        });
        this.burst(x, y, 22, {
          tex: f.pixel,
          tints: [hex(d.base), hex(d.dark), 0x8a8a96, 0x5a5a64],
          speed: [80, 300],
          life: 800,
          gravity: 700,
          scale: [3, 1.5],
          up: 160,
          spin: true,
          lit: true,
          drag: 0.5,
        });
        this.burst(x, y, 12, {
          tex: f.soft,
          tints: [0x6a6056, 0x4a4440],
          speed: [20, 90],
          life: 1400,
          scale: [0.5, 1.1],
          up: 40,
          lit: true,
          drag: 0.2,
        });
        return;
      case 'teleport':
        this.flashAt(x, y, 0xe8a0ff, 1.8);
        this.ringAt(x, y, 0xc060f0, 2);
        this.burst(x, y, 16, {
          tex: f.spark,
          tints: [0xc060f0, 0xffd8ff, 0xffffff],
          speed: [60, 180],
          life: 500,
          additive: true,
          scale: [0.9, 0],
          drag: 0.05,
        });
        return;
      case 'door':
        this.burst(x, y, 18, {
          tex: f.pixel,
          tints: [0xc8c8d0, 0x8a8a96, 0xffd24a],
          speed: [60, 200],
          life: 600,
          gravity: 500,
          scale: [2.4, 1],
          up: 60,
          spin: true,
          lit: true,
          drag: 0.4,
        });
        this.ringAt(x, y, 0xffffff, 1.4);
        return;
      case 'time':
        this.burst(x, y, 16, {
          tex: f.spark,
          tints: [0xffb347, 0x7fe7ff, 0xffffff],
          speed: [70, 200],
          life: 600,
          additive: true,
          scale: [1, 0],
          drag: 0.05,
        });
        this.ringAt(x, y, 0xffb347, 1.6);
        this.floatText(x, y, '+15s', 0xffd27a);
        return;
      case 'fungus':
        this.burst(x, y, 10, {
          tex: f.spark,
          tints: [0x7ee08f, 0xd4ff9a, 0x59f0ff],
          speed: [40, 140],
          life: 600,
          additive: true,
          scale: [0.9, 0],
          drag: 0.05,
        });
        return;
      case 'pickup':
        this.burst(x, y, 10, {
          tex: f.spark,
          tints: [0xff6a5a, 0xffd24a],
          speed: [60, 160],
          life: 450,
          additive: true,
          scale: [0.8, 0],
          drag: 0.05,
        });
        return;
      case 'portal': {
        const tint = this.settings.colourBlind ? 0x7ec8ff : 0x2affc0;
        this.flashAt(x, y, tint, 3);
        this.ringAt(x, y, tint, 4);
        this.burst(x, y, 30, {
          tex: f.spark,
          tints: [tint, 0xffffff],
          speed: [120, 320],
          life: 800,
          additive: true,
          scale: [1, 0],
          drag: 0.05,
        });
        return;
      }
    }
  }

  private ambient(
    game: Game,
    dt: number,
    cx: number,
    cy: number,
    diamonds: [number, number][],
    world: Game['run']['world'],
    menu: boolean,
  ): void {
    if (this.settings.reducedMotion) return;
    const th = this.theme;
    // Floating motes.
    this.moteClock += dt;
    while (this.moteClock > 140) {
      this.moteClock -= 140;
      const x = cx + Math.random() * VIEW_W;
      const y = cy + Math.random() * VIEW_H;
      const ember = th.motes === 'embers';
      this.glowParticles.emit({
        texture: ember ? this.tex.fx.pixel : this.tex.fx.soft,
        x,
        y,
        vx: rand(-8, 8),
        vy: ember ? rand(-40, -15) : th.motes === 'frost' ? rand(5, 15) : rand(-6, 6),
        life: rand(2500, 4500),
        tint: th.moteColour,
        scale: ember ? rand(0.6, 1.2) : rand(0.03, 0.07),
        scaleEnd: ember ? 0.2 : rand(0.03, 0.07),
        alpha: ember ? 0.9 : th.motes === 'spores' ? 0.5 : 0.3,
        additive: ember || th.motes === 'spores',
      });
    }
    if (menu) return;
    // Diamond glints.
    this.glintClock += dt;
    if (this.glintClock > 220 && diamonds.length) {
      this.glintClock = 0;
      const [gx, gy] = pick(diamonds);
      this.glowParticles.emit({
        texture: this.tex.fx.spark,
        x: gx * TILE + rand(14, 46),
        y: gy * TILE + rand(10, 40),
        vx: 0,
        vy: 0,
        life: 420,
        scale: 1.1,
        scaleEnd: 0,
        spin: 3,
        additive: true,
      });
    }
    // Portal swirl.
    if (world.exit.open && game.screen === 'play') {
      this.portalClock += dt;
      const ex = world.exit.x * TILE + HALF;
      const ey = world.exit.y * TILE + HALF;
      const onScreen =
        ex > cx - TILE && ex < cx + VIEW_W + TILE && ey > cy - TILE && ey < cy + VIEW_H + TILE;
      while (onScreen && this.portalClock > 60) {
        this.portalClock -= 60;
        const a = Math.random() * Math.PI * 2;
        const r = TILE * 0.9;
        this.glowParticles.emit({
          texture: this.tex.fx.pixel,
          x: ex + Math.cos(a) * r,
          y: ey + Math.sin(a) * r,
          vx: -Math.cos(a) * 70 - Math.sin(a) * 60,
          vy: -Math.sin(a) * 70 + Math.cos(a) * 60,
          life: 650,
          tint: this.settings.colourBlind ? 0x7ec8ff : 0x2affc0,
          scale: 1.5,
          scaleEnd: 0.2,
          additive: true,
        });
      }
      if (!onScreen) this.portalClock = 0;
    }
  }

  // ---------------------------------------------------------------- text

  private floatText(x: number, y: number, label: string, colour: number): void {
    const f = this.floatPool.pop() ?? {
      text: new Text({ text: '', style: this.style(20, 0xffffff) }),
      x: 0,
      y: 0,
      age: 0,
    };
    f.text.text = label;
    f.text.style.fill = colour;
    f.text.anchor.set(0.5);
    f.text.visible = true;
    f.x = x;
    f.y = y - 10;
    f.age = 0;
    if (!f.text.parent) this.floaters.addChild(f.text);
    this.floatLive.push(f);
  }

  private updateFloaters(dt: number): void {
    const LIFE = 900;
    this.floatLive = this.floatLive.filter((f) => {
      f.age += dt;
      if (f.age >= LIFE) {
        f.text.visible = false;
        this.floatPool.push(f);
        return false;
      }
      const t = f.age / LIFE;
      f.text.position.set(f.x, f.y - easeOut(t) * 44);
      f.text.alpha = Math.min(1, (1 - t) * 3);
      f.text.scale.set(t < 0.15 ? 0.6 + (t / 0.15) * 0.5 : 1.1 - Math.min(0.1, t));
      return true;
    });
  }

  // ---------------------------------------------------------------- overlay

  private drawOverlay(game: Game, now: number, sx: number, sy: number): void {
    const menu = game.screen === 'menu' || game.screen === 'editor';

    // Survey map.
    const showMap = game.mapView && game.screen === 'play';
    this.mapLayer.visible = showMap;
    if (showMap) this.drawMap(game, now);

    // Message banner.
    const msg = !menu && game.message ? game.message.toUpperCase() : '';
    this.bannerBar.visible = this.bannerText.visible = !!msg;
    if (msg) {
      if (this.bannerText.text !== msg) this.bannerText.text = msg;
      this.bannerBar
        .clear()
        .rect(0, VIEW_H - 34, VIEW_W, 34)
        .fill({ color: 0x000000, alpha: 0.72 });
    }

    // Replay tag.
    this.replayTag.visible = game.mode === 'replay' && !menu;
    const dot = this.replayTag.getChildByLabel('dot');
    if (dot) dot.visible = Math.floor(now / 600) % 2 === 1;

    // Level title card.
    const it = now - game.levelIntroT;
    this.introCard.visible = !menu && it >= 0 && it < INTRO_CARD_MS && game.mode !== 'replay';
    if (this.introCard.visible) {
      const level = game.level;
      this.introLevel.text = game.mode === 'test' ? 'TEST PLAY' : `LEVEL ${game.levelIndex + 1}`;
      this.introName.text = level.def.name.toUpperCase();
      const inT = clamp01(it / 350);
      const outT = clamp01((it - (INTRO_CARD_MS - 450)) / 450);
      const slide = this.settings.reducedMotion ? 0 : (1 - easeOut(inT)) * 30 - easeOut(outT) * 20;
      this.introCard.alpha = inT * (1 - outT);
      this.introLevel.position.set(VIEW_W / 2, VIEW_H * 0.28 + slide);
      this.introName.position.set(VIEW_W / 2, VIEW_H * 0.28 + 36 + slide);
    }

    // Iris (or fade, with reduced motion) for starting, dying and exiting.
    let closed = 0; // 0 = fully open, 1 = fully closed
    if (!menu) {
      const sinceStart = now - game.attemptStartT;
      if (sinceStart < IRIS_OPEN_MS) closed = 1 - easeOut(sinceStart / IRIS_OPEN_MS);
      if (game.screen === 'dying') {
        closed = Math.max(
          closed,
          clamp01((game.deathElapsed - (DEATH_MS - IRIS_CLOSE_MS)) / IRIS_CLOSE_MS),
        );
      }
      if (game.screen === 'exiting') {
        closed = Math.max(
          closed,
          clamp01((now - game.exitT - (EXIT_MS - IRIS_CLOSE_MS)) / IRIS_CLOSE_MS),
        );
      }
      if (game.screen === 'cleared') closed = 0.55;
    }
    this.iris.visible = closed > 0;
    if (closed > 0) {
      this.iris.clear();
      if (this.settings.reducedMotion || game.screen === 'cleared') {
        this.iris.rect(0, 0, VIEW_W, VIEW_H).fill({ color: 0x000000, alpha: closed });
      } else {
        const maxR = Math.hypot(VIEW_W, VIEW_H);
        const r = Math.max(0.01, (1 - closed) * maxR);
        this.iris
          .rect(-10, -10, VIEW_W + 20, VIEW_H + 20)
          .fill(0x000000)
          .circle(sx, sy, r)
          .cut();
      }
    }
  }

  private drawMap(game: Game, now: number): void {
    const run = game.run;
    const world = run.world;
    const mt = Math.min(Math.floor((VIEW_W - 40) / COLS), Math.floor((VIEW_H - 90) / ROWS));
    const w = COLS * mt;
    const h = ROWS * mt;
    const mx = (VIEW_W - w) / 2;
    const my = (VIEW_H - h) / 2 - 6;
    const blink = Math.floor(now / 300) % 2;
    const key = run.tick * 2 + blink;
    if (key === this.mapTick) return;
    this.mapTick = key;

    const th = this.theme;
    const cb = this.settings.colourBlind;
    const colour: Partial<Record<Tile, number>> = {
      [T.DIRT]: hex(th.dirt.base),
      [T.WALL]: cb ? 0x7d8894 : hex(th.wall.brick),
      [T.ROCK]: 0x9a9aa6,
      [T.DIAMOND]: 0x59f0ff,
      [T.EGG]: 0xf2e3b8,
      [T.CRACK]: 0xff6040,
      [T.MONSTER]: 0xff3040,
      [T.KEY]: 0xffd24a,
      [T.SAFE]: 0x3f6fb0,
      [T.SPIRIT]: 0xd8f9ff,
      [T.CAGE]: 0xc7a445,
      [T.EXIT]: world.exit.open ? (cb ? 0x7ec8ff : 0x2affc0) : 0x0a4d3a,
      [T.TELEPORT]: 0xc060f0,
      [T.KEY_RED]: KEY_TINTS[0],
      [T.KEY_BLUE]: KEY_TINTS[1],
      [T.KEY_YELLOW]: KEY_TINTS[2],
      [T.DOOR_RED]: 0x8a1e1e,
      [T.DOOR_BLUE]: 0x1a3a86,
      [T.DOOR_YELLOW]: 0x8f6a12,
      [T.DYNAMITE]: 0xc8282a,
      [T.CHARGE]: 0xff9a40,
      [T.BRITTLE]: cb ? 0xa4aeb8 : hex(th.wall.light),
      [T.FUNGUS]: 0x3fae6a,
      [T.TIME]: 0xffb347,
      [T.BOULDER]: 0x5a5a68,
      [T.GATE_N]: 0x2a2e38,
      [T.GATE_E]: 0x2a2e38,
      [T.GATE_S]: 0x2a2e38,
      [T.GATE_W]: 0x2a2e38,
      [T.ICE]: 0x9ad4f0,
      [T.BURROWER]: 0xd0905a,
      [T.SENTRY]: 0xff6060,
    };
    const g = this.map.clear();
    g.rect(0, 0, VIEW_W, VIEW_H).fill({ color: 0x000208, alpha: 0.9 });
    g.rect(mx - 4, my - 4, w + 8, h + 8).stroke({ color: 0x3a3f47, width: 2 });
    g.rect(mx, my, w, h).fill(hex(th.floor.base));
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = colour[world.grid[y]![x]!];
        if (c !== undefined) g.rect(mx + x * mt, my + y * mt, mt, mt).fill(c);
      }
    }
    if (blink) {
      g.rect(mx + world.player.x * mt - 2, my + world.player.y * mt - 2, mt + 4, mt + 4).fill(
        0xffb347,
      );
    }
    const cam = game.camera;
    g.rect(
      mx + (cam.x / TILE) * mt,
      my + (cam.y / TILE) * mt,
      (VIEW_W / TILE) * mt,
      (VIEW_H / TILE) * mt,
    ).stroke({
      color: 0x57ff8a,
      width: 2,
    });
    if (!this.mapLabels) {
      const title = new Text({ text: 'SURVEY MAP', style: this.style(18, 0xffb347) });
      const hint = new Text({
        text: 'TIME IS STILL RUNNING — PRESS M TO CLOSE',
        style: this.style(13, 0xff5d5d),
      });
      title.anchor.set(0.5, 1);
      hint.anchor.set(0.5, 0);
      this.mapLayer.addChild(title, hint);
      this.mapLabels = [title, hint];
    }
    this.mapLabels[0].position.set(VIEW_W / 2, my - 8);
    this.mapLabels[1].position.set(VIEW_W / 2, my + h + 10);
  }

  private mapLabels: [Text, Text] | null = null;
}
