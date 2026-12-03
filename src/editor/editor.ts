import { COLS, ROWS } from '../core/constants';
import { THEMES, themeFor } from '../core/themes';
import { CHAR_NAMES } from '../core/tiles';
import type { Game, Screen } from '../game';
import { alien, demon, items, spirit, tiles, type Sprite } from '../render/sprites';
import { paintBrittle, paintDirt, paintWall } from '../render/textures/terrain';
import { h } from '../ui/dom';
import { levelLabel, LEVELS, WORLDS } from '../world/levels';
import type { LevelDef } from '../world/types';
import { validateLevel } from '../world/validate';
import {
  blankLevel,
  floodCells,
  History,
  levelFileName,
  levelJson,
  lineCells,
  normaliseLevel,
  paint,
  rectCells,
  rectOutline,
  type Cell,
} from './model';

const CELL = 20;

/** Palette labels where the full name is too long or ambiguous. */
const SHORT_NAMES: Record<string, string> = {
  '^': 'Gate ↑',
  '>': 'Gate →',
  v: 'Gate ↓',
  '<': 'Gate ←',
  N: 'Sentry ↔',
  Z: 'Sentry ↕',
  K: 'Gold key',
};
const DRAFT_KEY = 'rockfall.editor.draft';

type Tool = 'brush' | 'rect' | 'fill' | 'pick';

const PALETTE: { group: string; chars: string[] }[] = [
  { group: 'Terrain', chars: ['.', ' ', '#', 'W', 'I'] },
  { group: 'Treasure', chars: ['*', 'K', 'S', '+', 'd'] },
  { group: 'Falling', chars: ['O', 'Q', 'E'] },
  { group: 'Locks', chars: ['r', 'R', 'b', 'B', 'y', 'Y'] },
  { group: 'Paths', chars: ['^', '>', 'v', '<', 'T'] },
  { group: 'Creatures', chars: ['M', 'G', 'C', 'U', 'N', 'Z', 'F'] },
  { group: 'Start & exit', chars: ['P', 'X'] },
];

/** Sprite to show for each map character (terrain is painted from the theme instead). */
function spriteFor(ch: string): Sprite | null {
  switch (ch) {
    case 'O':
      return tiles.rock;
    case '*':
      return tiles.diamond[0]!;
    case 'E':
      return tiles.egg;
    case 'K':
      return tiles.key;
    case 'S':
      return tiles.safe;
    case 'P':
      return alien.down[0]!;
    case 'M':
      return demon[0]!;
    case 'X':
      return tiles.exits.open[0]!;
    case 'G':
      return spirit[0]!;
    case 'C':
      return tiles.cage;
    case 'T':
      return items.teleport[0]!;
    case 'r':
    case 'b':
    case 'y':
      return items.colourKeys['rby'.indexOf(ch)]!;
    case 'R':
    case 'B':
    case 'Y':
      return items.doors['RBY'.indexOf(ch)]!;
    case 'd':
      return items.dynamite;
    case 'F':
      return items.fungus[0]!;
    case '+':
      return items.timeCrystal[0]!;
    case 'Q':
      return items.boulder;
    case '^':
      return items.gates[0]!;
    case '>':
      return items.gates[1]!;
    case 'v':
      return items.gates[2]!;
    case '<':
      return items.gates[3]!;
    case 'I':
      return items.ice;
    case 'U':
      return items.burrower.right[0]!;
    case 'N':
    case 'Z':
      return items.sentry[0]!;
    default:
      return null;
  }
}

/**
 * The level editor: a full-screen overlay with a tile palette, painting tools, level properties,
 * live validation, import/export and one-click play-testing.
 */
export class Editor {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private def: LevelDef;
  private readonly history = new History();
  private tool: Tool = 'brush';
  private primary = '*';
  private secondary = '.';
  private showGrid = true;
  private hover: Cell | null = null;
  private drag: { start: Cell; last: Cell; ch: string; outline: boolean } | null = null;
  private terrainCache = new Map<string, HTMLCanvasElement>();
  private iconCache = new Map<string, string>();
  private validateTimer = 0;

