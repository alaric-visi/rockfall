# Changelog

All notable changes are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-03

### Added

- Gamepad support (standard layout: d-pad or stick to move, A or X for dynamite, Y or Select
  for the map, Start to pause, A and B to select and go back in menus, with auto-repeat).
- Key rebinding in Settings → Controls: two keys per command, saved with your settings, and
  every hint in the game (the bar under the playfield, How to play, the button labels) follows
  your choices. Bindings use physical key positions, so WASD works on any keyboard layout.
- Swipe controls on touch screens, and a setting to hide the on-screen d-pad.
- Control hints switch between keyboard, gamepad and touch versions to match what you last used.
- The game pauses itself when you switch to another tab or app.
- Browser smoke tests (Playwright) that build the game and play it in Chromium, Firefox and
  WebKit, run on CI for every push.
- Screenshots and a gameplay GIF in the README; Open Graph tags for link previews.

## [0.6.0] - 2026-12-02

### Added

- Five worlds of seven levels: The Dig Site, Clay Pits, Slate Deeps, The Crypt and Magma Core.
  28 new levels, each world teaching its own mechanics before mixing them with earlier ones.
- Stars: one for clearing a level, one for collecting its treasure, one for beating par time.
  Shown on the level cards, per world, on the main menu and on the results screen (new stars
  are marked).
- Level select grouped by world; levels are numbered by world (1-1 to 5-7) everywhere.
- An automatic solver (`npm run solve`) that plays each level under the real rules, saves the
  winning replay in `levels/solutions/`, and with `--stars` sets each level's treasure and par.
  A test replays every solution, so CI proves every level can be finished with all its stars.
- Optional `treasure` and `par` fields in level files.

### Changed

- Levels live in a folder per world (`levels/<n>-<world>/`), each with a `world.json` giving
  its name, theme and blurb. Levels take their world's theme.
- Thin Ice is reworked for the Slate Deeps (fungus and creatures moved to the Crypt), Locks and
  Charges moves to Magma Core, and Restless Spirits needs 10 diamonds so caging spirits is a
  bonus rather than a requirement.
- The editor's built-in level list is grouped by world.

## [0.5.0] - 2026-12-02

### Added

