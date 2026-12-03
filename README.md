# Rockfall

A boulder-and-diamond cave puzzler for the browser, in the spirit of the 8-bit classics
such as _Boulder Dash_ and _Repton_.

Dig through the earth, collect enough diamonds to open the exit portal, and get out before the
clock runs down. Rocks fall, eggs hatch, and demons hunt you through the tunnels you dig.

![Rockfall gameplay: the miner digs through the Magma Core collecting diamonds](docs/images/gameplay.gif)

<table>
  <tr>
    <td><img src="docs/images/title.png" alt="Title screen" width="400"></td>
    <td><img src="docs/images/levels.png" alt="Level select, grouped by world with stars" width="400"></td>
  </tr>
  <tr>
    <td><img src="docs/images/dig.png" alt="The Dig Site" width="400"></td>
    <td><img src="docs/images/slate.png" alt="Slate Deeps, with a teleport pad" width="400"></td>
  </tr>
  <tr>
    <td><img src="docs/images/crypt.png" alt="The Crypt" width="400"></td>
    <td><img src="docs/images/editor.png" alt="The level editor" width="400"></td>
  </tr>
</table>

## How to play

| Keyboard (default) | Gamepad            | Action                                             |
| ------------------ | ------------------ | -------------------------------------------------- |
| Arrows / WASD      | D-pad / left stick | Move and dig                                       |
| Space / X          | A or X             | Light dynamite                                     |
| M                  | Y or Select        | Survey map of the whole level (time keeps running) |
| P / Esc            | Start              | Pause                                              |
| R                  | (pause menu)       | Restart the level (costs no life)                  |
| F                  |                    | Fullscreen                                         |

Every key can be changed in **Settings → Controls**. Menus work with the keyboard, a gamepad, a
mouse or touch. On touch screens, swipe on the cave to walk (keep your finger down to keep
going, drag the other way to turn) or use the on-screen d-pad, which can be hidden in Settings.
Switching to another tab pauses the game.

**The rules**

- **Quota and portal.** Each level needs a set number of diamonds. Once you have them the
  portal opens, and you still have to reach it. Every tunnel you dig is also your escape route.
- **Rocks fall.** A falling rock crushes you, and it shatters any diamond it lands on, so dig in
  the right order. Rocks and eggs wobble for a moment before they drop. Rounded objects roll
  off one another.
- **Eggs hatch demons.** Let an egg fall and it cracks, then hatches a demon that hunts you and
  eats diamonds. Drop a rock on it.
- **Spirits follow walls.** They keep a wall on their left, forever, so they are predictable.
  Open a path at the right moment and a spirit glides into a cage and becomes a diamond.
- **Keys open safes.** Pick up the key and every safe on the level becomes a diamond.

Deeper caves add coloured keys and doors, dynamite and brittle walls, teleport pads, one-way
gates, ice, heavy boulders that grind through dirt, spreading fungus that crystallises into
diamonds if you box it in, time crystals, and two more creatures: burrowers that tunnel towards
you and sentries on patrol. **How to play** in the game describes them all.

There are five worlds of seven levels. Each level has three stars to earn: clear it, collect
its treasure (usually every diamond), and finish under par time.

## Development

