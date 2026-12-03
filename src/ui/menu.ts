import type { Game, Screen } from '../game';
import { isReplayValid } from '../play/replay';
import { demon, items, spirit, tiles, type Sprite } from '../render/sprites';
import { levelThumbnail } from '../render/thumbnail';
import { themeFor } from '../core/themes';
import { STAR_CLEAR, STAR_SPEED, STAR_TREASURE, starCount } from '../world/stars';
import { levelLabel, WORLDS } from '../world/levels';
import type { Settings } from '../save/save';
import {
  COMMANDS,
  commandFor,
  defaultKeys,
  isBindable,
  keyName,
  keysLabel,
  rebind,
  SLOTS,
  unbind,
  type Command,
} from '../input/bindings';
import type { MenuCommand } from '../input/gamepad';
import { formatTime, h } from './dom';
import { menuHint, PAD_HINT } from './hints';

/** Three stars, lit for each bit of `mask`. */
function starRow(mask: number, cls = ''): HTMLElement {
  const star = (bit: number, label: string): HTMLElement =>
    h('span', { class: `star${mask & bit ? ' lit' : ''}`, title: label }, mask & bit ? '★' : '☆');
  return h(
    'span',
    { class: `stars ${cls}`, 'aria-label': `${starCount(mask)} of 3 stars` },
    star(STAR_CLEAR, 'Cleared'),
    star(STAR_TREASURE, 'All the treasure'),
    star(STAR_SPEED, 'Under par time'),
  );
}

type PanelName =
  'main' | 'levels' | 'howto' | 'settings' | 'controls' | 'pause' | 'cleared' | 'gameover' | 'won';

interface StackEntry {
  panel: PanelName;
  /** data-key of the control to focus when this panel is shown again. */
  focus?: string;
}

/** The panel each screen opens with. Screens not listed show no menu. */
const BASE_PANEL: Partial<Record<Screen, PanelName>> = {
  menu: 'main',
  paused: 'pause',
  cleared: 'cleared',
  gameover: 'gameover',
  won: 'won',
};

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled)';

