# Piano Practice

An offline piano practice prototype for Web and desktop, built with Vue 3, TypeScript and Tauri 2. Read a short score or repeat a melody by ear, using MIDI, a computer keyboard or the on-screen piano.

## Start practicing

Run `npm ci`, then `npm run dev` for Web or `npm run tauri -- dev` for desktop. Choose a mode, select a MIDI device if available, and start a session. The on-screen keyboard works without a device. See [Prototype](docs/PROTOTYPE.md) for controls, scope, storage and device validation.

## Development and CI

Use Node.js 26.x, npm, and the Rust toolchain pinned in `rust-toolchain.toml`.
Run `npm ci`, then `npm run tauri -- dev` for the desktop application.
`npm run build` builds the Web frontend; `npm run package` creates desktop bundles.
Both default to debug. Append `-- --release` for a release build.
See [CI](docs/CI.md) for build profiles, checks, artifacts and branch protection.
Repository contribution instructions are in [AGENTS.md](AGENTS.md).
See [Releasing](docs/RELEASING.md) for Web and desktop releases.

## Design

The [initial design draft](docs/INITIAL_DESIGN.md) records proposed training flows,
scope, architecture and open questions. The [prototype guide](docs/PROTOTYPE.md)
records the implemented subset and current validation limits.

See [Input and offline boundaries](docs/INPUT_AND_OFFLINE.md) for device adapters, application commands, offline policies and the explicit About-link exception. The Web app requires its host for initial load or reload; the desktop package embeds its assets.
