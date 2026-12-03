# Writing music for Rockfall

All music is synthesised at runtime from the data in `src/audio/songs.ts`. There are no audio
files. Each song is a small "tracker" score.

## Notation

Every pattern is a string with one token per sixteenth-note step (16 steps to a bar):

| Token | Meaning                                  |
| ----- | ---------------------------------------- |
| `A4`  | Play A in octave 4 (`C#5`, `Bb3`, `E#4`) |
| `-`   | Keep holding the previous note           |
| `.`   | Silence                                  |
| `\|`  | Bar line (ignored; for readability)      |

Drums use letters: `k` kick, `s` snare, `h` closed hi-hat, `o` open hi-hat, `t` tom. Combine
them in one token (`kh`). A pattern shorter than the song repeats, so a one-bar drum loop is fine.

```ts
lead: 'A4 . C5 . E5 . D5 C5 B4 - - - A4 - - - | ...',
bass: eighths('A2 A2 E3 A2 A2 A2 G2 A2'), // helper: eight notes, two steps each
drums: 'k . h . s . h . k . h . s . h h',
```

## Parts of a song

| Field                     | What it does                                                       |
| ------------------------- | ------------------------------------------------------------------ |
| `bpm`, `bars`             | Tempo and length                                                   |
| `chords`                  | One chord per bar (`Am`, `G7`, `Cmaj7`, `Bbmaj7`, `Edim`, `Dsus4`) |
| `lead`, `counter`, `bass` | Melodic lines, each with a `Voice` (waveform, volume, vibrato)     |
| `arp`                     | Arpeggiates the bar's chord (`up`, `down`, `updown`)               |
| `stab`                    | Short off-beat chord hits                                          |
| `pad`                     | A soft sustained chord at the start of each bar                    |
| `echo`                    | How much of the song is sent to the echo                           |
| `loop`                    | Background tracks loop; stingers play once                         |

Waveforms: `pulse12`, `pulse25`, `pulse50` (the classic 8-bit pulse duties), `triangle`, `sine`,
`sawtooth`.

The game adds a **tension layer** automatically (driving hi-hats and a pulsing root note taken
from `chords`) when the clock is low or a demon or spirit is close.

## Which song plays when

- Title screen: `title`.
- In a level: the song whose id matches the level's `theme`.
- Stingers (`STINGERS`): `start` at the beginning of a level, `clear`, `death`, `gameover`, `won`.

`npm test` checks that every song compiles, every pattern is whole bars, every note name and
chord is valid, and every theme has a track.
