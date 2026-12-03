import { describe, expect, it } from 'vitest';
import { DEATH_MS, EXIT_MS, SIM_MS, START_LIVES } from '../src/core/constants';
import { T } from '../src/core/tiles';
import { Game } from '../src/game';
import { InputState } from '../src/input/input';
import { Camera } from '../src/render/camera';
import { SaveStore } from '../src/save/save';
import { memoryStore } from './helpers';

function setup() {
  let t = 0;
  const input = new InputState();
  const save = new SaveStore(memoryStore());
  const game = new Game(input, new Camera(), save, () => t);
  const advance = (ms: number, step = 1000 / 60): void => {
    for (let done = 0; done < ms; done += step) {
      t += step;
      game.update(step);
    }
  };
  /** Make the current level winnable in one step: quota met, exit next to the player. */
  const rigForWin = (): void => {
    const w = game.run.world;
    w.collected = w.need;
    w.exit.open = true;
    w.grid[w.player.y]![w.player.x + 1] = T.EXIT;
  };
  return { game, input, save, advance, rigForWin };
}

describe('game flow', () => {
  it('starts on the menu', () => {
    expect(setup().game.screen).toBe('menu');
  });

  it('losing a life restarts the level after the death animation', () => {
    const { game, advance } = setup();
    game.newGame(0);
    game.run.die('test');
    expect(game.screen).toBe('dying');
    advance(DEATH_MS + 50);
    expect(game.screen).toBe('play');
    expect(game.lives).toBe(START_LIVES - 1);
  });

  it('runs out of lives into game over, and retry restores them', () => {
    const { game, advance } = setup();
    game.newGame(0);
    for (let i = 0; i < START_LIVES; i++) {
      game.run.die('test');
      advance(DEATH_MS + 50);
    }
    expect(game.screen).toBe('gameover');
    game.retryLevel();
    expect(game.screen).toBe('play');
    expect(game.lives).toBe(START_LIVES);
  });

  it('restart is ignored during the death animation (no dodging a lost life)', () => {
    const { game, advance } = setup();
    game.newGame(0);
    game.run.die('test');
    game.restart();
    expect(game.screen).toBe('dying');
    advance(DEATH_MS + 50);
    expect(game.lives).toBe(START_LIVES - 1);
  });

  it('restarting a level gives back no score (no farming diamonds)', () => {
    const { game } = setup();
    game.newGame(0);
    game.run.addScore(40);
    expect(game.score).toBe(40);
    game.restart();
    expect(game.score).toBe(0);
  });

  it('screen timings do not depend on display refresh rate', () => {
    const at60 = setup();
    const at144 = setup();
    for (const s of [at60, at144]) {
      s.game.newGame(0);
      s.game.run.die('test');
    }
    at60.advance(DEATH_MS - 100, 1000 / 60);
    at144.advance(DEATH_MS - 100, 1000 / 144);
    expect([at60.game.screen, at144.game.screen]).toEqual(['dying', 'dying']);
    at60.advance(200, 1000 / 60);
    at144.advance(200, 1000 / 144);
    expect([at60.game.screen, at144.game.screen]).toEqual(['play', 'play']);
  });

  it('the simulation advances the same amount at any frame rate', () => {
    const a = setup();
    const b = setup();
    a.game.newGame(0);
    b.game.newGame(0);
    a.advance(2000, 1000 / 60);
    b.advance(2000, 1000 / 144);
    expect(Math.abs(a.game.run.tick - b.game.run.tick)).toBeLessThanOrEqual(1);
    expect(a.game.run.tick).toBeCloseTo(2000 / SIM_MS, -1);
  });

  it('pause stops the clock', () => {
    const { game, advance } = setup();
    game.newGame(0);
    game.togglePause();
    const before = game.run.world.ticksLeft;
    advance(2000);
    expect(game.run.world.ticksLeft).toBe(before);
  });

  it('a held direction moves at the game pace, not the key-repeat rate', () => {
    const { game, input, advance } = setup();
    game.newGame(0);
    const x0 = game.run.world.player.x;
    input.press('right');
    for (let i = 0; i < 20; i++) {
      input.press('right'); // OS auto-repeat
      advance(30);
    }
    input.release('right');
    const steps = game.run.world.player.x - x0;
    expect(steps).toBeGreaterThanOrEqual(4);
    expect(steps).toBeLessThanOrEqual(6); // ~600 ms / 120 ms, not 20
  });

  it('clearing a level saves the result, unlocks the next and offers a replay', () => {
    const { game, input, save, advance, rigForWin } = setup();
    game.newGame(0);
    advance(200);
    rigForWin();
    input.press('right');
    advance(100);
    expect(game.screen).toBe('exiting'); // celebration first
    advance(EXIT_MS);
    expect(game.screen).toBe('cleared');
    expect(game.lastClear?.saved?.firstClear).toBe(true);
    expect(save.isUnlocked(game.levels, 1)).toBe(true);

    // (Replay determinism is covered in run.test.ts; this world was rigged, so just check the flow.)
    expect(game.watchReplay(0)).toBe(true);
    expect(game.mode).toBe('replay');
    game.quitToMenu();
    expect(game.mode).toBe('live');
    expect(game.screen).toBe('menu');
  });

  it('next level carries score and lives forward', () => {
    const { game, input, advance, rigForWin } = setup();
    game.newGame(0);
    rigForWin();
    input.press('right');
    advance(100 + EXIT_MS);
    const score = game.score;
    game.nextLevel();
    expect(game.levelIndex).toBe(1);
    expect(game.score).toBe(score);
    expect(game.screen).toBe('play');
  });

  it('queues effects for the renderer and hands each over once', () => {
    const { game } = setup();
    game.newGame(0);
    game.effect(3, 4, 'dig');
    expect(game.takeEffects()).toMatchObject([{ x: 3, y: 4, kind: 'dig' }]);
    expect(game.takeEffects()).toEqual([]);
  });

  it('a tap shorter than a tick still takes a step', () => {
    const { game, input, advance } = setup();
    game.newGame(0);
    advance(100);
    const x0 = game.run.world.player.x;
    input.press('right');
    input.release('right'); // released before the next tick
    advance(100);
    expect(game.run.world.player.x).toBe(x0 + 1);
    advance(500);
    expect(game.run.world.player.x).toBe(x0 + 1); // and only one step
  });
});