You need [Node.js](https://nodejs.org/) 20.19 or later (see `.nvmrc`).

```sh
npm install
npm run dev        # local dev server with hot reload
npm test           # rules, replay, save, game-flow and level-file tests (Vitest)
npm run levels     # check every level file and print a summary
npm run solve      # let the solver play every level and save its replays
npm run lint       # ESLint
npm run typecheck  # TypeScript, no emit
npm run build      # production build into dist/
npm run e2e        # browser smoke tests in Chromium, Firefox and WebKit (Playwright)
npm run preview    # serve the production build
```

`npm run e2e` needs the browsers first: `npx playwright install chromium firefox webkit`. CI runs
the smoke tests in all three engines.

The build is a static site with relative paths, so `dist/` can be hosted anywhere: GitHub Pages,
itch.io, or any web server.

### Project layout

```
index.html              page shell
levels/                 a folder per world, one JSON file per level (see levels/README.md)
  solutions/            the solver's recorded playthroughs, replayed by the tests
public/                 static files copied as-is (favicon)
src/
  main.ts               boot, wiring and the frame loop
  game.ts               session: screens, lives, score, the fixed-step loop, replays
  core/                 constants, tiles, seeded RNG, hashing
  world/                the rules: level loading, physics, player, demons, spirits, validator
  play/                 a single level attempt (LevelRun), input recording and replays
  save/                 settings and progress in localStorage
  render/               camera, sprites drawn in code, edge-matching (autotile), thumbnails
    pixi/               the PixiJS renderer: lighting, particles, CRT filter, transitions
    textures/           procedurally painted terrain and effect textures
  audio/                mixer, instruments, positional sound effects, music sequencer,
                        songs (as tracker-style notation) and the music director
  input/                keyboard and touch input
  ui/                   menus, HUD, button bar, fullscreen
  editor/               the level editor (model.ts is the testable, DOM-free part)
  styles/               page CSS
tools/                  command-line tools (level checker, solver)
tests/                  Vitest tests
docs/ROADMAP.md         development plan
docs/MUSIC.md           how to write music in the game's notation
```

The rules in `src/world/` have no DOM or audio dependencies. They talk to the rest of the game
through the `WorldHooks` interface, which is why they can be tested headless.

### Determinism and replays

The simulation advances in fixed 40 ms ticks, independent of the display's frame rate. Every
source of randomness comes from a seeded generator, and the player's input is recorded as one
byte per tick. A level, a seed and that input stream reproduce a run exactly; that is all a
saved replay contains. If you change a rule in a way that would make old replays play out
differently, bump `RULES_VERSION` in `src/core/constants.ts`; replays from other versions, or of
levels whose contents changed, are ignored.

All graphics are drawn in code (`src/render/sprites/`, `src/render/textures/`) and all sound is
synthesised at runtime (`src/audio/`). The project has no binary art or audio assets.

### Sound

Everything you hear is synthesised by the Web Audio API: NES-style pulse waves, triangle bass and
noise drums. Each cave has its own original track, with a tension layer that comes in when the
clock is low or danger is near, and short stingers for starting, clearing and failing a level.
Sound effects are placed around the alien: distant rockfalls are quieter, muffled and panned
left or right. The music is written as text in `src/audio/songs.ts`; see
[docs/MUSIC.md](docs/MUSIC.md).

### Rendering

The playfield is drawn with [PixiJS](https://pixijs.com/) on WebGL, falling back to Canvas 2D
(without lighting or the CRT effect) where WebGL isn't available; add `?renderer=canvas` to the
URL to try the fallback. The renderer only reads game state. To draw movement smoothly between
cells, the rules log each move, `LevelRun` keeps the recent ones with the tick they happened
on, and the renderer interpolates using the fraction of a tick that has elapsed. Visual themes
are plain data in `src/core/themes.ts`; terrain textures for each theme are painted once at
startup, with variants for every combination of open neighbours so tunnels get proper edges.

### Adding a level

Open **Level editor** from the main menu. Paint with the tile palette (brush, rectangles with
Shift for outlines, flood fill, eyedropper; right mouse button paints a second tile), set the
name, time, quota and theme, and watch the live check on the right. **Play-test** drops you
straight into the level (no lives lost, nothing saved) and **Back to editor** returns. Your work
is kept in the browser as a draft. **Export** downloads a `.json` file: put it in a world folder
such as `levels/3-slate-deeps/` with the next number prefix and run `npm run levels`.

You can also copy a file in `levels/` and edit the map by hand (legend in `levels/README.md`).
Either way, `npm run levels` checks the format and works out which diamonds, safes and cages the player
can actually reach, whether the exit can be reached, how many diamonds can be lost before the
level becomes impossible (the slack), and how long it takes just to walk to the exit. Errors fail
CI; warnings are advice.

Then run `npm run solve -- --stars <level-id>`. The solver plays the level under the real rules
(planning routes, checking each step a few ticks ahead, backtracking over what to fetch next),
saves its winning replay to `levels/solutions/<id>.json`, and sets the level's `treasure` and
`par` from what it managed. `npm test` replays every solution, so a level change that makes a
level impossible, or a rules change that breaks it, fails CI. If the solver can't finish a
level, that is usually a sign it is unfair or broken; a few tricks it doesn't know (luring
spirits into cages, squashing creatures on purpose) should only ever be bonuses.

A level's id comes from its filename without the number (`03-the-vault.json` is `the-vault`),
so you can reorder levels without losing players' saved records.

## Deploying to GitHub Pages

`.github/workflows/deploy.yml` builds and publishes the site on every push to `main`. In the
repository settings, set **Pages → Source** to **GitHub Actions**.

## Credits

Developed with the help of Claude (Anthropic). Inspired by _Boulder Dash_ (First Star Software)
and _Repton_ (Superior Software). Rockfall is an independent tribute with no connection to
either; all code, art, sound and levels are original.

## License

[MIT](LICENSE), covering code, art, sound and levels.
