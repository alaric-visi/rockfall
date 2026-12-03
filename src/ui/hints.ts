import { keyHint, type KeyBindings } from '../input/bindings';

/** The kind of controller the player last used, so on-screen hints can match it. */
export type Device = 'keys' | 'pad' | 'touch';

let device: Device =
  typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
const listeners: ((d: Device) => void)[] = [];

export const lastDevice = (): Device => device;

export function useDevice(d: Device): void {
  if (d === device) return;
  device = d;
  for (const fn of listeners) fn(d);
}

export function onDevice(fn: (d: Device) => void): void {
  listeners.push(fn);
}

export const PAD_HINT = 'D-pad / stick move · A dynamite · Y map · Start pause';
export const TOUCH_HINT = 'Swipe or use the pad to move · ✱ dynamite';

/** The reminder line under the playfield. */
export function controlsHint(keys: KeyBindings, d: Device = device): string {
  if (d === 'pad') return PAD_HINT;
  if (d === 'touch') return TOUCH_HINT;
  return keyHint(keys);
}

/** The reminder at the foot of the main menu. */
export function menuHint(d: Device = device): string {
  if (d === 'pad') return 'D-pad to choose · A to select · B to go back';
  if (d === 'touch') return 'Tap to choose';
  return 'Arrows to choose · Enter to select · Esc to go back';
}
