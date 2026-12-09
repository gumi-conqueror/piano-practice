# Curriculum data

Semi-structured knowledge and exercise blueprints derived from **Open Music Theory, Version 2** (Gotham, Gullings, Hamm, Hughes, Jarvis, Lavengood, Peterson; ed. Maher), <https://viva.pressbooks.pub/openmusictheory/>. The book is licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Statements here are short paraphrases in Chinese, organized by the book's parts and chapters, with a link to each source chapter. This data is an adaptation of the book and is licensed CC BY-SA 4.0 as well; see [LICENSE](LICENSE) for the attribution. Two chapters carry other terms on their pages, so the data keeps only their titles and links:

- *Fragile, Absent, and Emergent Tonics* (Megan Lavengood) is CC BY-NC-SA 4.0, which forbids commercial use and cannot be relicensed as BY-SA.
- *Composing with Twelve Tones* (Mark Gotham) is "All Rights Reserved".

The data is the blueprint for exercises: each chapter lists what a learner should know (`knowledge`) and the kinds of exercises that test it (`exercises`). Exercises with an `engine` can be generated and graded by `src/exercises/`; the rest describe future or non-keyboard tasks.

## Files

- `omt/book.json`: book metadata, license and the ordered list of parts.
- `omt/<part-id>.json`: one book part and its chapters.

Validate with `npm run test` (the curriculum test checks structure, references and engine parameters).

## Chapter

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | The chapter slug from its URL, e.g. `intervals`. |
| `title` | string | Chapter title as in the book. |
| `titleZh` | string | Chinese title. |
| `url` | string | Source chapter URL. |
| `summaryZh` | string | One to three sentences on what the chapter teaches. |
| `keyboardRelevance` | `core` \| `partial` \| `none` | How much of the chapter can be practiced by playing a keyboard. |
| `knowledge` | KnowledgePoint[] | What the learner should know. |
| `exercises` | Blueprint[] | Exercise types for this chapter. May be empty. |

## Knowledge point

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | `<chapter-id>.<kebab-name>`, unique in the whole dataset. |
| `title` | string | English name, using the book's terminology. |
| `titleZh` | string | Chinese name. |
| `type` | `concept` \| `rule` \| `procedure` \| `pattern` \| `term` | A definition, a constraint that can be checked, a how-to, a recurring musical pattern, or vocabulary. |
| `statementZh` | string | The fact, rule or procedure, precise enough to test. At most three sentences. |
| `terms` | string[] | Optional. English terms the book introduces here. |
| `requires` | string[] | Optional. Prerequisites: knowledge ids or chapter ids. |
| `data` | object | Optional. Machine-readable facts, using the notation below. |

## Exercise blueprint

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | `<chapter-id>.<kebab-name>`, unique in the whole dataset. |
| `titleZh` | string | Short Chinese name. |
| `knowledge` | string[] | Knowledge ids the exercise tests. |
| `task` | see below | What the learner does. |
| `stimulus` | string[] | How the question is presented: `text`, `notation`, `audio`, `keyboard`. |
| `response` | see below | How the learner answers. |
| `engine` | string \| null | Generator family that can create and grade it, or `null`. |
| `params` | object | Optional. Generation constraints in the engine's vocabulary. |
| `promptZh` | string | Prompt template; `{name}` marks a generated value. |
| `checksZh` | string[] | What the grader verifies. |
| `commonErrorsZh` | string[] | Optional. Typical mistakes to recognize in feedback. |
| `difficulty` | string[] | Factors that make an instance harder, from the engine's factor list when it has one. |
| `level` | 1–5 | Rough difficulty within the book's progression. |

`task`: `play` (realize something on the keyboard), `identify` (name what is shown or heard), `dictate` (hear it, then reproduce it), `complete` (add missing notes or chords to a given context), `analyze` (label a given passage), `tap` (reproduce a rhythm), `write` (notate on a staff).

`response`: `keyboard-note`, `keyboard-sequence` (ordered notes), `keyboard-chord` (simultaneous notes), `keyboard-progression` (a chord sequence), `keyboard-rhythm` (timed onsets; pitch ignored), `choice`, `label` (typed or picked name), `notation`. The app currently grades keyboard responses; other responses need new input UI.

## Notation in data and params

