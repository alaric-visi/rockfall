import { describe, expect, it } from 'vitest';
import {
  commandFor,
  defaultKeys,
  keyHint,
  keyName,
  rebind,
  sanitiseKeys,
  unbind,
} from '../src/input/bindings';
import { GamepadInput, padDirection, type MenuCommand } from '../src/input/gamepad';
import { InputState } from '../src/input/input';
import { swipeDirection } from '../src/input/touch';
import { sanitise } from '../src/save/save';

describe('key bindings', () => {
  it('maps the default keys', () => {
    const k = defaultKeys();
    expect(commandFor(k, 'KeyW')).toBe('up');
    expect(commandFor(k, 'ArrowLeft')).toBe('left');
    expect(commandFor(k, 'Space')).toBe('action');
    expect(commandFor(k, 'KeyQ')).toBeUndefined();
  });

  it('moves a key from one command to another', () => {
    const k = rebind(defaultKeys(), 'action', 0, 'KeyW');
    expect(k.action).toEqual(['KeyW', 'KeyX']);
    expect(k.up).toEqual(['ArrowUp']);
    expect(commandFor(k, 'KeyW')).toBe('action');
  });

  it('gives a command its default back if it loses its only key', () => {
    let k = rebind(defaultKeys(), 'map', 0, 'KeyQ');
    k = rebind(k, 'pause', 0, 'KeyQ');
    expect(k.pause).toEqual(['KeyQ']);
    expect(k.map).toEqual(['KeyM']);
  });

  it('refuses reserved keys and keeps at least one key', () => {
    const d = defaultKeys();
    expect(rebind(d, 'up', 0, 'Escape')).toBe(d);
    expect(rebind(d, 'up', 0, 'Enter')).toBe(d);
    expect(unbind(d, 'up', 1).up).toEqual(['ArrowUp']);
    expect(unbind(d, 'map', 0).map).toEqual(['KeyM']);
  });

  it('cleans up saved bindings', () => {
    const k = sanitiseKeys({
      up: ['KeyI', 'KeyI', 'Escape', 3],
      action: ['KeyI'],
      bogus: ['KeyZ'],
    });
    expect(k.up).toEqual(['KeyI']);
    expect(k.action).toEqual(['Space', 'KeyX']); // KeyI was already taken
    expect(k.down).toEqual(['ArrowDown', 'KeyS']);
    expect(sanitiseKeys('nonsense')).toEqual(defaultKeys());
    // A custom key that is another command's default wins over that default.
    expect(sanitiseKeys({ action: ['KeyW'] }).up).toEqual(['ArrowUp']);
  });

  it('is part of the saved settings', () => {
    expect(sanitise({}).settings.keys).toEqual(defaultKeys());
    expect(sanitise({ settings: { keys: { map: ['Tab'] } } }).settings.keys.map).toEqual(['KeyM']);
    expect(sanitise({}).settings.dpad).toBe(true);
  });

  it('names keys and builds the hint line', () => {
    expect(keyName('KeyW')).toBe('W');
    expect(keyName('ArrowUp')).toBe('↑');
    expect(keyName('Digit3')).toBe('3');
    expect(keyHint(defaultKeys())).toMatch(/^Arrows \/ WASD move · Space dynamite · M map/);
    const k = rebind(rebind(defaultKeys(), 'up', 0, 'KeyI'), 'left', 0, 'KeyJ');
    expect(keyHint(k)).toMatch(/^I J ↓ → move/);
  });
});

type FakePad = { connected: boolean; axes: number[]; buttons: { pressed: boolean }[] };
const pad = (pressed: number[] = [], axes: number[] = [0, 0]): FakePad => ({
  connected: true,
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })),
});

describe('gamepad', () => {
  it('reads the d-pad and the stick', () => {
    expect(padDirection(pad([14]) as unknown as Gamepad)).toBe('left');
    expect(padDirection(pad([], [0.2, 0.9]) as unknown as Gamepad)).toBe('down');
    expect(padDirection(pad([], [-0.8, 0.6]) as unknown as Gamepad)).toBe('left');
    expect(padDirection(pad([], [0.3, -0.3]) as unknown as Gamepad)).toBeNull();
  });

  function harness(menuOpen = false) {
    const input = new InputState();
    let current: FakePad | null = pad();
    const log: string[] = [];
    const gp = new GamepadInput(
      input,
      {
        captured: () => false,
        menuOpen: () => menuOpen,
        menu: (c: MenuCommand) => log.push(c),
        pause: () => log.push('pause'),
        toggleMap: () => log.push('map'),
      },
      () => [current as unknown as Gamepad],
    );
    return { input, gp, log, set: (p: FakePad | null) => (current = p) };
  }

  it('holds a direction while the pad does', () => {
    const h = harness();
    h.set(pad([15]));
    h.gp.poll(0);
    expect(h.input.dirCode()).toBe(2);
    h.input.takeFresh();
    h.set(pad());
    h.gp.poll(16);
    expect(h.input.dirCode()).toBe(0);
  });

  it('fires buttons once per press', () => {
    const h = harness();
    h.set(pad([0, 9]));
    h.gp.poll(0);
    h.gp.poll(16);
    expect(h.input.takeAction()).toBe(true);
    expect(h.input.takeAction()).toBe(false);
    expect(h.log).toEqual(['pause']);
  });

  it('navigates menus with auto-repeat', () => {
    const h = harness(true);
    h.set(pad([13]));
    h.gp.poll(0);
    h.gp.poll(100);
    h.gp.poll(400);
    h.gp.poll(450);
    h.gp.poll(540);
    h.set(pad([0]));
    h.gp.poll(600);
    expect(h.log).toEqual(['down', 'down', 'down', 'confirm']);
    expect(h.input.dirCode()).toBe(0);
  });
});

describe('swipes', () => {
  it('needs a minimum distance and follows the stronger axis', () => {
    expect(swipeDirection(10, 5)).toBeNull();
    expect(swipeDirection(30, 5)).toBe('right');
    expect(swipeDirection(-5, -40)).toBe('up');
    expect(swipeDirection(-25, 24)).toBe('left');
  });
});
