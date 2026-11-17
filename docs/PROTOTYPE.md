# Initial prototype

## Implemented scope

The first prototype implements two continuous practice flows:

- **Read and play:** read the score and play each note in order.
- **Listen and repeat:** hear a demonstration, then reproduce it with the score hidden. An optional C4 reference tone precedes the melody. Replaying, retrying or revealing the answer marks the question as assisted.

Questions contain one 4/4 bar: one whole note, four quarter notes, eight eighth notes, or a mixed pattern of three to six notes. Mixed patterns combine half, quarter and eighth notes in five complete-bar templates. Pitch choices are C-major white keys within C4–G4 or C4–C5. The adjacent-note limit can be a step, third or fifth, measured in C-major scale degrees. All choices allow repeated notes and keep every note inside the selected range. The default is a third.

Generation is deterministic for a seed, configuration and generator version. With the default interval limit, uniform patterns retain generator version 1 and their original seed output; mixed patterns use version 2. Non-default interval limits use version 3 and distinct question IDs. Records include the actual question snapshot. Older settings migrate with the original third limit. The prototype evaluates exact pitch, octave and order. Optional timing analysis reports onset and key-duration deviations after playing. Completion and first-try counts still use pitch and order. Polyphony, hand attribution, rhythm scoring and adaptive difficulty remain future work.

The app schedules a synthesized demonstration through Web Audio. It does not use piano samples or send MIDI output. Score fonts are bundled with VexFlow, so the loaded app does not fetch fonts or sound assets from a third-party service. The desktop package embeds its assets; the Web app needs its host to load or reload and has no service worker. Web hosting still follows the release configuration; Cloudflare Pages is disabled.

## Run locally

Use Node 26.x and the pinned Rust toolchain. Desktop development requires the platform's Tauri prerequisites; Linux also requires `libasound2-dev`.

```sh
npm ci
npm run dev
# Or, for the desktop window:
npm run tauri -- dev
```

`npm run build` generates static Web assets and `npm run package` builds desktop bundles. Both default to debug; append `-- --release` for release. See [CI](CI.md) for validation and caching.

## Controls and behavior

Choose a mode, question pattern, pitch range and adjacent-note limit before starting. Tempo controls demonstration playback, not a response deadline. Settings stay fixed during a session; end it before changing them.

The screen piano supports mouse and touch. Computer keys `A W S E D F T G Y H U J K` cover C4 through C5. They are inactive while typing in an input or select. Focused piano buttons also respond to Space and Enter. MIDI input is optional and uses one selected port at a time.

Wrong notes leave the current target in place. A repeated target note requires a new press. The last note must be released before the question completes; extra simultaneous notes are recorded as errors. Automatic continuation also waits for feedback time to elapse and every held key to be released. Notes played during the demonstration do not answer the question. Input during feedback cannot answer the next question.

Pause, focus loss, backgrounding and device disconnection stop scheduled audio and scoring. Resume explicitly confirms that physical keys have been released and starts a new attempt at the same question. If a note-off message is lost, pause and use this confirmation to recover. Switching to practice history or About pauses an active session.

Replays, retries, answer reveals and visible note-name hints exclude that question from the first-independent-completion count. Revealing an answer holds the next question until the user continues manually. Wrong notes also exclude it. Skipped questions are counted separately. The first-completion percentage is the independent first completions divided by completed questions; it is not a rhythm score or a calibrated ability grade.

After completion, the timeline aligns the first correctly matched note with the target start and shows key-down durations. Green check marks mean correct pitch; orange crosses mean wrong pitch. Horizontal differences are descriptive only. Interrupted notes with no release retain an unknown end time.

Device adapters, command routing, CSP policies and About links are described in [Input and offline boundaries](INPUT_AND_OFFLINE.md). The application is offline; explicit About links open outside it. Framework and build/release networking retain their existing behavior.

## Optional timing analysis

Enable **Analyze onset** and/or **Analyze key duration** before starting. Both switches default to off. Choose an inclusive tolerance of ±100, ±200 or ±300 ms. The selected tempo defines the target timing. These are configurable analysis thresholds, not calibrated device-latency or teaching standards.

The first correctly matched note anchors the timeline. Its onset is not assessed. Later matched notes report early/late deviation. Duration compares note-off minus note-on against the full notated duration. Synthesized articulation and pedal sustain are separate from physical key duration. Wrong and ignored notes do not supply the anchor or timing matches. Missing targets and missing releases remain unassessed.

The feedback panel shows separate within-tolerance counts and expandable per-note differences. Disabled dimensions say **Not checked**. Turning on analysis does not freeze pitch matching, change completion counts, or require a rhythm retry. Disable automatic continuation to inspect the result at your own pace. Fixed-window rhythm grading remains future work.

Each session owns a snapshot of its settings. Changing settings after finishing affects the next session, not the previous review. Export contains that snapshot and the original note timestamps, so the analysis can be reproduced. Earlier saved settings migrate with timing analysis disabled.

## MIDI and device validation

The first physical validation target is **Chrome with Roland GO-88PX**, on the current Windows environment. This is the user's target setup, not a hardware certification.