- Pitch: ASPN with ASCII accidentals, e.g. `C4`, `F#3`, `Bb2`, `Fx5` (double sharp), `Ebb4`. Middle C is `C4`.
- Pitch class: integer 0–11 with C = 0; in set names the book writes 10 and 11 as `T` and `E`.
- Scale degree: `"1"`–`"7"`, optionally prefixed `b` or `#`, e.g. `"b6"`, `"#4"`. Degrees are relative to the key's own scale (major, or natural minor in minor keys), so the minor leading tone is `"#7"`.
- Roman numeral: case shows quality (`I`, `ii`); `o` diminished, `ø` half-diminished, `+` augmented; figures appended (`V6`, `I64`, `V7`, `V65`, `V43`, `V42`, `viio7`, `viiø7`); applied chords with `/` (`V7/V`); chromatic chords `bII6` (Neapolitan), `It+6`, `Fr+6`, `Ger+6`, `CTo7`; mixture with `b` (`bVI`, `iv` in major).
- Chord quality: `major`, `minor`, `diminished`, `augmented`, `dominant-7`, `major-7`, `minor-7`, `half-diminished-7`, `diminished-7`, `minor-major-7`, `augmented-major-7`, `augmented-minor-7` (V+7).
- Duration: `w`, `h`, `q`, `8`, `16`, dotted with `.` (`q.`), triplet eighth `8t`.
- Meter: `"3/4"`, `"6/8"`.
- Interval: quality + size, e.g. `M3`, `P5`, `A4`, `d7`, `m10`. Qualities `P`, `M`, `m`, `A`, `d`.

## Engines and params

All params are optional; an omitted param uses the engine's default. Unknown params are errors.