- New mechanics: teleport pads, red/blue/yellow keys and doors, dynamite (Space or X lights a
  charge in front of you; 3x3 blast with chain reactions), brittle walls, spreading fungus (turns
  to diamonds when boxed in, to stone if it grows past 120 cells), time crystals (+15 s), heavy
  boulders (can't be pushed; once falling they grind down through dirt), one-way gates and ice.
- New creatures: burrowers, which tunnel through dirt towards you, and sentries, which patrol
  back and forth. Falling rocks crush every kind of creature.
- A level editor (main menu → Level editor): tile palette, brush, rectangle and outline, flood
  fill, eyedropper, two-button painting, undo/redo, level properties, live checking, built-in
  levels to start from, import/export as `.json`, copy to clipboard, an autosaved draft, and
  one-click play-testing with unlimited lives.
- Two levels that show off the new mechanics: Locks and Charges, and Thin Ice.
- HUD shows held keys and dynamite; a dynamite button on the touch pad; How to play lists the new
  tiles; art, lighting, particles and sounds for everything new.
- The level checker understands keys and doors, dynamite and brittle walls, teleports, and how
  many diamonds fungus could crystallise into.

### Changed

- Rules version 2 (and a new replay encoding with room for the action button): best-run replays
  recorded with 0.4 or earlier are no longer offered.

### Fixed

- A key tap shorter than one simulation tick (40 ms) was ignored. Every tap now takes a step.

## [0.4.0] - 2026-12-02

### Added

- An original soundtrack: a title theme and a track for each cave (Dig Site, Clay Pits, Slate
  Deeps, The Crypt, Magma Core), each with its own key, tempo and instrumentation.
- A music sequencer with tracker-style notation (see `docs/MUSIC.md`), NES-style pulse waves at
  12.5%, 25% and 50% duty, triangle bass, noise drums, arpeggios, chord stabs, pads, vibrato and
  echo.
- A tension layer (driving hi-hats, a pulsing bass note and risers) that fades in when the clock
  is low or a demon or spirit is close; the music also speeds up when time is short.
- Stingers for starting a level, clearing it, dying, game over and winning the game.
- Crossfades between tracks; the music is muffled while paused or on the survey map.
- Positional sound: effects from rocks, eggs, demons, spirits and the portal are quieter, duller
  and panned the further they are from the alien.
- Menu sounds for moving, selecting and going back.
- Consecutive diamonds play a rising scale.
- A rolling-rock sound; reworked digging, landing, shattering, hatching and other effects.
- A mixer with a compressor, and a master volume setting.

### Changed

- The game no longer calls the audio code directly; it raises sounds that the audio layer plays.
- Sound only starts after the first key press, click or tap (as browsers require).

## [0.3.0] - 2026-12-02

### Added

- New renderer built on PixiJS (WebGL, with a Canvas 2D fallback).
- Smooth movement: the player, rocks, eggs, demons and spirits glide between cells instead of
  jumping. Rolling and pushed rocks turn as they go; rocks squash on landing; wobbling rocks tilt.
- Terrain that joins up: dirt has crumbly, rounded edges along tunnels; walls show exposed faces;
  the tunnel floor is shaded where earth overhangs it; buried objects sit in hollows.
- Five visual themes (Topsoil, Clay Pits, Slate Deeps, The Crypt, Magma Core), one per level,
  each with its own palette, lighting and floating particles. Levels choose with a `theme` field.
- Lighting: the alien carries a lamp; diamonds, the portal, spirits, demons, keys and cracking
  eggs give off light; deeper parts of a level are darker.
- Particles: dirt flies when digging, dust when rocks land, sparkles and rings on pickups,
  shards when a diamond shatters, shell and goo bursts, swirling light around the open portal,
  glints on diamonds.
- Floating score numbers, a level title card, and iris transitions when a level starts, when
  you die and when you leave through the portal.
- New player animations: digging, pushing, idling (breathing, looking around) and celebrating
  as you hop into the portal.
- CRT screen effect (curvature, scanlines, colour fringing, vignette) as a WebGL shader.
- Settings: lighting and glow, CRT effect, colour-blind friendly colours (grey stone walls and a
  blue portal instead of red brick and green; HUD colours change to match).
- Level select shows a map thumbnail and the theme for each level.

### Changed

- The CSS scanline overlay is replaced by the CRT shader. The old "CRT scanlines" setting
  carries over as "CRT screen effect".
- Reaching the exit plays a short celebration before the results screen.
- With reduced motion, transitions fade instead of zooming and there are fewer particles.

### Fixed

- Locked level cards lost their text when the mouse hovered over them.

## [0.2.0] - 2026-12-02

### Added

- Menus: title screen with Continue, level select, how to play, settings, pause, level-clear
  results, game over and win screens. All keyboard (arrows, Enter, Esc) and touch navigable.
- Level select. Each level unlocks when the previous one is cleared.
- Saved progress, best score and best time per level, in the browser's local storage.
- Replays: the best-scoring run of each level is recorded and can be watched from level select.
- Settings: effects and music on/off and volume, screen shake, CRT scanlines, reset progress.
  Shake and scanlines default to off when the system asks for reduced motion.
- `npm run levels`: a level validator that checks reachability of diamonds, safes, cages and
  the exit, and reports slack and walking time. It also runs in the test suite and CI.
- The title screen drifts slowly over the level as a backdrop.

### Changed

- The simulation now runs in fixed 40 ms ticks with seeded randomness, so the game plays the
  same at any frame rate and runs can be replayed exactly. The player steps every 120 ms
  (was 115 ms); physics is unchanged at 160 ms.
- Clearing a level shows a results screen instead of moving straight on.
- Game over offers to retry the level with full lives instead of restarting from level 1.

### Fixed

- Restarting a level, or dying, no longer keeps the points scored in that attempt. Before,
  you could collect diamonds, restart and collect them again for unlimited score and lives.
  Extra lives earned in an attempt you then fail are also taken back.

## [0.1.0] - 2026-12-02

### Changed

- Split the single-file prototype into a Vite + TypeScript project with separate modules for
  rules, rendering, audio, input and UI.
- Moved the levels into `levels/*.json`.
- Fonts are now bundled with the game instead of loaded from Google Fonts, so it works offline.
- Subtitle changed from "Repton-style puzzler" to "boulder-and-diamond puzzler".

### Fixed

- Holding a direction key moved the player at the operating system's key-repeat rate
  (about 30 steps a second) instead of the game's pace.
- Messages, the death animation, the level-clear pause, camera easing and screen shake were
  timed in frames, so they ran faster on high-refresh-rate displays. They now use real time.
- Fullscreen was detected from the window size, so a maximised window could count as
  fullscreen. It now uses the Fullscreen API.
- The Restart button worked during the death animation, which let you skip losing a life.
- A key released while the window was unfocused could stay "held".
- Browser shortcuts such as Cmd+R also triggered game actions.

### Added

- Tests for physics, player moves, game flow and level files.
- ESLint, Prettier, EditorConfig, and GitHub Actions for CI and GitHub Pages deployment.
