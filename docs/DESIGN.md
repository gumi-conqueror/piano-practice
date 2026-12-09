# Design

## Goal

Music-theory drill sites make hands-on practice slow: every question needs the mouse, there is no automatic next question, and dictation is entered by clicking notes onto a staff. Piano Practice turns "question → play → feedback → next question" into one uninterrupted loop. Success means a player can put their hands on a MIDI keyboard and keep practicing without touching the computer.

It is a personal tool first, then shared with a small group. Features follow real practice feedback rather than completeness.

## Requirements

From the user's original brief:

| Requirement | Status |
| --- | --- |
| Read mode: see the score, play the right keys | Done |
| Listen mode: score hidden, hear it, play it back | Done |
| Automatic next question | Done |
| Correct note durations as an optional, harder level | Done (onset and key duration, loose or strict) |
| Timeline that shows differences with color | Done |
| MIDI input and score rendering, Web and desktop | Done |
| Simultaneous notes (chords) as an option | Later |
| Left/right hand as a difficulty parameter | Later |
| Combined "follow and repeat" mode with optional score and timeline | Later |
| Generate by target difficulty, judge difficulty | Engines and grading done for the curriculum ([Exercises](EXERCISES.md)); not yet in the practice screen |

## Practice rules

- A question is one 4/4 bar on C-major white keys, generated from the rhythm, range and adjacent-interval settings.
- Notes are judged by exact pitch (including octave) and order. A wrong note keeps the current target, so the player corrects it and continues. A held key cannot answer twice; repeated notes need a new press.
- The question completes when every note is matched **and every key is released**. Extra notes pressed before that count as wrong notes.
- With automatic next question on, the next question starts after a short pause (1 s, or 2.5 s with a timing check) once every key from any device is released.
- Listen mode plays an optional C4 reference tone and then the bar. Input during playback is not graded. The score appears after completion or after "看答案".
- "示范/重听", "重弹" and "看答案" count as help. Showing note names in read mode also counts as help.
- **一次弹对** (clean) means no wrong notes, no help, and, when timing is checked, every note within tolerance.
- Timing check, when on, aligns the first matched note to beat 1 and compares each note's onset and held duration with the notation at the selected tempo. Loose allows ±200 ms, strict ±100 ms. Timing never blocks completion; it only affects the clean count and the timeline colors.
- Question settings are fixed during a session. "MIDI 键盘也由本应用发声" can change at any time.
- Settings are saved in `localStorage`. Session results are not stored.

## Input and sound

Every device produces the same `NoteEvent` (`key`, `midi`, `on`, `at`). `key` pairs a release with its press; practice logic treats it as opaque.

- Computer keys A–K play C4–C5 (W E T Y U are black keys). Window blur releases them.
- The on-screen piano uses pointer capture, so a release always reaches the pressed key.
- MIDI uses Web MIDI in the browser and `midir` through Tauri on desktop. Only Note On/Off messages are used; velocity 0 is a release. One device is open at a time. Closing or losing a device releases its held notes, so practice never waits for a lost note-off. Desktop polls the device list every 2 s while connected; the browser uses Web MIDI state events.
- Sound is synthesized with Web Audio. Screen and computer-key input always sound; MIDI input sounds only when enabled, because digital pianos have their own sound.

## Offline

The app makes no network requests. `index.html` carries one Content-Security-Policy for both builds: only the app's own origin and Tauri IPC. The desktop window refuses navigation away from its bundled pages. The footer's project link is the only exception: it opens a new browser tab on the Web, and the system browser on desktop through the opener plugin, whose permission allows only that URL.

## Code map

| Path | Responsibility |
| --- | --- |
| `src/practice/music.ts` | Settings, defaults and validation; question generation; note names |
| `src/practice/attempt.ts` | Note matching, completion and timing analysis (pure functions) |
| `src/composables/usePractice.ts` | Session state: phases, help, statistics, automatic next question |
| `src/composables/useSound.ts` | Demonstration playback and input monitoring |
| `src/input/` | Device adapters: MIDI decoding, Web MIDI/Tauri MIDI, computer keys |
| `src/components/` | Score (VexFlow), timeline, on-screen piano, settings panel |
| `src/App.vue` | Page layout and wiring between input, sound and practice |
| `src-tauri/src/midi.rs` | Native MIDI port listing and one streaming connection |
| `src-tauri/src/lib.rs` | Desktop setup, opener plugin and navigation guard |
| `curriculum/` | Knowledge points and exercise blueprints derived from Open Music Theory ([schema](../curriculum/README.md)) |
| `src/theory/` | Spelled pitches, intervals, scales and keys, chords and Roman numerals, pitch-class sets and rows |
| `src/exercises/` | Exercise engines, grading and difficulty for the curriculum ([algorithms](EXERCISES.md)) |

`src/practice/`, `src/theory/` and `src/exercises/` have no Vue, DOM or Tauri imports (enforced by ESLint), so Node tests run them directly.

## Validation

- `npm test`: generation, settings parsing, note matching, completion, timing and MIDI decoding.
- `npm run test:ui`: Playwright on the production build — both modes, timing feedback, settings, narrow layout, CSP, and a simulated MIDI keyboard through both the Web MIDI and Tauri IPC adapters (`tests/fixtures/midi-source.mjs`).
- `npm run test:desktop` (Windows): a built WebView2 window, native MIDI commands, opener scope and the navigation guard.
- Physical devices: the user confirmed Chrome with a Roland GO-88PX on 2026-11-17. Re-check with a real keyboard after changing the MIDI adapters.

## Open questions

- Follow and repeat: play along in real time, or listen first and then repeat? The two are different skills and need different timing anchors.
- Hands: hint only, or a real constraint? Plain MIDI does not reveal which hand played.
- Chords in curriculum exercises are graded as notes pressed within 150 ms; is that right for slow players?
- Does long-term history matter enough to store it?
