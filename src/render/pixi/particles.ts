import { Container, Sprite, type Texture } from 'pixi.js';

export interface ParticleSpec {
  texture: Texture;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Acceleration (px/s²), e.g. gravity. */
  ax?: number;
  ay?: number;
  /** Velocity multiplier per second (air drag). */
  drag?: number;
  life: number;
  tint?: number;
  scale?: number;
  scaleEnd?: number;
  alpha?: number;
  /** Fade out over the whole life (default) or only at the end. */
  fadeLate?: boolean;
  rotation?: number;
  spin?: number;
  additive?: boolean;
}

interface Live extends Required<Omit<ParticleSpec, 'texture'>> {
  sprite: Sprite;
  age: number;
}

/** A pooled, world-space particle system. Sprites are reused, never destroyed. */
export class Particles {
  readonly container = new Container();
  private live: Live[] = [];
  private pool: Sprite[] = [];

  constructor(private readonly max = 900) {}

  get count(): number {
    return this.live.length;
  }

  emit(p: ParticleSpec): void {
    if (this.live.length >= this.max) return;
    const sprite = this.pool.pop() ?? new Sprite();
    sprite.texture = p.texture;
    sprite.anchor.set(0.5);
    sprite.visible = true;
    sprite.blendMode = p.additive ? 'add' : 'normal';
    sprite.tint = p.tint ?? 0xffffff;
    if (!sprite.parent) this.container.addChild(sprite);
    this.live.push({
      sprite,
      age: 0,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      ax: p.ax ?? 0,
      ay: p.ay ?? 0,
      drag: p.drag ?? 1,
      life: p.life,
      tint: p.tint ?? 0xffffff,
      scale: p.scale ?? 1,
      scaleEnd: p.scaleEnd ?? p.scale ?? 1,
      alpha: p.alpha ?? 1,
      fadeLate: p.fadeLate ?? false,
      rotation: p.rotation ?? 0,
      spin: p.spin ?? 0,
      additive: p.additive ?? false,
    });
  }

  update(dtMs: number): void {
    const dt = dtMs / 1000;
    let i = 0;
    while (i < this.live.length) {
      const p = this.live[i]!;
      p.age += dtMs;
      if (p.age >= p.life) {
        p.sprite.visible = false;
        this.pool.push(p.sprite);
        this.live[i] = this.live[this.live.length - 1]!;
        this.live.pop();
        continue;
      }
      const k = Math.pow(p.drag, dt);
      p.vx = (p.vx + p.ax * dt) * k;
      p.vy = (p.vy + p.ay * dt) * k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
      const t = p.age / p.life;
      const s = p.scale + (p.scaleEnd - p.scale) * t;
      const fade = p.fadeLate ? Math.min(1, (1 - t) * 3) : 1 - t;
      p.sprite.position.set(p.x, p.y);
      p.sprite.scale.set(s);
      p.sprite.rotation = p.rotation;
      p.sprite.alpha = p.alpha * fade;
      i++;
    }
  }

  clear(): void {
    for (const p of this.live) {
      p.sprite.visible = false;
      this.pool.push(p.sprite);
    }
    this.live = [];
  }
}

/** Uniform random in [a, b). */
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
