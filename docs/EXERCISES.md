# Exercise generation and grading

The curriculum data (`curriculum/omt/`, see its [README](../curriculum/README.md)) describes what to practice. This document describes how `src/exercises/` turns a blueprint into an exercise, grades an answer and rates difficulty. Everything here is pure TypeScript with no Vue or DOM dependency, so the same code can run in the app, in tests and in scripts.

```text
blueprint (data) ──generateExercise(blueprint, seed)──▶ exercise ──grade(exercise, response)──▶ evaluation
                                                        │
                                                        └─ features ─▶ difficulty 0–1 ─▶ generateNear / nextTarget
```

## Music theory core (`src/theory/`)

| Module | Provides |
| --- | --- |
| `pitch.ts` | Spelled pitches (letter, accidental, octave), MIDI numbers, pitch classes, staff steps, spelling a key from MIDI |
| `interval.ts` | Generic size + quality, semitones, interval between two spelled pitches, transposition that keeps spelling, inversion, Chinese names |
| `scale.ts` | Scales by letter pattern and semitones (diatonic modes, three minor forms, pentatonic, blues, whole-tone, octatonic, hexatonic, acoustic, chromatic), keys and signatures, relative/parallel keys, scale degrees |
| `chord.ts` | Triads and seventh chords, inversions, chord recognition from played keys, Roman numerals in a key |
| `post-tonal.ts` | Pitch-class sets: normal order, prime form, interval-class vector, Tn/In, symmetry; twelve-tone row forms, labels and matrix |

Conventions follow Open Music Theory:

- Roman numerals: case and `o ø +` give the triad quality; a capital numeral with 7 is a major seventh chord except V7 (and VII7 in minor), which are dominant sevenths. Applied chords are realized in the key of their target (`V7/ii` is V7 of D minor in C). `V64` is the cadential six-four (dominant bass under the tonic triad). Augmented sixths are built on ♭6, 1, ♯4 (+2 for French, +♭3 for German); `CTo7` is ♯2–♯4–6 over the tonic. The progression engine's `style: "blues"` makes every capital seventh a dominant seventh, as in the twelve-bar blues.
- Normal order and prime form use Rahn's packing (compare first-to-last, then first-to-second-to-last, …). This reproduces all 208 entries of the book's set-class table (3–9 notes); Forte's packing would differ on six (5-20, 6-Z29, 6-31, 7-Z18, 7-20, 8-26). `set-classes.json` is that table, and a test recomputes every entry. Following the book, 10 and 11 are written `T` and `E`, and inversion is written `In` (I8: each x becomes 8 − x).
- Twelve-tone labels default to P0 on C (fixed zero); `labeling: "first-pc"` makes the given row P0 (moveable zero). I0 starts on P0's first pitch class; Rn and RIn are the retrogrades of Pn and In.

## Generation

Each engine reads the blueprint's `params` (hard constraints, validated once: unknown names or values throw), draws from a seeded generator (mulberry32), and returns the musical content, an expected answer and difficulty features. The same blueprint and seed always give the same exercise. The prompt template's `{placeholders}` are filled from the engine's values; the curriculum test fails if any placeholder is left unfilled.

Some engines take an `ask` param when one musical object supports several questions: an interval can be built, identified, inverted or measured in semitones (ordered/unordered pitch intervals, pitch-class intervals, interval classes); a chord can be built or named by quality, chord symbol (`Cmi/E♭`) or figures; a scale can be played or reduced to a degree, a mode's color note (the book's table: Dorian ↑6̂, Phrygian ↓2̂, Lydian ↑4̂, Mixolydian and Aeolian ↓7̂) or a collection name (WT0, OCT1,2, HEX3,4); a pitch-class set can be put in normal order or prime form, transposed, inverted, complemented, related to another set by Tn/In, or realized as any member of a set class. A rhythm can be generated within constraints or fixed to a pattern such as a hemiola, and its meter can itself be the question. A progression can carry labels (PAC, 导音省略, R) for identification questions and a soprano line that decides the top voice, so a PAC really has do on top (chords are voiced over a bass in octave 3, and each soprano note takes the octave nearest the previous one); Roman numerals include applied chords to any degree (`V42/bIII`, `Ger+6/V`), augmented-sixth and common-tone chords, V+7, V9 and V13.