  // Elements updated after changes.
  private readonly report: HTMLElement;
  private readonly status: HTMLElement;
  private readonly fields: {
    name: HTMLInputElement;
    intro: HTMLInputElement;
    time: HTMLInputElement;
    need: HTMLInputElement;
    theme: HTMLSelectElement;
  };
  private readonly paletteButtons = new Map<string, HTMLButtonElement>();
  private readonly toolButtons = new Map<Tool, HTMLButtonElement>();

  constructor(
    private readonly game: Game,
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  ) {
    this.def = this.loadDraft() ?? blankLevel();
    this.canvas = h('canvas', {
      width: COLS * CELL,
      height: ROWS * CELL,
      class: 'ed-canvas',
      'aria-label': 'Level map',
    });
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;

    this.fields = {
      name: h('input', { type: 'text', maxlength: 40, 'aria-label': 'Level name' }),
      intro: h('input', { type: 'text', maxlength: 120, 'aria-label': 'Intro hint' }),
      time: h('input', { type: 'number', min: 10, max: 999, 'aria-label': 'Time in seconds' }),
      need: h('input', { type: 'number', min: 1, max: 999, 'aria-label': 'Diamonds needed' }),
      theme: h(
        'select',
        { 'aria-label': 'Theme' },
        ...Object.values(THEMES).map((t) => h('option', { value: t.name }, t.label)),
      ),
    };
    this.report = h('div', { class: 'ed-report', 'aria-live': 'polite' });
    this.status = h('div', { class: 'ed-status' });
    this.root = this.build();
    document.body.append(this.root);
    this.bindCanvas();
    this.bindFields();
    addEventListener('keydown', (e) => this.onKey(e));
    this.syncFields();
    this.render();
    this.revalidate();

    const prev = game.onScreenChange;
    game.onScreenChange = (s: Screen) => {
      prev(s);
      this.setVisible(s === 'editor');
    };
    this.setVisible(game.screen === 'editor');
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  private setVisible(on: boolean): void {
    if (on && this.game.editorLevel && this.game.editorLevel !== this.def) {
      this.def = this.game.editorLevel;
      this.syncFields();
      this.revalidate();
    }
    this.root.hidden = !on;
    document.body.classList.toggle('editing', on);
    if (on) this.render();
  }

  // ---------------------------------------------------------------- layout

  private icon(ch: string): HTMLElement {
    let url = this.iconCache.get(ch);
    if (!url) {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d')!;
      g.imageSmoothingEnabled = false;
      this.drawCell(g, ch, 0, 0, 32, 'topsoil', false);
      url = c.toDataURL();
      this.iconCache.set(ch, url);
    }
    return h('img', { src: url, alt: '', width: 24, height: 24 });
  }

  private build(): HTMLElement {
    const toolbar = h(
      'div',
      { class: 'ed-toolbar' },
      h('strong', { class: 'ed-title' }, 'Level editor'),
      this.btn('New', () => this.newLevel(), 'Start a fresh level'),
      this.openSelect(),
      this.btn('Import…', () => this.importFile(), 'Load a level .json file'),
      this.btn('Export', () => this.exportFile(), 'Download this level as .json'),
      this.btn('Copy JSON', () => void this.copyJson(), 'Copy the level file to the clipboard'),
      h('span', { class: 'ed-spacer' }),
      this.btn('▶ Play-test', () => this.playTest(), 'Try the level (Enter)', 'ed-primary'),
      this.btn('Close', () => this.close(), 'Back to the main menu (Esc)'),
    );

    const tools = h(
      'div',
      { class: 'ed-tools' },
      ...(
        [
          ['brush', 'Brush', 'B'],
          ['rect', 'Rectangle', 'R'],
          ['fill', 'Fill', 'G'],
          ['pick', 'Pick', 'I'],
        ] as const
      ).map(([tool, label, key]) => {
        const b = this.btn(label, () => this.setTool(tool), `${label} (${key})`);
        this.toolButtons.set(tool, b);
        return b;
      }),
      this.btn('Undo', () => this.undo(), 'Undo (Ctrl+Z)'),
      this.btn('Redo', () => this.redo(), 'Redo (Ctrl+Y)'),
      this.btn(
        'Grid',
        () => {
          this.showGrid = !this.showGrid;
          this.render();
        },
        'Show or hide the grid',
      ),
    );

    const palette = h(
      'div',
      { class: 'ed-palette', role: 'listbox', 'aria-label': 'Tiles' },
      ...PALETTE.map(({ group, chars }) =>
        h(
          'div',
          { class: 'ed-group' },
          h('div', { class: 'ed-group-name' }, group),
          ...chars.map((ch) => {
            const b = h(
              'button',
              {
                type: 'button',
                class: 'ed-tile',
                title: `${CHAR_NAMES[ch]}  ("${ch === ' ' ? 'space' : ch}")`,
                'aria-label': CHAR_NAMES[ch],
                onclick: () => this.select(ch),
                oncontextmenu: (e: Event) => {
                  e.preventDefault();
                  this.secondary = ch;
                  this.syncPalette();
                },
              },
              this.icon(ch),
              h('span', {}, SHORT_NAMES[ch] ?? CHAR_NAMES[ch]!.replace(/ \(.*\)$/, '')),
            );
            this.paletteButtons.set(ch, b);
            return b;
          }),
        ),
      ),
      h(
        'p',
        { class: 'ed-hint' },
        'Click a tile to paint with it; right-click a tile to put it on the right mouse button. ' +
          'Rectangle: hold Shift for an outline. Alt-click the map to pick up a tile.',
      ),
    );

    const props = h(
      'div',
      { class: 'ed-props' },
      h('label', {}, 'Name', this.fields.name),
      h('label', {}, 'Intro hint', this.fields.intro),
      h(
        'div',
        { class: 'ed-row' },
        h('label', {}, 'Time (s)', this.fields.time),
        h('label', {}, 'Diamonds needed', this.fields.need),
      ),
      h('label', {}, 'Theme', this.fields.theme),
      h('h3', {}, 'Check'),
      this.report,
    );

    return h(
      'div',
      { class: 'editor', id: 'editor', hidden: true },
      toolbar,
      h(
        'div',
        { class: 'ed-body' },
        palette,
        h(
          'div',
          { class: 'ed-stage' },
          tools,
          h('div', { class: 'ed-canvas-wrap' }, this.canvas),
          this.status,
        ),
        props,
      ),
    );
  }

  private btn(label: string, onclick: () => void, title = '', cls = ''): HTMLButtonElement {
    return h('button', { type: 'button', class: `ed-btn ${cls}`, title, onclick }, label);
  }

  private openSelect(): HTMLSelectElement {
    const sel = h(
      'select',
      {
        class: 'ed-open',
        'aria-label': 'Open a built-in level',
        onchange: () => {
          const i = Number(sel.value);
          sel.value = '';
          if (!Number.isInteger(i) || !LEVELS[i]) return;
          this.replaceLevel(normaliseLevel(LEVELS[i]!.def));
        },
      },
      h('option', { value: '' }, 'Open built-in…'),
      ...WORLDS.map((w, wi) =>
        h(
          'optgroup',
          { label: `${wi + 1}. ${w.def.name}` },
          ...w.levels.map((l) =>
            h('option', { value: String(LEVELS.indexOf(l)) }, `${levelLabel(l)} ${l.def.name}`),
          ),
        ),
      ),
    );
    return sel;
  }

  // ---------------------------------------------------------------- state

  private loadDraft(): LevelDef | null {
    try {
      const text = this.storage?.getItem(DRAFT_KEY);
      return text ? normaliseLevel(JSON.parse(text)) : null;
    } catch {
      return null;
    }
  }

  private saveDraft(): void {
    try {
      this.storage?.setItem(DRAFT_KEY, JSON.stringify(this.def));
    } catch {
      /* storage full or blocked */
    }
  }

  private changed(): void {
    this.game.editorLevel = this.def;
    this.saveDraft();
    this.render();
    window.clearTimeout(this.validateTimer);
    this.validateTimer = window.setTimeout(() => this.revalidate(), 120);
  }

  private setMap(map: string[], record = true): void {
    if (record) this.history.push(this.def.map);
    this.def = { ...this.def, map };
    this.changed();
  }

  private replaceLevel(def: LevelDef): void {
    this.history.push(this.def.map);
    this.def = def;
    this.syncFields();
    this.changed();
  }

  private newLevel(): void {
    if (!confirm('Start a new level? (The current one is replaced; Undo restores the map.)'))
      return;
    this.replaceLevel(blankLevel());
  }

  private undo(): void {
    const prev = this.history.undo(this.def.map);
    if (prev) this.setMap(prev, false);
  }

  private redo(): void {
    const next = this.history.redo(this.def.map);
    if (next) this.setMap(next, false);
  }

  private setTool(t: Tool): void {
    this.tool = t;
    for (const [tool, b] of this.toolButtons) b.classList.toggle('active', tool === t);
    this.updateStatus();
  }

  private select(ch: string): void {
    this.primary = ch;
    if (this.tool === 'pick') this.setTool('brush');
    this.syncPalette();
  }

  private syncPalette(): void {
    for (const [ch, b] of this.paletteButtons) {
      b.classList.toggle('primary', ch === this.primary);
      b.classList.toggle('secondary', ch === this.secondary);
      b.setAttribute('aria-selected', String(ch === this.primary));
    }
    this.updateStatus();
  }

  private syncFields(): void {
    const f = this.fields;
    f.name.value = this.def.name;
    f.intro.value = this.def.intro;
    f.time.value = String(this.def.time);
    f.need.value = String(this.def.need);
    f.theme.value = this.def.theme ?? 'topsoil';
    this.setTool(this.tool);
    this.syncPalette();
  }

  private bindFields(): void {
    const f = this.fields;
    const update = (): void => {
      this.def = normaliseLevel({
        ...this.def,
        name: f.name.value,
        intro: f.intro.value,
        time: Number(f.time.value),
        need: Number(f.need.value),
        theme: f.theme.value,
      });
      this.changed();
    };
    for (const el of [f.name, f.intro, f.time, f.need]) el.addEventListener('input', update);
    f.theme.addEventListener('change', update);
  }

  // ---------------------------------------------------------------- painting

  private cellAt(e: PointerEvent): Cell | null {
    const r = this.canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * COLS);
    const y = Math.floor(((e.clientY - r.top) / r.height) * ROWS);
    return x >= 0 && y >= 0 && x < COLS && y < ROWS ? [x, y] : null;
  }

