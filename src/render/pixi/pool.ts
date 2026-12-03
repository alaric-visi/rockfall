import { Container, Sprite, type Texture } from 'pixi.js';

/** Reuses sprites frame to frame: call begin(), next() for each sprite needed, then end(). */
export class SpritePool {
  readonly container: Container;
  private readonly items: Sprite[] = [];
  private used = 0;

  constructor(container?: Container) {
    this.container = container ?? new Container();
  }

  begin(): void {
    this.used = 0;
  }

  next(texture: Texture): Sprite {
    let s = this.items[this.used];
    if (!s) {
      s = new Sprite();
      this.container.addChild(s);
      this.items.push(s);
    }
    this.used++;
    s.texture = texture;
    s.visible = true;
    s.alpha = 1;
    s.tint = 0xffffff;
    s.rotation = 0;
    s.scale.set(1);
    s.anchor.set(0);
    return s;
  }

  end(): void {
    for (let i = this.used; i < this.items.length; i++) this.items[i]!.visible = false;
  }
}
