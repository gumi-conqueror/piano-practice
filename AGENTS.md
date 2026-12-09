# Repository instructions

## Project

- `piano-practice` is an offline piano practice tool for Web and desktop: Vue 3 + TypeScript frontend, Tauri 2 + Rust shell for native MIDI. See [Design](docs/DESIGN.md) for requirements, practice rules and the code map.
- Keep it small. Build what the current practice loop needs; leave speculative features, configurability and defensive machinery out unless the user asks for them.
- Pure practice logic lives in `src/practice/`, music theory in `src/theory/`, and curriculum exercise engines in `src/exercises/` (no Vue, DOM or Tauri; ESLint enforces this). Device adapters live in `src/input/` and turn every device into the same `NoteEvent`.
- `curriculum/omt/` is the exercise blueprint derived from Open Music Theory (CC BY-SA 4.0). Keep statements as short Chinese paraphrases with source links, follow `curriculum/README.md`, and run `npm test` after editing it; `npm run curriculum:sample -- <id>` prints generated examples.
- Code is GPL-3.0-only (`LICENSE`), the software license Creative Commons lists as compatible with CC BY-SA 4.0; `curriculum/` is CC BY-SA 4.0 (`curriculum/LICENSE`). Keep material derived from the book in `curriculum/`, leave out chapters published under other terms (NC, All Rights Reserved), and when the app ships curriculum data, show the book's attribution and license as text.
- The app makes no network requests. Keep runtime assets bundled. The footer's project link is the only external destination.
- Keep the visual design plain: neutral surfaces, one accent color, semantic green/amber/red for results. Colors live as CSS variables in `src/style.css`.

## Code

- Use Vue Composition API with `<script setup lang="ts">`. Keep TypeScript strict; avoid `any` and unchecked assertions. Use Rust `Result` for recoverable errors.
- Validate untrusted data (saved settings, MIDI bytes) once where it enters, then pass typed values inward.
- Prefer one clear function over layers of single-use helpers. Remove code that no longer has a caller.
- Use Node.js 26.x and npm (`npm ci` for clean installs). Commit `package-lock.json` and `src-tauri/Cargo.lock` with dependency changes.

## Checks

- Frontend: `npm run check:quality`, `npm test`, `npm run build`, then `npm run test:ui`.
- Native: `npm run build` first, then `cargo fmt --check`, `cargo test` and `cargo clippy -- -D warnings` in `src-tauri/` (see [CI](docs/CI.md)). On Windows, `npm run tauri -- build --no-bundle` then `npm run test:desktop` checks the real WebView2 window.
- Build and release scripts: `npm run test:tooling`.
- Test observable behavior. The MIDI device is simulated by `tests/fixtures/midi-source.mjs` through the real adapters; report physical-device checks separately.

## Git and CI

- Never push directly to, force-push or delete `main` or `dev`; use pull requests. Feature branches start from `dev` and target `dev`; `dev` reaches `main` through a release PR.
- Commit messages: one Conventional Commit line, `type(scope): description`.
- Keep the CI check names `Web (required)`, `Windows x64 (required)` and `Required release checks`. Keep external Actions pinned to commit hashes.
- Keep the version consistent in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and `src-tauri/tauri.conf.json`.
- Shared agent skills are in the `.agents` submodule ([setup](docs/SKILLS.md)); do not edit it locally.
