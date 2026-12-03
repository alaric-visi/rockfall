/**
 * Visual themes: palette, lighting and ambient particles for a cave. Pure data (no DOM), so the
 * level validator can check theme names. Colours are hex strings for canvas drawing.
 */
export interface Theme {
  name: string;
  label: string;
  dirt: { base: string; light: string; dark: string; speck: string; pebble: string };
  wall: { brick: string; light: string; dark: string; mortar: string };
  floor: { base: string; spot: string };
  /** Lightmap ambient colour near the top of the level and at the bottom (darker depths). */
  ambientTop: number;
  ambientDeep: number;
  /** Colour of the player's lamp. */
  lamp: number;
  /** Ambient floating particles. */
  motes: 'dust' | 'embers' | 'spores' | 'frost';
  moteColour: number;
}

export const THEMES: Record<string, Theme> = {
  topsoil: {
    name: 'topsoil',
    label: 'Topsoil',
    dirt: {
      base: '#5b3a1e',
      light: '#8a5e32',
      dark: '#3a2410',
      speck: '#7a4f28',
      pebble: '#9a8670',
    },
    wall: { brick: '#8a2f2f', light: '#b0453c', dark: '#5c1d1d', mortar: '#241010' },
    floor: { base: '#0b0a0c', spot: '#141117' },
    ambientTop: 0x8a8278,
    ambientDeep: 0x3c3846,
    lamp: 0xffe2b0,
    motes: 'dust',
    moteColour: 0xd8c8a8,
  },
  clay: {
    name: 'clay',
    label: 'Clay Pits',
    dirt: {
      base: '#7a3e22',
      light: '#b0623a',
      dark: '#4a2212',
      speck: '#94502e',
      pebble: '#c49a78',
    },
    wall: { brick: '#4f5d6e', light: '#73849a', dark: '#2c3540', mortar: '#151a20' },
    floor: { base: '#0d0908', spot: '#191010' },
    ambientTop: 0x8a7468,
    ambientDeep: 0x3e2e2e,
    lamp: 0xffd8a0,
    motes: 'dust',
    moteColour: 0xe0b090,
  },
  slate: {
    name: 'slate',
    label: 'Slate Deeps',
    dirt: {
      base: '#3c4656',
      light: '#5f6e84',
      dark: '#232a36',
      speck: '#4c586a',
      pebble: '#8a96a8',
    },
    wall: { brick: '#6e5a3a', light: '#97805a', dark: '#43361f', mortar: '#1a140b' },
    floor: { base: '#07090d', spot: '#0e121a' },
    ambientTop: 0x6c7890,
    ambientDeep: 0x262c3e,
    lamp: 0xd8e8ff,
    motes: 'frost',
    moteColour: 0xc8e0ff,
  },
  crypt: {
    name: 'crypt',
    label: 'The Crypt',
    dirt: {
      base: '#3e3448',
      light: '#625474',
      dark: '#241d2c',
      speck: '#4e4258',
      pebble: '#8c7e98',
    },
    wall: { brick: '#3f5a3c', light: '#5f8258', dark: '#243622', mortar: '#0e160d' },
    floor: { base: '#08070b', spot: '#110e16' },
    ambientTop: 0x6c6478,
    ambientDeep: 0x2a2236,
    lamp: 0xe0f0ff,
    motes: 'spores',
    moteColour: 0x9cf0c0,
  },
  magma: {
    name: 'magma',
    label: 'Magma Core',
    dirt: {
      base: '#3a2a26',
      light: '#5e4038',
      dark: '#201614',
      speck: '#4c3430',
      pebble: '#8a6050',
    },
    wall: { brick: '#7a2412', light: '#c8481c', dark: '#4a120a', mortar: '#ff7a20' },
    floor: { base: '#0c0605', spot: '#1a0b08' },
    ambientTop: 0x9a5a48,
    ambientDeep: 0x4a2018,
    lamp: 0xffc890,
    motes: 'embers',
    moteColour: 0xff9a40,
  },
};

export const DEFAULT_THEME = 'topsoil';

export const themeFor = (name: string | undefined): Theme =>
  THEMES[name ?? DEFAULT_THEME] ?? THEMES[DEFAULT_THEME]!;

/**
 * Colour-blind friendly override: walls become cool grey stone, clearly distinct from any
 * dirt colour in brightness and hue for red-green colour blindness.
 */
export const CB_WALL = { brick: '#7d8894', light: '#b4bec8', dark: '#474f58', mortar: '#1c2026' };
