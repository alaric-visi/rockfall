import { levelLabel } from '../world/levels';
import { LOW_TIME } from '../core/constants';
import type { Game } from '../game';

const el = (id: string): HTMLElement => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing #${id}`);
  return e;
};

/** Returns an updater that writes the HUD, touching the DOM only when a value changes. */
export function createHud(): (game: Game) => void {
  const nodes = {
    level: el('hLevel'),
    gems: el('hGems'),
    gemWrap: el('hGemWrap'),
    score: el('hScore'),
    time: el('hTime'),
    timeWrap: el('hTimeWrap'),
    lives: el('hLives'),
    items: el('hItems'),
    itemsWrap: el('hItemsWrap'),
  };
  const last: Record<string, string> = {};
  const setItems = (keys: number, dynamite: number): void => {
    const k = `items.${keys}.${dynamite}`;
    if (last[k]) return;
    for (const key of Object.keys(last)) if (key.startsWith('items.')) delete last[key];
    last[k] = '1';
    nodes.itemsWrap.hidden = !keys && !dynamite;
    const parts: Node[] = [];
    ['red', 'blue', 'yellow'].forEach((name, i) => {
      if (!(keys & (1 << i))) return;
      const pip = document.createElement('i');
      pip.className = `key-pip key-${name}`;
      pip.title = `${name} key`;
      parts.push(pip);
    });
    if (dynamite) parts.push(document.createTextNode(` ✱${dynamite}`));
    nodes.items.replaceChildren(...parts);
  };
  const set = (
    key: keyof typeof nodes,
    value: string,
    prop: 'textContent' | 'className' = 'textContent',
  ): void => {
    const k = `${key}.${prop}`;
    if (last[k] === value) return;
    last[k] = value;
    nodes[key][prop] = value;
  };

  return (game) => {
    if (game.screen === 'menu' || game.screen === 'editor') {
      for (const k of ['level', 'gems', 'score', 'time', 'lives'] as const) set(k, '–');
      set('gemWrap', '', 'className');
      set('timeWrap', '', 'className');
      setItems(0, 0);
      return;
    }
    const w = game.run.world;
    const secs = Math.max(0, Math.ceil(game.secondsLeft));
    set('level', game.mode === 'test' ? 'TEST' : levelLabel(game.level));
    set('gems', `${w.collected}/${w.need}`);
    set('gemWrap', w.exit.open ? 'go' : '', 'className');
    set('score', game.mode === 'replay' ? String(game.run.score) : String(game.score));
    set('time', String(secs));
    set('timeWrap', secs <= LOW_TIME ? 'low' : '', 'className');
    set('lives', game.mode === 'replay' ? '–' : String(game.lives));
    setItems(w.keys, w.dynamite);
  };
}
