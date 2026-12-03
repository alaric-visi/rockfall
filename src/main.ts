// Self-hosted fonts (Latin subset, only the weights the UI uses) so the game works offline.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './styles/main.css';

import { AudioDirector } from './audio/director';
import { applyAudioSettings, ensureAudio, getMixer } from './audio/engine';
import { playUi } from './audio/sfx';
import { Game } from './game';
import { InputState } from './input/input';
import { bindKeyboard } from './input/keyboard';
import { GamepadInput } from './input/gamepad';
import { bindSwipe, bindTouchPad } from './input/touch';
import { Camera } from './render/camera';
import { PixiView } from './render/pixi/view';
import { browserStore, SaveStore } from './save/save';
import { bindControls } from './ui/controls';
import { toggleFullscreen } from './ui/fullscreen';
import { controlsHint, lastDevice, onDevice, useDevice } from './ui/hints';
import { createHud } from './ui/hud';
import { Menu } from './ui/menu';
import { Editor } from './editor/editor';

/** Longest step we simulate in one frame, so a backgrounded tab doesn't lurch forward. */
const MAX_FRAME_MS = 100;

const canvas = document.getElementById('game') as HTMLCanvasElement;

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const save = new SaveStore(browserStore(), reducedMotion);
const input = new InputState();
const camera = new Camera();
const game = new Game(input, camera, save);
const menu = new Menu(document.getElementById('menu')!, game, playUi);
const updateHud = createHud();
const editor = new Editor(game, browserStore());

// Fonts must be ready before the renderer draws any text.
await Promise.all([
  document.fonts.load("700 16px 'JetBrains Mono'"),
  document.fonts.load("800 16px 'Inter'"),
]).catch(() => {});
const view = await PixiView.create(canvas);

const hint = document.getElementById('hint')!;
function showHint(): void {
  hint.textContent = controlsHint(save.settings.keys, lastDevice());
}
onDevice(showHint);
showHint();

save.onSettings((s) => {
  applyAudioSettings(s);
  camera.shakeEnabled = s.screenShake;
  view.applySettings({
    lighting: s.lighting,
    crt: s.crt,
    colourBlind: s.colourBlind,
    reducedMotion,
  });
  document.body.classList.toggle('colour-blind', s.colourBlind);
  document.body.classList.toggle('no-dpad', !s.dpad);
  showHint();
});

bindKeyboard(input, {
  keys: () => save.settings.keys,
  used: () => useDevice('keys'),
  captured: () => editor.isOpen || menu.isCapturing(),
  menuOpen: () => menu.isOpen(),
  menuKey: (e) => menu.handleKey(e),
  pause: () => game.togglePause(),
  toggleMap: () => game.toggleMap(),
  toggleFullscreen,
  restart: () => game.restart(),
});
bindTouchPad(document.getElementById('pad')!, input);
bindSwipe(canvas, input);
addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'touch') useDevice('touch');
  },
  true,
);
const gamepad = new GamepadInput(input, {
  captured: () => editor.isOpen || menu.isCapturing(),
  menuOpen: () => menu.isOpen(),
  menu: (cmd) => menu.gamepad(cmd),
  pause: () => game.togglePause(),
  toggleMap: () => game.toggleMap(),
  used: () => useDevice('pad'),
});
const syncControls = bindControls(game, save, {
  openLevels: () => menu.openLevels(),
  openMainMenu: () => menu.openMainMenu(),
});

const director = new AudioDirector(game);

// Start audio immediately when the browser permits autoplay; otherwise keep listening on user
// gestures so a suspended context always resumes on the first click, tap or keypress.
ensureAudio();
const unlock = (): void => {
  ensureAudio();
};
for (const ev of ['keydown', 'pointerdown', 'click', 'touchend'] as const) {
  addEventListener(ev, unlock, true);
}

// Switching tabs or apps mid-level pauses the game rather than leaving the clock running.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.screen === 'play' && game.mode !== 'replay') game.togglePause();
  else if (!document.hidden && getMixer()) ensureAudio();
});

let lastFrame = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(MAX_FRAME_MS, Math.max(0, now - lastFrame));
  lastFrame = now;
  gamepad.poll(now);
  game.update(dt);
  director.update();
  view.draw(game, performance.now());
  updateHud(game);
  syncControls(game);
}
requestAnimationFrame(frame);

// Debug handle for the browser console in development builds only.
if (import.meta.env.DEV) Object.assign(window, { rockfall: { game, save, director } });
