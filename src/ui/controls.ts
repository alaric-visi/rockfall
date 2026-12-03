import { keyName, type Command } from '../input/bindings';
import type { Game } from '../game';
import type { SaveStore } from '../save/save';
import { toggleFullscreen, watchFullscreen } from './fullscreen';

const button = (id: string): HTMLButtonElement => {
  const b = document.getElementById(id);
  if (!(b instanceof HTMLButtonElement)) throw new Error(`Missing button #${id}`);
  return b;
};

export interface ControlsNav {
  openLevels(): void;
  openMainMenu(): void;
}

/** The button bar under the playfield. Sound toggles share state with the Settings menu. */
export function bindControls(
  game: Game,
  save: SaveStore,
  nav: ControlsNav,
): (game: Game) => void {
  const levels = button('btnLevels');
  const quit = button('btnQuit');
  levels.onclick = () => nav.openLevels();
  quit.onclick = () => {
    if (game.mode === 'test') game.openEditor();
    else nav.openMainMenu();
  };

  button('btnMap').onclick = () => game.toggleMap();
  button('btnPause').onclick = () => game.togglePause();
  button('btnRestart').onclick = () => game.restart();

  const sfx = button('btnSound');
  const music = button('btnMusic');
  sfx.onclick = () => save.updateSettings({ sfxOn: !save.settings.sfxOn });
  music.onclick = () => save.updateSettings({ musicOn: !save.settings.musicOn });
  const full = button('btnFullscreen');
  full.onclick = toggleFullscreen;
  const syncFull = watchFullscreen(full);
  const labelled: [string, string, Command][] = [
    ['btnMap', 'Map', 'map'],
    ['btnPause', 'Pause', 'pause'],
    ['btnRestart', 'Restart', 'restart'],
    ['btnFullscreen', 'Fullscreen', 'fullscreen'],
  ];
  save.onSettings((s) => {
    for (const [id, text, cmd] of labelled) {
      const b = button(id);
      const key = keyName(s.keys[cmd][0]);
      // The fullscreen button relabels itself on entering and leaving fullscreen.
      b.dataset.keyLabel = key;
      if (id !== 'btnFullscreen') b.textContent = `${text} (${key})`;
    }
    syncFull();
    sfx.textContent = `SFX: ${s.sfxOn ? 'On' : 'Off'}`;
    music.textContent = `Music: ${s.musicOn ? 'On' : 'Off'}`;
  });

  // Bar buttons keep focus after a click; blur so Space/Enter don't re-trigger them mid-game.
  document
    .querySelectorAll<HTMLButtonElement>('.controls button')
    .forEach((b) => b.addEventListener('click', () => b.blur()));

  let lastQuitLabel = '';
  return (g) => {
    const label =
      g.mode === 'test' && g.screen !== 'menu' && g.screen !== 'editor'
        ? 'Editor'
        : g.screen === 'menu' || g.screen === 'editor'
          ? 'Menu'
          : 'Quit';
    if (label !== lastQuitLabel) {
      lastQuitLabel = label;
      quit.textContent = label;
    }
  };
}
