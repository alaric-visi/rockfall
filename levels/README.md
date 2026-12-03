# Levels

Each world is a folder (`1-dig-site/`, `2-clay-pits/`, ...) holding a `world.json` and one
JSON file per level. Worlds and levels load in name order, so keep the numeric prefixes.

`world.json`: `name`, `theme` (`topsoil`, `clay`, `slate`, `crypt` or `magma`: the look and
the music) and `blurb` (shown on the level select).

| Field      | Meaning                                                                    |
| ---------- | -------------------------------------------------------------------------- |
| `name`     | Shown on the level-select and intro banner                                 |
| `time`     | Seconds on the clock                                                       |
| `need`     | Diamonds required to open the exit portal                                  |
| `treasure` | Optional: diamonds for the treasure star (default: every diamond and safe) |
| `par`      | Optional: seconds for the speed star (default: 60% of `time`)              |
| `intro`    | One-line hint shown when the level starts                                  |
| `map`      | 32 rows of 48 characters (the playfield)                                   |
| `theme`    | Optional: overrides the world's theme                                      |

`npm run solve -- --stars <id>` sets `treasure` and `par` from the solver's own run, and saves
that run to `solutions/<id>.json`; the tests replay it to prove the level can be finished.

## Map legend

The quickest way to make a level is the in-game **Level editor** (main menu), which exports files
in this format. By hand, these are the characters:

| Char | Tile                                          | Char            | Tile                                                                                    |
| ---- | --------------------------------------------- | --------------- | --------------------------------------------------------------------------------------- |
| `#`  | Wall                                          | `T`             | Teleport pad (each sends you to the next, in reading order)                             |
| `.`  | Dirt                                          | `r` `b` `y`     | Red, blue, yellow key                                                                   |
| ` `  | Empty space                                   | `R` `B` `Y`     | Door of that colour (needs its key)                                                     |
| `O`  | Rock                                          | `d`             | Dynamite (Space lights a charge ahead of you)                                           |
| `*`  | Diamond                                       | `W`             | Brittle wall (only dynamite breaks it)                                                  |
| `E`  | Egg (hatches a demon when it falls and lands) | `F`             | Fungus (spreads; crystallises into diamonds if boxed in, turns to stone past 120 cells) |
| `K`  | Gold key (turns every safe into a diamond)    | `+`             | Time crystal (+15 seconds)                                                              |
| `S`  | Safe                                          | `Q`             | Heavy boulder (can't be pushed; once falling, grinds down through dirt)                 |
| `M`  | Demon                                         | `^` `>` `v` `<` | One-way gate (enter only in the arrow's direction)                                      |
| `G`  | Spirit (follows the wall on its left)         | `I`             | Ice (you slide until something stops you)                                               |
| `C`  | Cage (turns a spirit into a diamond)          | `U`             | Burrower (tunnels through dirt towards you)                                             |
| `P`  | Player start (exactly one)                    | `N` `Z`         | Sentry patrolling sideways / up and down                                                |
| `X`  | Exit portal (exactly one)                     |                 |                                                                                         |

Floor tiles (gates, ice, teleport pads) are for the player only: rocks, creatures and fungus
treat them as walls.

Rows shorter than 48 characters, or missing rows, are padded with wall.
Run `npm run levels` to check every level: format, start and exit, which diamonds, safes and
cages are reachable, the slack (diamonds you can afford to lose) and the walking time to the exit.
The level's id is its filename without the number prefix, so levels can be reordered freely.