In Chrome, open the app on localhost or HTTPS, choose **Find MIDI keyboard**, allow device access, then select the input. Web MIDI availability and device permissions depend on the browser. Desktop uses `midir` through three native commands: enumerate inputs, connect to one validated port ID, and disconnect. Only three-byte MIDI Note On/Off messages cross the native event boundary. Zero-velocity Note On becomes Note Off. Sustain and other controllers are not scored or recorded in this prototype. Native event times use frontend receipt time, so this implementation does not claim calibrated timing accuracy.

MIDI input monitoring is off by default to avoid duplicating an electronic piano's own sound. Enable it if you want the app's synthesized input sound. Demonstrations always use the app audio output.

The user confirmed normal physical-device operation on 2026-11-17 for the previously selected Chrome / Roland GO-88PX setup. This is user-reported acceptance; OS/browser/driver versions were not recorded. Future automated work may mock the device boundary.

For later device or adapter changes, the manual acceptance checklist is:

1. Connect the GO-88PX and confirm it appears in Chrome and the desktop device selector.
2. Play C4 and adjacent notes; confirm displayed input names and octaves. Check repeated notes and zero-velocity releases where the device emits them.
3. Complete both modes, including repeated notes, wrong octaves and a final key held across feedback.
4. Disconnect the device while answering and while holding a key. Confirm pause and sound cleanup; reconnect, release all keys and resume explicitly.
5. Verify the selected OS audio output and demonstration audibility. Check input-monitoring behavior with the piano's own speakers.

Record OS, browser, device/driver versions and connection type with results. Automated input simulation, a successful native build or a working virtual keyboard do not establish physical-device support. macOS/Linux hardware behavior must be validated separately.

## Local records

Settings and the latest 20 session summaries are stored in localStorage. The most recent session also stores its configuration, generated questions and up to 100 recent attempts with note events. The app saves at completion, interruption, progression and finish. Raw input before a checkpoint can be lost in an abrupt process termination. Browsers and the desktop WebView use separate storage.

Storage failure leaves the current session running and displays an unsaved warning. Export the in-memory session as JSON from the practice screen. Export includes a version and the same question/input snapshots. Record import and cross-device synchronization are not implemented. Clearing browser/WebView data removes local records. Only one active app window/tab should own a practice session; simultaneous tabs do not coordinate storage.

## Maintenance entry points

| Change | Entry point and state owner |
| --- | --- |
| Practice actions, assistance and first-completion counting | `src/App.vue` dispatches typed `PracticeCommand` values to `src/composables/usePractice.ts`. `Attempt.assisted` owns assistance for the current attempt; creating a retry/resume marks it assisted, while a new question derives assistance from visible hints. |
| Question rhythms and pitch constraints | `src/practice/music.ts` owns deterministic generation, versioned question IDs and migration of saved settings. `PracticeSettings.vue` exposes the supported choices. |
| Post-attempt timing analysis | `src/practice/timing.ts` computes per-note measurements. `PerformanceTimeline.vue` uses its anchor and `TimingReview.vue` displays the result. The session settings snapshot owns the original criteria. |
| Feedback timing | `src/practice/attempt.ts` evaluates elapsed time from the completed attempt. `usePractice.ts` coordinates this with the current phase, held keys and answer visibility. |
| Practice settings or history layout | `PracticeSettings.vue` and `PracticeHistory.vue` contain their own scoped styles, including history's narrow-screen layout. Shared tokens, controls and app layout remain in `src/style.css`. |
| Retention and saved record format | `src/practice/storage.ts` owns record types, storage validation and named retention limits. `usePractice.ts` bounds in-memory attempts with the same limit before saving or exporting. |
| Audio or MIDI lifecycle | `useSound.ts` owns Web Audio playback and cancellation. `src/platform/input/useMidi.ts` owns device selection and listeners; native input stays behind `src-tauri/src/midi.rs`. |

The timing scenarios in `tests/browser/practice.spec.mjs` use Playwright's clock to advance the app's real timers. They retain the actual session, score and storage implementation. Other browser and native smoke tests still run against the normal clock.

## Verification

- `npm test`: deterministic generation, pitch/octave/order matching, repeated and extra notes, hold/release boundaries, MIDI parsing and persistence validation.
- `npm run test:ui`: real Chromium sessions covering the two modes, pause/resume, storage failure, export, simulated MIDI disconnect and responsive score rendering. Both browser and native adapter tests consume the shared device source in `tests/fixtures/midi-source.mjs`. Only Web MIDI or Tauri IPC delivery is simulated.
- `npm run test:desktop`: Windows-local WebView2 smoke test for a built executable, exercise completion, local persistence, native input enumeration and rejection of an invalid device ID. Uses temporary WebView data and terminates its own process tree.
- Rust tests validate MIDI packets and connection IDs, local navigation/resource policies and fixed About link IDs. Formatting, strict TypeScript, ESLint and Clippy remain required.

Physical-keyboard testing and other desktop platforms require separate evidence. See [initial design](INITIAL_DESIGN.md) for the broader proposal and [CI](CI.md) for the build commands.
