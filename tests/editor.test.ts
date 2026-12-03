import { describe, expect, it } from 'vitest';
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
} from '../src/editor/model';
import { validateLevel } from '../src/world/validate';

describe('editor model', () => {
  it('starts from a valid blank level', () => {
    const def = blankLevel();
    expect(def.map).toHaveLength(32);
    expect(def.map.every((r) => r.length === 48)).toBe(true);
    expect(validateLevel(def).errors).toEqual([]);
  });

  it('paints cells and keeps the start and exit unique', () => {
    let map = blankLevel().map;
    map = paint(
      map,
      [
        [5, 5],
        [6, 5],
      ],
      '*',
    );
    expect(map[5]!.slice(5, 7)).toBe('**');
    map = paint(map, [[10, 10]], 'P');
    expect(map.join('').split('P')).toHaveLength(2);
    expect(map[10]![10]).toBe('P');
  });

  it('builds rectangles, lines and flood regions', () => {
    expect(rectCells(3, 3, 1, 2)).toHaveLength(6);
    expect(rectOutline(0, 0, 4, 4)).toHaveLength(16);
    expect(lineCells(0, 0, 4, 2)).toHaveLength(5);
    const map = paint(blankLevel().map, rectCells(10, 10, 12, 12), ' ');
    expect(floodCells(map, 11, 11)).toHaveLength(9);
  });

  it('normalises imported files', () => {
    const def = normaliseLevel({ name: 'X', time: 5, need: -3, theme: 'nope', map: ['#~P'] });
    expect(def.map).toHaveLength(32);
    expect(def.map[0]).toBe('##P' + '#'.repeat(45)); // unknown "~" becomes wall
    expect(def.time).toBe(10);
    expect(def.need).toBe(1);
    expect(def.theme).toBe('topsoil');
    expect(() => normaliseLevel('nope')).toThrow();
  });

  it('round-trips through the level-file format', () => {
    const def = blankLevel();
    expect(normaliseLevel(JSON.parse(levelJson(def)))).toEqual(def);
    expect(levelJson(def).split('\n').length).toBeGreaterThan(32); // one row per line
    expect(levelFileName('Thin Ice!')).toBe('thin-ice.json');
  });

  it('undoes and redoes', () => {
    const h = new History();
    const a = blankLevel().map;
    const b = paint(a, [[3, 3]], 'O');
    h.push(a);
    expect(h.undo(b)).toEqual(a);
    expect(h.redo(a)).toEqual(b);
    expect(h.canRedo).toBe(false);
  });
});
