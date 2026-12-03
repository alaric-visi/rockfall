# Roadmap

| Phase | Focus                                     | Status        |
| ----- | ----------------------------------------- | ------------- |
| 0     | Project structure, tooling and bug fixes  | Done (v0.1.0) |
| 1     | Engine groundwork                         | Done (v0.2.0) |
| 2     | Visual overhaul (PixiJS)                  | Done (v0.3.0) |
| 3     | Sound overhaul                            | Done (v0.4.0) |
| 4     | New mechanics, enemies and a level editor | Done (v0.5.0) |
| 5     | Content: worlds and levels                | Done (v0.6.0) |
| 6     | Polish and 1.0 release                    | Done (v1.0.0) |

## Phase 1 — Engine groundwork

- Fixed-timestep simulation decoupled from rendering, so movement can be interpolated.
- Seeded random numbers and input recording, so a run replays exactly.
- Screen flow: title, level select, pause menu, settings.
- Progress, best scores and settings saved in the browser.
- Level validator tool: diamonds obtainable, exit reachable.

## Phase 2 — Visual overhaul

- Move rendering to PixiJS (WebGL).
- Smooth movement between tiles, with weight to falls and landings.
- Wall and dirt tiles that blend with their neighbours, so tunnels have proper edges.
- More player animation (digging, pushing, idle, celebration).
- Particles and lighting: glowing diamonds, portal light, darker depths.
- A tile set and palette per world.
- Polished screens, transitions and in-game feedback (floating scores, title cards).
  The HUD itself stays as HTML above the playfield, for readability and accessibility.
- Optional CRT shader, colour-blind-safe palette, and reduced-motion support.

## Phase 3 — Sound overhaul

- Mixer with separate music and effects volume.
- Effects attenuated by distance from the player, so you hear off-screen rockfalls.
- A music track per world, a tension layer as the clock runs down, and short stingers.
- Everything stays synthesised at runtime.

## Phase 4 — Mechanics and editor

- New mechanics: teleport pads, coloured keys and doors, dynamite, spreading fungus,
  time crystals, heavy boulders, one-way gates, ice.
- New enemies: a burrower that tunnels through dirt and a patrolling sentry.
- An in-browser level editor with play-testing and export.

## Phase 5 — Content

- Five worlds of seven levels each, with their own theme and music.
- Each world introduces one or two mechanics, then combines them with earlier ones.
- Up to three stars per level: clear it, collect the treasure, beat par time.
- An automatic solver proves every level can be finished, records a playthrough for CI to
  replay, and sets the treasure and par targets.

## Phase 6 — Polish and release

- Gamepad support, key rebinding, swipe controls.
- Performance checks, auto-pause when the tab is hidden, and browser smoke tests in Chromium,
  Firefox and WebKit on CI.
- Screenshots and GIF for the README, then a 1.0 release.

## Beyond 1.0

Ideas, not promises: more worlds, a level-sharing format (levels as a link), time-attack
leaderboards built on the replay system, and a "watch a solution" hint for stuck players.
