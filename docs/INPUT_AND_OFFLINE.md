# Input and offline boundaries

## Application commands

`src/practice/commands.ts` defines the input contract. `usePractice().dispatch(command)` is the only entry point for practice actions. It consumes application intent, not browser events, MIDI packets or Tauri messages. Settings remain an explicit Vue model; device discovery and connection settings belong to the device adapter.

| Owner | Responsibility | Output |
| --- | --- | --- |
| `src/platform/input/usePianoInput.ts` | Keyboard mapping, pointer capture, focused piano buttons, repeat suppression and listener cleanup | Note commands with `audition` playback |
| `src/platform/input/useMidi.ts` | Web MIDI or native IPC, device selection, polling, connection lifetime and stale-event rejection | Note commands with `monitor` playback; typed interruptions |
| `src/platform/input/midi.ts` | Validate external payloads and normalize MIDI channel messages | Typed note input |
| `src/platform/input/useWindowInput.ts` | Visibility, focus and page lifecycle | Interrupt or finish commands |
| `src/App.vue` and UI components | Convert control activation into explicit start, pause, retry, replay, reveal, skip, next, finish and export intent | Practice commands |
| `src/composables/usePractice.ts` | Own session state, grading coordination, assistance, persistence and audio scheduling | Readable application state |
| `src/practice/attempt.ts` | Match pitches/order and track holds without platform dependencies | Attempt state |

Note input contains an opaque key identity, pitch, velocity, monotonic timestamp and on/off action. `audition` requests the app's synthesized sound; `monitor` follows the user's monitoring setting. The session never derives behavior from a device ID or key prefix. Equal pitches from different held inputs have independent releases.

Browser and native MIDI use the same decoder. Only three-byte Note On/Off messages with valid channel and seven-bit data are accepted. Zero-velocity Note On is normalized to Note Off. Native commands validate the port ID and an opaque connection token; native events echo that token. Connection generations and tokens reject callbacks or queued packets from a closed connection, including a reconnect to the same port. Native timestamps are measured on receipt by the frontend, not calibrated against the device clock.

Focus loss, backgrounding, input switching and disconnection pause an active session, cancel pending audio and clear live input. The pointer/keyboard adapter releases its own holds on blur, backgrounding and disposal. Space and Enter on a focused piano key have separate identities. Resume still requires the user to release physical keys explicitly. Device enumeration and connection remain platform operations and do not enter the grading core.

## Offline application content

Practice generation, scoring, notation, synthesized audio, history and JSON export run locally. Fonts and all runtime modules are bundled and loaded with the initial application. There are no remote fonts, samples, telemetry, update clients, server APIs or synchronization in application code.

The Web build needs its hosting server for initial load or reload. After it loads, both practice modes and export work with the browser offline. No service worker or offline reload cache is provided. The desktop build embeds its assets and does not need a hosting server.

| Build | Output and permitted connections |
| --- | --- |
| `npm run build` | `dist/`; CSP `connect-src 'none'` |
| `npm run build:native` | `dist-desktop/`; only Tauri IPC via `ipc:` and `http://ipc.localhost` |
| `npm run dev` / `npm run dev:native` | Local development server and HMR at `127.0.0.1:1420`; native development also permits IPC |

Both static build profiles use the same offline policy; debug does not enable development networking. CI builds release frontend assets for each delivery target and reuses the native assets for packaging. Keep the outputs separate: a Web policy would block native IPC. Hosting headers may further restrict the policy but cannot relax the embedded CSP.

The policy blocks external scripts, images, fonts, media, frames, workers, forms and network APIs. Inline styles are allowed for Vue and score layout; inline script execution and evaluation are not. Native windows accept only the local application entry page and deny new WebView windows. On Windows, a window-specific WebView2 request filter permits only bundled asset and IPC origins (plus the exact local development origin in development). This is necessary because navigation cancellation alone can occur after a network request starts. Filter installation failure terminates the app.

These restrictions apply to this application's content and native application commands. They do not change OS networking, browser services, WebView2/Tauri runtime maintenance, developer tools, dependency downloads or CI/release publication. Future native application features must retain this boundary; CSP does not constrain arbitrary Rust networking code. The Web app also does not control unrelated browser tabs or extensions.

## About links

`src/platform/about-links.json` contains the fixed project and component links. About displays these bundled strings without fetching previews or metadata. A Web click opens a new tab with `noopener noreferrer`; a desktop click invokes `open_about_link` with a typed link ID and asks the OS browser to open the bundled URL. Arbitrary URLs, files and programs are not accepted. No general opener plugin, shell capability or remote IPC origin is exposed.

## Verification

- Core tests cover matching, held-note identity and native/browser MIDI normalization.
- Browser tests exercise actual adapters with simulated MIDI hardware, disconnection/reconnection, stale callbacks, pointer cancellation, independent keyboard releases and focus loss.
- Browser tests confirm CSP violations for fetch, XHR, WebSocket, Beacon and external content, and complete both modes and export after network access is disabled. About destinations are intercepted locally in tests.
- Build tests compile both delivery variants and check their embedded policies and absence of deferred runtime chunks.
- Rust tests cover native input, connection IDs, navigation/resource allowlists and About IDs.
- The Windows desktop smoke test uses a real WebView2 window and native IPC. A local HTTP receiver confirms that denied navigation sends no request. It does not open an external project website.

Physical MIDI and audible audio output require separate device acceptance. The user confirmed normal operation with the selected Chrome / Roland GO-88PX setup on 2026-11-17; detailed driver/version measurements were not supplied. Other desktop platforms need their own runtime validation; Windows evidence does not establish WebKit behavior on macOS or Linux.

## Shared device simulation

`tests/fixtures/midi-source.mjs` is the single simulated MIDI source. Its port, raw packets, connection state and disconnect/reconnect controls feed either the Web MIDI bridge or the Tauri IPC bridge. The same parameterized browser tests exercise both production adapters and the actual session. The native bridge also replays an old connection token to the current listener. No mock command dispatcher or second grading implementation exists. Keyboard and pointer tests use browser input events. Pure core tests use explicit domain fixtures rather than another device simulator. The real native smoke test remains available for IPC and window checks.