The blueprint's `response` decides the answer form: keyboard responses get note, chord, progression or rhythm answers; `choice` gets four options with distractors close to the answer (same size other quality, other inversions, neighboring key signatures…); `label` gets a list of accepted spellings.

Generation retries when a draw breaks a constraint (for example a transposition that would need a triple sharp). The cantus-firmus generator uses rejection sampling against the book's melodic rules: start and end on the final, end 2–1, no repeated notes, leaps of at most a fifth, a step back after a fourth or fifth, no two leaps in a row in one direction and never three, no tritone or seventh leaps, a single climax, range within an octave.

## Grading (`grade.ts`)

| Answer | Comparison | Mistakes reported |
| --- | --- | --- |
| Notes as a set (single notes, chords) | MIDI numbers (`exact`) or pitch classes (`class`); required bass for inversions; doubling allowed; `any` when several answers are right (a note at interval class n above or below) | missing, extra, octave (right pitch class, wrong octave), quality (a half step off), bass; and the name of the chord actually played |
| Set class | Played pitch classes reduced to prime form (or interval-class vector), optional bass | the class or vector actually played |
| Notes in order (scales, melodies, lines, rows) | Edit-distance alignment of expected and played notes | each missing, extra or wrong note with its position |
| Chords in order (progressions) | Notes pressed within 150 ms form one chord; pitch classes and bass per chord (and the top note when a soprano is given); a chord's fifth (and a V13's ninth) may be omitted | missing/extra chord tones, wrong bass, missing/extra chords; parallel fifths and octaves when `checkVoiceLeading` is on |
| Rhythm | First tap aligned to the first note; each onset within ±120 ms; swing shifts off-beat eighths to two-thirds of the beat | early/late with the deviation, missed notes, extra taps |
| Choice / label | Index; labels normalized (case, ♯/♭, spaces, dashes); pitch-class lists compared ordered or as sets | the correct answer |
| First-species counterpoint | The book's rules: consonances only, start on P1/P5/P8 (P1/P8 below), end on P1/P8 by contrary stepwise motion with a leading tone (a half step up to the final, except in Phrygian, where the cantus falls the half step), no parallel or direct fifths/octaves, no tritone or seventh leaps, at most three same-size imperfect consonances in a row, voices within a twelfth | errors for rules the book states as forbidden; warnings for its "avoid" rules (crossing, overlap, repeated notes, double climax, unisons mid-phrase, sixth or wider leaps, a large leap without a step back, two leaps in one direction) |

Each evaluation has `correct` (no errors; warnings allowed), a 0–1 `score` for partial credit, and the list of mistakes with Chinese feedback.

The keyboard reports no spelling, so a keyboard answer is graded by sound: playing D♭ for C♯ is accepted. Spelling is tested only through `choice` and `label` responses.

## Difficulty (`difficulty.ts`)

- **Item difficulty**: every engine reports features between 0 and 1 (for intervals: size, compound, quality rarity, accidentals, direction). The score is the mean of the factors the blueprint lists in `difficulty`; `difficultyLevel` maps it to 1–5. The weights are uniform and uncalibrated; they rank items within one blueprint rather than across blueprints.
- **Target difficulty**: params are hard constraints and difficulty is a soft target. `generateNear(blueprint, target, seed)` generates candidates within the constraints, returns the one closest to the target, and reports the difficulty range the constraints allow, so a target outside that range is visible instead of silently breaking a constraint.
- **Adaptive practice**: `nextTarget` is a two-down/one-up staircase: two correct answers raise the target by 0.1, one mistake lowers it. It settles where the learner succeeds about 71% of the time.

## Limits and next steps

- Only first species is graded; other species generate a cantus firmus but return an ungraded answer.
- Voice-leading checks cover parallel fifths and octaves only; spacing, doubling and resolution rules from the SATB and harmony chapters are not yet checked.
- Difficulty factors and weights come from the book's ordering and common practice, not from learner data. Recording per-knowledge-point results would allow calibration later.
- The practice screen still uses its own melody generator. Connecting the curriculum needs UI for choice/label answers and for showing chords, key signatures and rhythms.