| Engine | Generates | Params |
| --- | --- | --- |
| `note` | A single pitch | `range` [low, high]; `accidentals` (subset of `natural`, `sharp`, `flat`, `double-sharp`, `double-flat`); `clefs` (`treble`, `bass`, `alto`, `tenor`); `ledgerLines` max count; `ask` (`name` the pitch, or its integer `pc`) |
| `interval` | A given note and an interval | `qualities`; `sizes` (1–15); `direction` (`above`, `below`); `form` (`melodic`, `harmonic`); `range`; `accidentals`; `ask` (`build` the other note, `identify` the interval, `invert` it, `pitch-intervals` (ordered and unordered, in semitones), `pc-intervals` (ordered pc interval and interval class), `interval-class` (play any note at that class), `generic` (count letters only, white keys), `step` (半音 or 全音), `consonance` (完全协和/不完全协和/不协和 as in two-voice counterpoint); default by task) |
| `scale` | A scale or a scale degree in a key | `types` (`major`, `natural-minor`, `harmonic-minor`, `melodic-minor`, `ionian`, `dorian`, `phrygian`, `lydian`, `mixolydian`, `aeolian`, `locrian`, `chromatic`, `major-pentatonic`, `minor-pentatonic`, `blues`, `whole-tone`, `octatonic-hw`, `octatonic-wh`, `hexatonic`, `acoustic`); `maxAccidentals` (0–7); `direction` (`ascending`, `descending`); `ask` (`scale`, `degree`, `color` (a mode's color note), `collection-name` (WT0/WT1, OCT0,1–OCT2,3, HEX0,1–HEX3,4)) |
| `key` | A key or key signature | `modes` (`major`, `minor`); `maxAccidentals`; `ask` (`tonic`, `signature`, `relative`, `parallel`, `tonic-triad`) |
| `chord` | A chord by root, quality and inversion | `qualities`; `inversions` (0–3); `range`; `accidentals`; `voicing` (`close`, `any`); `ask` (`build` the chord, name its `quality` (and position), its chord `symbol`, or its `figures`; default by response) |
| `roman` | A Roman numeral in a key | `modes`; `maxAccidentals`; `numerals` (Roman numeral strings) |
| `progression` | A chord progression or schema in a key | `modes`; `maxAccidentals`; `progressions` (arrays of Roman numerals); `voicing` (`any`, `keyboard`, `satb`); `checkVoiceLeading` (boolean); `style` (`classical`, or `blues` where every uppercase seventh is a dominant seventh); `labels` (a name per progression, such as `PAC` or `HC`, used as the answer of identify tasks); `sopranos` (a scale degree per chord for the top voice; it decides PAC vs IAC and is checked on the keyboard) |
| `degrees` | A line of scale degrees in a key (bass line, schema voice, sight-singing pattern) | `modes`; `maxAccidentals`; `patterns` (arrays of scale degrees); `register` (`bass`, `melody`) |
| `melody` | A short melody | `rhythm` (`whole`, `quarter`, `eighth`, `mixed`); `range` (`five`, `octave`); `interval` (`step`, `third`, `fifth`) |
| `rhythm` | A rhythm in a meter | `meters`; `values` (durations); `features` (`rests`, `ties`, `dots`, `syncopation`, `triplets`, `swing`; each listed feature appears at least once); `bars`; `patterns` (fixed rhythms as duration lists filling whole bars, `r` prefix for rests, e.g. `["h","h","h"]` for a 3/4 hemiola); `ask` (`tap` the rhythm, or identify its `meter`) |
| `pc-set` | A pitch-class set | `cardinalities` (2–9); `ask` (`normal-order`, `prime-form`, `interval-class-vector`, `transpose`, `invert`, `same-class` (pick a member of the same class), `set-class-member` (play any member over a given bass), `from-icv` (play any set with a given vector), `complement` (the pcs a set lacks), `relation` (Tn or In between two sets)) |
| `twelve-tone` | A twelve-tone row form | `forms` (`P`, `I`, `R`, `RI`); `ask` (`play-form`, `identify-form`); `labeling` (`fixed`, `first-pc`); `ask` also `convert-label` (moveable to fixed zero); `rows` (`"random"` or rows as arrays of the 12 pitch classes) |
| `counterpoint` | A cantus firmus to set | `species` (1–5); `voice` (`above`, `below`); `modes` (`major`, `minor`, `dorian`, `phrygian`, `mixolydian`, `aeolian`) |

Prompt placeholders per engine (`promptZh` may use only these; `{key}` is a full key name such as 降B大调, so do not append 大调/小调):

- `note`: `note`, `letter`, `pc`, `clef`
- `interval`: `given`, `interval`, `quality`, `size`, `direction`, `form`, `step` (半音/全音), `note1`, `note2`, `signedSemitones`, `semitones`, `ic`
- `scale`: `tonic`, `key`, `scale`, `type`, `mode`, `collection`, `whiteKeyFinal`, `direction`, `degree`
- `key`: `key`, `tonic`, `mode`, `signature`, `relative`
- `chord`: `root`, `chord`, `quality`, `inversion`, `figures`, `bass`, `symbol`
- `roman`: `key`, `tonic`, `mode`, `signature`, `numeral`, `chord`, `symbol`, `bass`, `degree`, `degreeName`, `figures`
- `progression`: `key`, `tonic`, `mode`, `signature`, `progression`, `numeral`, `bass` and `soprano` (the outer-voice lines, one note per chord)
- `degrees`: `key`, `tonic`, `mode`, `signature`, `pattern`, `solfege`
- `melody`: `key`, `notes`
- `rhythm`: `meter`, `grouping`, `bars`, `tempo`
- `pc-set`: `set`, `pitches`, `notes`, `n`, `operation`, `primeForm`, `icv`, `note`, `size`, `hexachord`, `setA`, `setB`
- `twelve-tone`: `row`, `form`, `n`, `candidate`, `z`, `label`
- `counterpoint`: `cantus`, `key`, `mode`, `voice`, `species`, `length`

Difficulty factors per engine (use these names in `difficulty` when the exercise has an engine):

- `note`: `ledger-lines`, `accidentals`, `clef`
- `interval`: `size`, `compound`, `quality-rarity`, `accidentals`, `direction`
- `scale`: `key-accidentals`, `scale-type`, `direction`
- `key`: `key-accidentals`, `minor`
- `chord`: `quality-rarity`, `inversion`, `accidentals`, `seventh`
- `roman`: `key-accidentals`, `minor`, `inversion`, `chromatic`, `seventh`
- `progression`: `length`, `key-accidentals`, `chromatic`, `inversion`, `voice-leading`
- `degrees`: `length`, `key-accidentals`, `chromatic`, `leaps`
- `melody`: `range`, `leaps`, `rhythm`
- `rhythm`: `subdivision`, `syncopation`, `compound-meter`, `ties`, `tuplets`
- `pc-set`: `cardinality`, `symmetry`
- `twelve-tone`: `row-form`, `transposition`
- `counterpoint`: `species`, `length`