const MENU_DIRS: Partial<Record<Command, [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

/** HTML menus drawn over the playfield, fully keyboard- and touch-navigable. */
export class Menu {
  private stack: StackEntry[] = [];
  private afterMenuPanel: PanelName | null = null;
  private iconCache = new Map<Sprite, string>();

  constructor(
    private readonly root: HTMLElement,
    private readonly game: Game,
    private readonly sound: (name: 'uiMove' | 'uiSelect' | 'uiBack') => void = () => {},
  ) {
    game.onScreenChange = (s) => this.onScreen(s);
    this.onScreen(game.screen);
    // One listener for every button's click sound.
    root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (btn && !btn.disabled && btn.dataset.key !== 'back') this.sound('uiSelect');
    });
  }

  isOpen(): boolean {
    return this.stack.length > 0;
  }

  /** Jump straight to the level selector from any screen or panel. */
  openLevels(): void {
    if (this.game.screen === 'menu') {
      this.stack = [{ panel: 'main' }, { panel: 'levels' }];
      this.render();
      return;
    }
    this.afterMenuPanel = 'levels';
    this.game.quitToMenu();
  }

  /** Quit the active game (or leave any subpanel) and return to the main menu. */
  openMainMenu(): void {
    if (this.game.screen === 'menu') {
      this.stack = [{ panel: 'main' }];
      this.render();
      return;
    }
    this.afterMenuPanel = null;
    this.game.quitToMenu();
  }

  private get top(): StackEntry | undefined {
    return this.stack.at(-1);
  }

  private onScreen(screen: Screen): void {
    const base = BASE_PANEL[screen];
    if (!base) {
      this.stack = [];
    } else if (screen === 'menu' && this.afterMenuPanel) {
      this.stack = [{ panel: 'main' }, { panel: this.afterMenuPanel }];
      this.afterMenuPanel = null;
    } else {
      this.stack = [{ panel: base }];
    }
    this.render();
  }

  private open(panel: PanelName): void {
    const top = this.top;
    if (top) top.focus = (document.activeElement as HTMLElement | null)?.dataset.key;
    this.stack.push({ panel });
    this.render();
  }

  back(): void {
    if (this.capture) {
      this.capture = null;
      removeEventListener('keydown', this.onCaptureKey, true);
    }
    this.sound('uiBack');
    if (this.stack.length > 1) {
      this.stack.pop();
      this.render();
    } else if (this.top?.panel === 'pause') {
      this.game.togglePause();
    }
  }

  /** A key being rebound in the Controls panel: the next key press goes there. */
  private capture: { cmd: Command; slot: number } | null = null;

  /** True while waiting for a key to bind, so the game ignores keys. */
  isCapturing(): boolean {
    return this.capture !== null;
  }

  private onCaptureKey = (e: KeyboardEvent): void => {
    if (!this.capture) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    const { cmd, slot } = this.capture;
    this.capture = null;
    removeEventListener('keydown', this.onCaptureKey, true);
    if (e.code !== 'Escape' && isBindable(e.code)) {
      const { save } = this.game;
      save.updateSettings({ keys: rebind(save.settings.keys, cmd, slot, e.code) });
      this.sound('uiSelect');
    } else {
      this.sound('uiBack');
    }
    if (this.top) this.top.focus = `bind-${cmd}-${slot}`;
    this.render();
  };

  private startCapture(cmd: Command, slot: number, btn: HTMLButtonElement): void {
    this.capture = { cmd, slot };
    btn.textContent = 'Press a key…';
    btn.classList.add('listening');
    // Capture phase on window runs before the game's own key handler.
    addEventListener('keydown', this.onCaptureKey, true);
  }

  /** Keyboard handling while a menu is open. Returns true if the key was used. */
  handleKey(e: KeyboardEvent): boolean {
    const key = e.key;
    if (key === 'Escape' || key === 'Backspace') {
      if (key === 'Backspace' && document.activeElement instanceof HTMLInputElement) return false;
      this.back();
      return true;
    }
    const cmd = commandFor(this.game.save.settings.keys, e.code);
    if (cmd === 'pause' && this.top?.panel === 'pause' && this.stack.length === 1) {
      this.game.togglePause();
      return true;
    }
    const arrows: Record<string, Command> = {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
    };
    const dir = arrows[key] ?? (cmd && MENU_DIRS[cmd] ? cmd : undefined);
    if (!dir) return false;
    const [dx, dy] = MENU_DIRS[dir]!;
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && active.type === 'range' && dx !== 0) {
      // Arrow keys move sliders natively; other bound keys step them here.
      if (key.startsWith('Arrow')) return false;
      this.nudgeSlider(active, dx);
      return true;
    }
    this.moveFocus(dx, dy);
    return true;
  }

  /** Gamepad input while a menu is open. */
  gamepad(cmd: MenuCommand): void {
    if (this.capture) return;
    const active = document.activeElement as HTMLElement | null;
    const inMenu = !!active && this.root.contains(active);
    switch (cmd) {
      case 'confirm':
        if (inMenu && active instanceof HTMLButtonElement) active.click();
        else this.moveFocus(0, 1);
        return;
      case 'back':
        this.back();
        return;
      case 'start':
        if (this.top?.panel === 'pause' && this.stack.length === 1) this.game.togglePause();
        else if (inMenu && active instanceof HTMLButtonElement) active.click();
        return;
      default: {
        const [dx, dy] = MENU_DIRS[cmd]!;
        if (inMenu && active instanceof HTMLInputElement && active.type === 'range' && dx) {
          this.nudgeSlider(active, dx);
          return;
        }
        this.moveFocus(dx, dy);
      }
    }
  }

  private nudgeSlider(el: HTMLInputElement, dir: number): void {
    if (dir < 0) el.stepDown();
    else el.stepUp();
    el.dispatchEvent(new Event('input', { bubbles: true }));
    this.sound('uiMove');
  }

  /** Spatial navigation: focus the nearest control in the pressed direction. */
  private moveFocus(dx: number, dy: number): void {
    const items = [...this.root.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!items.length) return;
    const current = document.activeElement as HTMLElement | null;
    if (!current || !items.includes(current)) {
      items[0]!.focus();
      return;
    }
    const centre = (el: HTMLElement): [number, number] => {
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    };
    const [cx, cy] = centre(current);
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of items) {
      if (el === current) continue;
      const [x, y] = centre(el);
      const along = (x - cx) * dx + (y - cy) * dy;
      if (along <= 1) continue;
      const across = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx);
      const score = along + across * 2;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (!best) {
      // Wrap around vertically in simple lists.
      if (dy !== 0) best = dy > 0 ? items[0]! : items.at(-1)!;
      else return;
    }
    best.focus();
    this.sound('uiMove');
  }

  // ---------- rendering ----------

  private render(): void {
    const entry = this.top;
    this.root.replaceChildren();
    this.root.hidden = !entry;
    this.root.classList.toggle('menu--dim', entry?.panel !== 'main' && entry?.panel !== undefined);
    if (!entry) {
      (document.activeElement as HTMLElement | null)?.blur?.();
      return;
    }
    const panel = this.build(entry.panel);
    this.root.append(panel);
    const target =
      (entry.focus && panel.querySelector<HTMLElement>(`[data-key="${entry.focus}"]`)) ||
      panel.querySelector<HTMLElement>('[data-autofocus]') ||
      panel.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus({ preventScroll: true });
  }

  private build(name: PanelName): HTMLElement {
    switch (name) {
      case 'main':
        return this.mainPanel();
      case 'levels':
        return this.levelsPanel();
      case 'howto':
        return this.howtoPanel();
      case 'settings':
        return this.settingsPanel();
      case 'controls':
        return this.controlsPanel();
      case 'pause':
        return this.pausePanel();
      case 'cleared':
        return this.clearedPanel();
      case 'gameover':
        return this.gameOverPanel();
      case 'won':
        return this.wonPanel();
    }
  }

  private button(
    key: string,
    label: string,
    onclick: () => void,
    extra: Record<string, string | boolean> = {},
  ): HTMLButtonElement {
    return h(
      'button',
      { type: 'button', class: 'menu-btn', 'data-key': key, onclick, ...extra },
      label,
    );
  }

  private panel(title: string, cls: string, ...body: (Node | null | false)[]): HTMLElement {
    return h('section', { class: `panel ${cls}`, role: 'dialog', 'aria-label': title }, ...body);
  }

  private backButton(): HTMLButtonElement {
    // data-key "back" is skipped by the click-sound listener; back() plays its own sound.
    return this.button('back', '◀ Back', () => this.back());
  }

  private mainPanel(): HTMLElement {
    const { game } = this;
    const levels = game.levels;
    const cont = game.save.continueIndex(levels);
    const anyCleared = levels.some((l) => game.save.isCleared(l.id));
    const stars = levels.reduce((n, l) => n + starCount(game.save.stars(l.id)), 0);
    return this.panel(
      'Rockfall',
      'panel--main',
      h('h2', { class: 'logo' }, 'ROCKFALL'),
      h('p', { class: 'tagline' }, 'A boulder-and-diamond cave puzzler'),
      anyCleared && h('p', { class: 'star-total' }, `★ ${stars} / ${levels.length * 3}`),
      h(
        'div',
        { class: 'menu-list' },
        anyCleared &&
          this.button(
            'continue',
            `Continue — Level ${levelLabel(levels[cont]!)}`,
            () => game.newGame(cont),
            {
              'data-autofocus': true,
            },
          ),
        this.button('new', anyCleared ? 'New game' : 'Play', () => game.newGame(0)),
        this.button('levels', 'Select level', () => this.open('levels')),
        this.button('howto', 'How to play', () => this.open('howto')),
        this.button('editor', 'Level editor', () => game.openEditor()),
        this.button('settings', 'Settings', () => this.open('settings')),
      ),
      h('p', { class: 'menu-hint' }, menuHint()),
    );
  }

  private levelsPanel(): HTMLElement {
    const { game } = this;
    const cards = game.levels.map((level, i) => {
      const unlocked = game.save.isUnlocked(game.levels, i);
      const rec = game.save.record(level.id);
      const canReplay = isReplayValid(rec?.replay, level);
      const stats = !unlocked
        ? h('span', { class: 'card-stat muted' }, 'Locked')
        : rec
          ? h(
              'span',
              { class: 'card-stat' },
              `Best ${rec.bestScore} pts · ${formatTime(rec.bestTimeMs)}`,
            )
          : h('span', { class: 'card-stat muted' }, 'Not cleared yet');
      const num = levelLabel(level);
      return h(
        'div',
        { class: `level-card${unlocked ? '' : ' locked'}${rec ? ' cleared' : ''}` },
        h(
          'button',
          {
            type: 'button',
            class: 'card-main',
            'data-key': `level-${i}`,
            disabled: !unlocked,
            'aria-label': `Level ${num}, ${level.def.name}${unlocked ? `, ${starCount(rec?.stars ?? 0)} stars` : ', locked'}`,
            onclick: () => game.newGame(i),
          },
          h('img', {
            class: 'card-thumb',
            src: levelThumbnail(level.def, game.save.settings.colourBlind),
            alt: '',
            width: 144,
            height: 96,
          }),
          h(
            'span',
            { class: 'card-info' },
            h('span', { class: 'card-num' }, num),
            h('span', { class: 'card-name' }, level.def.name),
            unlocked
              ? starRow(rec?.stars ?? 0, 'card-stars')
              : h('span', { class: 'card-theme' }, themeFor(level.def.theme).label),
            stats,
          ),
        ),
        canReplay &&
          h(
            'button',
            {
              type: 'button',
              class: 'card-replay',
              'data-key': `replay-${i}`,
              title: 'Watch your best run',
              'aria-label': `Watch best run of level ${num}`,
              onclick: () => {
                this.afterMenuPanel = 'levels';
                if (!game.watchReplay(i)) this.afterMenuPanel = null;
              },
            },
            '▶ Watch best run',
          ),
      );
    });
    const focusIndex = game.save.continueIndex(game.levels);
    const sections = WORLDS.map((world, wi) => {
      const own = game.levels.filter((l) => l.world === wi);
      const got = own.reduce((n, l) => n + starCount(game.save.stars(l.id)), 0);
      return h(
        'section',
        { class: 'world-group', 'aria-label': world.def.name },
        h(
          'header',
          { class: 'world-head' },
          h('span', { class: 'world-num' }, `World ${wi + 1}`),
          h('span', { class: 'world-name' }, world.def.name),
          h('span', { class: 'world-stars' }, `★ ${got} / ${own.length * 3}`),
        ),
        h('p', { class: 'world-blurb' }, world.def.blurb),
        h('div', { class: 'level-grid' }, ...own.map((l) => cards[game.levels.indexOf(l)]!)),
      );
    });
    const worldJump = h(
      'nav',
      { class: 'world-jump', 'aria-label': 'Jump to world' },
      ...WORLDS.map((world, wi) =>
        h(
          'button',
          {
            type: 'button',
            class: 'world-jump-btn',
            'data-key': `world-${wi}`,
            onclick: () => {
              const section = sections[wi];
              if (!section) return;
              section.scrollIntoView({ behavior: 'smooth', block: 'start' });
              const firstUnlocked = section.querySelector<HTMLButtonElement>(
                'button.card-main:not(:disabled)',
              );
              firstUnlocked?.focus({ preventScroll: true });
            },
          },
          `${wi + 1} · ${world.def.name}`,
        ),
      ),
    );
    const panel = this.panel(
      'Select level',
      'panel--levels',
      h('h2', {}, 'Select level'),
      h('div', { class: 'menu-row' }, this.backButton()),
      worldJump,
      ...sections,
      h('div', { class: 'menu-row' }, this.backButton()),
    );
    panel.querySelector(`[data-key="level-${focusIndex}"]`)?.setAttribute('data-autofocus', '');
    return panel;
  }

  private icon(s: Sprite): HTMLImageElement {
    let url = this.iconCache.get(s);
    if (!url) {
      url = s.toDataURL();
      this.iconCache.set(s, url);
    }
    return h('img', { src: url, alt: '', width: 24, height: 24, class: 'legend-icon' });
  }

  private howtoPanel(): HTMLElement {
    const rows: [Sprite, string][] = [
      [tiles.diamond[0]!, 'Collect the quota of diamonds shown in the HUD.'],
      [tiles.exitOpen[0]!, 'The portal then opens. Reach it before the clock runs out.'],
      [tiles.rock, 'Rocks fall and roll. They crush you and shatter diamonds. Push them sideways.'],
      [tiles.egg, 'A falling egg cracks and hatches a demon.'],
      [demon[0]!, 'Demons hunt you through open tunnels and eat diamonds. Drop a rock on them.'],
      [spirit[0]!, 'Spirits keep a wall on their left. Guide one into a cage for a diamond.'],
      [tiles.key, 'Pick up the key and every safe turns into a diamond.'],
    ];
    const more: [Sprite, string][] = [
      [items.colourKeys[0]!, 'Coloured keys open doors of their colour.'],
      [items.dynamite, 'Dynamite: Space lights a charge ahead of you. Stand clear!'],
      [items.teleport[0]!, 'Teleport pads send you to the next pad.'],
      [items.gates[1]!, 'One-way gates only let you through in the arrow’s direction.'],
      [items.ice, 'On ice you slide until something stops you.'],
      [items.boulder, 'Heavy boulders can’t be pushed and sink through dirt.'],
      [items.fungus[0]!, 'Fungus spreads. Box it in and it turns to diamonds.'],
      [items.timeCrystal[0]!, 'Time crystals add 15 seconds.'],
      [items.burrower.right[0]!, 'Burrowers tunnel through dirt to reach you.'],
      [items.sentry[0]!, 'Sentries patrol back and forth.'],
    ];
    const bound = this.game.save.settings.keys;
    const move = (['up', 'left', 'down', 'right'] as const).map((d) => keyName(bound[d][0]));
    const keys: [string, string][] = [
      [move.join(' '), 'Move and dig'],
      [keysLabel(bound, 'action'), 'Light dynamite'],
      [keysLabel(bound, 'map'), 'Survey map (the clock keeps running)'],
      [`${keysLabel(bound, 'pause')} / Esc`, 'Pause'],
      [keysLabel(bound, 'restart'), 'Restart the level'],
      [keysLabel(bound, 'fullscreen'), 'Fullscreen'],
      ['Gamepad', 'D-pad or stick to move, A dynamite, Y map, Start pause'],
      ['Touch', 'Swipe on the cave to walk, or use the d-pad; ✱ lights dynamite'],
    ];
    return this.panel(
      'How to play',
      'panel--howto',
      h('h2', {}, 'How to play'),
      h(
        'ul',
        { class: 'legend' },
        ...rows.map(([s, text]) => h('li', {}, this.icon(s), h('span', {}, text))),
      ),
      h('h3', {}, 'Deeper down'),
      h(
        'ul',
        { class: 'legend legend--grid' },
        ...more.map(([s, text]) => h('li', {}, this.icon(s), h('span', {}, text))),
      ),
      h('dl', { class: 'keys' }, ...keys.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('div', { class: 'menu-row' }, this.backButton()),
    );
  }

  private settingsPanel(): HTMLElement {
    const { save } = this.game;
    const s = save.settings;
    const toggle = (key: keyof Settings, label: string): HTMLElement => {
      const on = Boolean(s[key]);
      return h(
        'div',
        { class: 'setting' },
        h('span', { class: 'setting-label' }, label),
        h(
          'button',
          {
            type: 'button',
            class: `toggle${on ? ' on' : ''}`,
            role: 'switch',
            'aria-checked': on ? 'true' : 'false',
            'aria-label': label,
            'data-key': `set-${key}`,
            onclick: () => {
              save.updateSettings({ [key]: !save.settings[key] } as Partial<Settings>);
              if (this.top) this.top.focus = `set-${key}`;
              this.render();
            },
          },
          on ? 'On' : 'Off',
        ),
      );
    };
    const slider = (
      key: 'masterVolume' | 'sfxVolume' | 'musicVolume',
      label: string,
    ): HTMLElement => {
      const value = Math.round(s[key] * 100);
      const out = h('output', { class: 'setting-value' }, `${value}%`);
      const input = h('input', {
        type: 'range',
        min: 0,
        max: 100,
        step: 5,
        value,
        'aria-label': label,
        'data-key': `set-${key}`,
        oninput: (e: Event) => {
          const v = Number((e.target as HTMLInputElement).value);
          out.textContent = `${v}%`;
          save.updateSettings({ [key]: v / 100 } as Partial<Settings>);
        },
      });
      return h(
        'div',
        { class: 'setting' },
        h('span', { class: 'setting-label' }, label),
        h('span', { class: 'setting-control' }, input, out),
      );
    };

    let armed = false;
    let disarm = 0;
    const reset = this.button('reset', 'Reset progress', () => {
      if (!armed) {
        armed = true;
        reset.textContent = 'Erase all progress? Press again';
        reset.classList.add('danger');
        disarm = window.setTimeout(() => {
          armed = false;
          reset.textContent = 'Reset progress';
          reset.classList.remove('danger');
        }, 4000);
        return;
      }
      window.clearTimeout(disarm);
      save.resetProgress();
      reset.textContent = 'Progress erased';
      reset.classList.remove('danger');
      reset.disabled = true;
    });

    return this.panel(
      'Settings',
      'panel--settings',
      h('h2', {}, 'Settings'),
      h(
        'div',
        { class: 'settings' },
        slider('masterVolume', 'Master volume'),
        toggle('sfxOn', 'Sound effects'),
        slider('sfxVolume', 'Effects volume'),
        toggle('musicOn', 'Music'),
        slider('musicVolume', 'Music volume'),
        toggle('screenShake', 'Screen shake'),
        toggle('lighting', 'Lighting and glow'),
        toggle('crt', 'CRT screen effect'),
        toggle('colourBlind', 'Colour-blind friendly colours'),
        toggle('dpad', 'On-screen d-pad (touch screens)'),
      ),
      h(
        'div',
        { class: 'menu-row' },
        this.backButton(),
        this.button('controls', 'Controls', () => this.open('controls')),
        this.game.screen === 'menu' && reset,
      ),
    );
  }

  private controlsPanel(): HTMLElement {
    const { save } = this.game;
    const keys = save.settings.keys;
    const rows = COMMANDS.map(({ id, label }) => {
      const slots = Array.from({ length: SLOTS }, (_, slot) => {
        const code = keys[id][slot];
        const btn: HTMLButtonElement = h(
          'button',
          {
            type: 'button',
            class: `bind${code ? '' : ' empty'}`,
            'data-key': `bind-${id}-${slot}`,
            'aria-label': `${label}, ${code ? keyName(code) : 'no key'}: press to change`,
            title: code && keys[id].length > 1 ? 'Delete removes this key' : '',
            onclick: () => this.startCapture(id, slot, btn),
            onkeydown: (ev: Event) => {
              const e = ev as KeyboardEvent;
              if ((e.key === 'Delete' || e.key === 'Backspace') && !this.capture) {
                e.preventDefault();
                e.stopPropagation();
                save.updateSettings({ keys: unbind(save.settings.keys, id, slot) });
                if (this.top) this.top.focus = `bind-${id}-0`;
                this.render();
              }
            },
          },
          code ? keyName(code) : '+',
        );
        return btn;
      });
      return h(
        'div',
        { class: 'setting bind-row' },
        h('span', { class: 'setting-label' }, label),
        h('span', { class: 'bind-slots' }, ...slots),
      );
    });
    return this.panel(
      'Controls',
      'panel--settings panel--controls',
      h('h2', {}, 'Controls'),
      h(
        'p',
        { class: 'sub' },
        'Choose a key, then press the new key. Esc cancels; Delete removes a second key.',
      ),
      h('div', { class: 'settings' }, ...rows),
      h('p', { class: 'menu-hint' }, `Gamepad: ${PAD_HINT}`),
      h(
        'div',
        { class: 'menu-row' },
        this.backButton(),
        this.button('reset-keys', 'Reset to defaults', () => {
          save.updateSettings({ keys: defaultKeys() });
          if (this.top) this.top.focus = 'reset-keys';
          this.render();
        }),
      ),
    );
  }

  private pausePanel(): HTMLElement {
    const { game } = this;
    const level = game.level;
    const replay = game.mode === 'replay';
    const test = game.mode === 'test';
    return this.panel(
      'Paused',
      'panel--pause',
      h('h2', {}, replay ? 'Replay paused' : 'Paused'),
      h(
        'p',
        { class: 'sub' },
        test ? `Test play — ${level.def.name}` : `Level ${levelLabel(level)} — ${level.def.name}`,
      ),
      h(
        'div',
        { class: 'menu-list' },
        this.button('resume', 'Resume', () => game.togglePause()),
        !replay && this.button('restart', 'Restart level', () => game.restart()),
        !test &&
          this.button('levels', 'Select level', () => {
            this.afterMenuPanel = 'levels';
            game.quitToMenu();
          }),
        this.button('settings', 'Settings', () => this.open('settings')),
        test
          ? this.button('editor', 'Back to editor', () => game.openEditor())
          : this.button('quit', replay ? 'Stop replay' : 'Quit to menu', () => {
              if (replay) this.afterMenuPanel = 'levels';
              game.quitToMenu();
            }),
      ),
    );
  }

  private clearedPanel(): HTMLElement {
    const { game } = this;
    const r = game.lastClear;
    if (!r) return this.panel('Level clear', 'panel--cleared');
    if (r.test) {
      return this.panel(
        'Test clear',
        'panel--cleared',
        h('h2', {}, 'Level clear!'),
        h('p', { class: 'sub' }, `Test play — ${game.level.def.name}`),
        h(
          'dl',
          { class: 'stats' },
          h('div', { class: 'stat' }, h('dt', {}, 'Time'), h('dd', {}, formatTime(r.timeMs))),
          h(
            'div',
            { class: 'stat' },
            h('dt', {}, 'Diamonds'),
            h('dd', {}, `${r.collected} / ${r.need}`),
          ),
          h(
            'div',
            { class: 'stat' },
            h('dt', {}, 'Level score'),
            h('dd', {}, String(r.levelScore)),
          ),
        ),
        h(
          'div',
          { class: 'menu-list' },
          this.button('editor', 'Back to editor', () => game.openEditor(), {
            'data-autofocus': true,
          }),
          this.button('again', 'Play again', () => game.retryTest()),
        ),
      );
    }
    const level = game.levels[r.levelIndex]!;
    const rec = game.save.record(level.id);
    const badge = (text: string): HTMLElement => h('span', { class: 'badge' }, text);
    const row = (label: string, value: string, extra?: HTMLElement | false): HTMLElement =>
      h('div', { class: 'stat' }, h('dt', {}, label), h('dd', {}, value, extra || null));

    if (r.replay) {
      return this.panel(
        'Replay complete',
        'panel--cleared',
        h('h2', {}, 'Replay complete'),
        h('p', { class: 'sub' }, `Level ${levelLabel(level)} — ${level.def.name}`),
        h(
          'dl',
          { class: 'stats' },
          row('Time', formatTime(r.timeMs)),
          row('Level score', String(r.levelScore)),
        ),
        h(
          'div',
          { class: 'menu-list' },
          this.button('again', 'Watch again', () => game.watchReplay(r.levelIndex)),
          this.button('levels', 'Back to levels', () => {
            this.afterMenuPanel = 'levels';
            game.quitToMenu();
          }),
        ),
      );
    }

    const last = r.levelIndex + 1 >= game.levels.length;
    const fresh = r.saved?.newStars ?? 0;
    const goal = (bit: number, text: string): HTMLElement =>
      h(
        'li',
        { class: `star-goal${r.stars & bit ? ' got' : ''}${fresh & bit ? ' new' : ''}` },
        h('span', { class: 'star' }, r.stars & bit ? '★' : '☆'),
        text,
        fresh & bit && !(bit === STAR_CLEAR && r.saved?.firstClear) ? badge('New') : null,
      );
    return this.panel(
      'Level clear',
      'panel--cleared',
      h('h2', {}, `Level ${levelLabel(level)} clear!`),
      h('p', { class: 'sub' }, level.def.name),
      h(
        'ul',
        { class: 'star-goals', 'aria-label': `${starCount(r.stars)} of 3 stars` },
        goal(STAR_CLEAR, 'Cleared'),
        goal(STAR_TREASURE, `Treasure ${Math.min(r.collected, r.treasure)} / ${r.treasure}`),
        goal(STAR_SPEED, `Under par ${formatTime(r.par * 1000)}`),
      ),
      h(
        'dl',
        { class: 'stats' },
        row(
          'Time',
          formatTime(r.timeMs),
          r.saved?.newBestTime && !r.saved.firstClear && badge('Best'),
        ),
        row('Diamonds', `${r.collected} / ${r.need}`),
        row('Time bonus', `+${r.timeBonus}`),
        row(
          'Level score',
          String(r.levelScore),
          r.saved?.newBestScore && !r.saved.firstClear && badge('Best'),
        ),
        rec && row('Personal best', `${rec.bestScore} · ${formatTime(rec.bestTimeMs)}`),
        row('Total score', String(game.score)),
        row('Lives', String(game.lives)),
      ),
      h(
        'div',
        { class: 'menu-list' },
        this.button('next', last ? 'Finish' : 'Next level', () => game.nextLevel(), {
          'data-autofocus': true,
        }),
        this.button('retry', 'Retry level', () => game.retryLevel()),
        this.button('levels', 'Select level', () => {
          this.afterMenuPanel = 'levels';
          game.quitToMenu();
        }),
      ),
    );
  }

  private gameOverPanel(): HTMLElement {
    const { game } = this;
    const level = game.levels[game.levelIndex]!;
    return this.panel(
      'Game over',
      'panel--gameover',
      h('h2', { class: 'danger-text' }, 'Game over'),
      h(
        'p',
        { class: 'sub' },
        `${game.deathReason}. Level ${levelLabel(level)} — ${level.def.name}`,
      ),
      h(
        'dl',
        { class: 'stats' },
        h('div', { class: 'stat' }, h('dt', {}, 'Score'), h('dd', {}, String(game.score))),
      ),
      h(
        'div',
        { class: 'menu-list' },
        this.button('retry', 'Try this level again', () => game.retryLevel()),
        this.button('levels', 'Select level', () => {
          this.afterMenuPanel = 'levels';
          game.quitToMenu();
        }),
        this.button('menu', 'Main menu', () => game.quitToMenu()),
      ),
    );
  }

  private wonPanel(): HTMLElement {
    const { game } = this;
    return this.panel(
      'You win',
      'panel--won',
      h('h2', { class: 'logo' }, 'YOU WIN!'),
      h('p', { class: 'sub' }, 'Every cave cleared.'),
      h(
        'dl',
        { class: 'stats' },
        h('div', { class: 'stat' }, h('dt', {}, 'Final score'), h('dd', {}, String(game.score))),
      ),
      h(
        'div',
        { class: 'menu-list' },
        this.button('levels', 'Select level', () => {
          this.afterMenuPanel = 'levels';
          game.quitToMenu();
        }),
        this.button('menu', 'Main menu', () => game.quitToMenu()),
      ),
    );
  }
}