  private bindCanvas(): void {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      const cell = this.cellAt(e);
      if (!cell) return;
      c.setPointerCapture(e.pointerId);
      const ch = e.button === 2 ? this.secondary : this.primary;
      if (this.tool === 'pick' || e.altKey) {
        this.select(this.def.map[cell[1]]![cell[0]]!);
        return;
      }
      if (this.tool === 'fill') {
        this.setMap(paint(this.def.map, floodCells(this.def.map, cell[0], cell[1]), ch));
        return;
      }
      this.history.push(this.def.map);
      this.drag = { start: cell, last: cell, ch, outline: e.shiftKey };
      if (this.tool === 'brush') {
        this.def = { ...this.def, map: paint(this.def.map, [cell], ch) };
        this.changed();
      } else this.render();
    });
    c.addEventListener('pointermove', (e) => {
      const cell = this.cellAt(e);
      this.hover = cell;
      if (this.drag && cell && this.tool === 'brush') {
        const [lx, ly] = this.drag.last;
        this.def = {
          ...this.def,
          map: paint(this.def.map, lineCells(lx, ly, cell[0], cell[1]), this.drag.ch),
        };
        this.drag.last = cell;
        this.changed();
      } else {
        if (this.drag && cell) this.drag.last = cell;
        this.render();
      }
      this.updateStatus();
    });
    const end = (): void => {
      if (this.drag && this.tool === 'rect') {
        const { start, last, ch, outline } = this.drag;
        const cells = (outline ? rectOutline : rectCells)(start[0], start[1], last[0], last[1]);
        this.def = { ...this.def, map: paint(this.def.map, cells, ch) };
        this.changed();
      }
      this.drag = null;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => {
      this.hover = null;
      this.render();
      this.updateStatus();
    });
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.isOpen) return;
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      this.redo();
      return;
    }
    if (typing || mod || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'b') this.setTool('brush');
    else if (k === 'r') this.setTool('rect');
    else if (k === 'g') this.setTool('fill');
    else if (k === 'i') this.setTool('pick');
    else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) this.playTest();
    else if (e.key === 'Escape') this.close();
  }

  // ---------------------------------------------------------------- drawing

  private terrain(
    kind: 'dirt' | 'wall' | 'brittle',
    theme: string,
    v: number,
    cb: boolean,
  ): HTMLCanvasElement {
    const key = `${kind}|${theme}|${v}|${cb}`;
    let c = this.terrainCache.get(key);
    if (!c) {
      const th = themeFor(theme);
      c =
        kind === 'dirt'
          ? paintDirt(th, v, 0)
          : kind === 'wall'
            ? paintWall(th, v, 15, cb)
            : paintBrittle(th, v, cb);
      this.terrainCache.set(key, c);
    }
    return c;
  }

  private drawCell(
    g: CanvasRenderingContext2D,
    ch: string,
    px: number,
    py: number,
    size: number,
    theme: string,
    cb: boolean,
    v = 0,
  ): void {
    const th = themeFor(theme);
    if (ch === '.') g.drawImage(this.terrain('dirt', theme, v, cb), px, py, size, size);
    else if (ch === '#') g.drawImage(this.terrain('wall', theme, v, cb), px, py, size, size);
    else if (ch === 'W') g.drawImage(this.terrain('brittle', theme, v, cb), px, py, size, size);
    else {
      g.fillStyle = th.floor.base;
      g.fillRect(px, py, size, size);
      const s = spriteFor(ch);
      if (s) g.drawImage(s, px, py, size, size);
      if (ch === 'Z' || ch === 'N') {
        g.fillStyle = '#ffb347';
        g.font = `bold ${Math.round(size * 0.45)}px monospace`;
        g.fillText(ch === 'Z' ? '↕' : '↔', px + 1, py + size * 0.42);
      }
    }
  }

  private render(): void {
    if (this.root?.hidden) return;
    const g = this.ctx;
    const theme = this.def.theme ?? 'topsoil';
    const cb = this.game.save.settings.colourBlind;
    let preview: Set<number> | null = null;
    if (this.drag && this.tool === 'rect') {
      const { start, last, outline } = this.drag;
      const cells = (outline ? rectOutline : rectCells)(start[0], start[1], last[0], last[1]);
      preview = new Set(cells.map(([x, y]) => y * COLS + x));
    }
    for (let y = 0; y < ROWS; y++) {
      const row = this.def.map[y]!;
      for (let x = 0; x < COLS; x++) {
        const ch = preview?.has(y * COLS + x) ? this.drag!.ch : row[x]!;
        this.drawCell(g, ch, x * CELL, y * CELL, CELL, theme, cb, ((x * 7) ^ (y * 13)) % 4);
      }
    }
    if (this.showGrid) {
      g.strokeStyle = 'rgba(255,255,255,0.07)';
      g.lineWidth = 1;
      g.beginPath();
      for (let x = 1; x < COLS; x++) {
        g.moveTo(x * CELL + 0.5, 0);
        g.lineTo(x * CELL + 0.5, ROWS * CELL);
      }
      for (let y = 1; y < ROWS; y++) {
        g.moveTo(0, y * CELL + 0.5);
        g.lineTo(COLS * CELL, y * CELL + 0.5);
      }
      g.stroke();
    }
    if (this.hover) {
      g.strokeStyle = '#ffb347';
      g.lineWidth = 2;
      g.strokeRect(this.hover[0] * CELL + 1, this.hover[1] * CELL + 1, CELL - 2, CELL - 2);
    }
  }

  private updateStatus(): void {
    const tool = { brush: 'Brush', rect: 'Rectangle', fill: 'Fill', pick: 'Pick' }[this.tool];
    const at = this.hover
      ? `  ·  (${this.hover[0]}, ${this.hover[1]}) ${CHAR_NAMES[this.def.map[this.hover[1]]![this.hover[0]]!] ?? ''}`
      : '';
    this.status.textContent = `${tool}  ·  left: ${CHAR_NAMES[this.primary]}  ·  right: ${CHAR_NAMES[this.secondary]}${at}`;
  }

  private revalidate(): void {
    const { errors, warnings, stats } = validateLevel(this.def);
    const items: HTMLElement[] = [];
    if (!errors.length && !warnings.length)
      items.push(h('p', { class: 'ed-ok' }, '✓ Looks playable'));
    for (const e of errors) items.push(h('p', { class: 'ed-err' }, `✗ ${e}`));
    for (const w of warnings) items.push(h('p', { class: 'ed-warn' }, `! ${w}`));
    if (stats) {
      items.push(
        h(
          'dl',
          { class: 'ed-stats' },
          ...(
            [
              ['Diamonds needed', String(stats.need)],
              ['Obtainable', String(stats.obtainable)],
              ['Slack', String(stats.slack)],
              ['Steps to exit', stats.exitReachable ? String(stats.exitSteps) : '—'],
              [
                'Walk to exit',
                stats.exitReachable ? `${stats.exitSeconds.toFixed(1)}s of ${stats.time}s` : '—',
              ],
            ] as const
          ).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]),
        ),
      );
    }
    this.report.replaceChildren(...items);
  }

  // ---------------------------------------------------------------- files

  private exportFile(): void {
    const blob = new Blob([levelJson(this.def)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: levelFileName(this.def.name) });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  private async copyJson(): Promise<void> {
    try {
      await navigator.clipboard.writeText(levelJson(this.def));
      this.flashStatus('Copied the level JSON to the clipboard');
    } catch {
      this.flashStatus('Couldn’t copy (clipboard blocked) — use Export instead');
    }
  }

  private importFile(): void {
    const input = h('input', { type: 'file', accept: '.json,application/json' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        this.replaceLevel(normaliseLevel(JSON.parse(await file.text())));
        this.flashStatus(`Imported ${file.name}`);
      } catch (err) {
        this.flashStatus(`Couldn’t import ${file.name}: ${(err as Error).message}`);
      }
    });
    input.click();
  }

  private flashStatus(text: string): void {
    this.status.textContent = text;
    setTimeout(() => this.updateStatus(), 3000);
  }

  private playTest(): void {
    const { errors } = validateLevel(this.def);
    const fatal = errors.filter((e) => /start|exit|rows|row \d|characters/.test(e));
    if (fatal.length) {
      this.flashStatus(`Can’t play yet: ${fatal[0]}`);
      return;
    }
    this.game.playTest(this.def);
  }

  private close(): void {
    this.game.quitToMenu();
  }
}
