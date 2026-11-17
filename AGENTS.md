# Repository instructions

## Project scope

- This repository is `piano-practice`, a Tauri 2 piano training prototype with Vue 3, TypeScript and Rust.
- Put UI code in `src/`, static assets in `public/`, native commands in `src-tauri/src/`, and Tauri configuration and capabilities in `src-tauri/`.
- Validate data at IPC and file boundaries. Grant only the Tauri capabilities required by a feature. Do not add broad shell, filesystem or remote access as a shortcut.
- Keep device APIs and DOM input events in `src/platform/input/`. Convert browser/native MIDI, keyboard, pointer and window events into `PracticeCommand`; practice logic must not inspect device IDs or key prefixes.
- Keep application processing offline. Bundle runtime assets and prohibit external requests from application content and native business code. About may expose fixed project links that open externally only after a user action. Do not change networking owned by the OS, browser, Tauri framework, dependency installation or release tools. See [Input and offline boundaries](docs/INPUT_AND_OFFLINE.md).

## Implementation and validation

- Keep changes focused and preserve unrelated work. Follow existing module boundaries; add abstractions only when they simplify a concrete responsibility.
- Keep logic in one function unless extraction enables reuse, hides a complex boundary, or gives an independent responsibility a useful name. Do not extract single-use helpers preemptively.
- Validate unknown values once at the owning boundary and pass typed values inward. Do not repeat shape checks for data already guaranteed by a schema, constructor or internal type.
- Catch errors where the caller can recover or report them; otherwise let errors propagate.
- Before adding complexity for a speculative or very unlikely race or security case, explain its concrete failure mode, likelihood and maintenance cost, and obtain user agreement. Do not expand scope for theoretical robustness.
- Use Vue Composition API with `<script setup lang="ts">`. Keep state ownership explicit and clean up event listeners and timers with their owning component or composable.
- Keep TypeScript strict checks enabled. Avoid `any`, unchecked assertions and compiler suppressions. Use Rust `Result` for recoverable errors.
- Use Node.js 26.x and npm. Run `npm ci` for clean installs. Commit `package-lock.json` and `src-tauri/Cargo.lock` when dependencies change.
- Use the Rust version and components in `rust-toolchain.toml`. Local frontend and native builds default to debug; select `--release` explicitly when needed. Use `npm run tauri -- build` or `npm run package` to keep the frontend hook and native profile aligned. Cargo tests and Clippy default to debug.
- For frontend changes, run `npm run check:quality` and `npm run build`. For native changes, run `npm run build:native` first, then run Cargo format checks, tests and Clippy as described in [CI](docs/CI.md).
- Use `npm run fmt` and `npm run lint:fix` explicitly when needed. The pre-commit hook only checks staged files; it does not fix or stage changes. Tool configuration changes trigger the full quality check.
- Test observable behavior when adding features or fixing bugs. Run `npm test` for the training core and `npm run test:ui` against a fresh frontend build for browser flows. Report typechecking, compilation, simulated MIDI and physical-device validation separately.
- Physical-device operation was confirmed by the user on 2026-11-17. Device boundaries may be mocked for further work. Keep one shared MIDI mock source in `tests/fixtures/midi-source.mjs`; browser and native bridges must replay the same scenarios through production adapters. Do not mock practice state, grading, audio scheduling or persistence to make a device test pass.
- Report the checks actually run, their platform, failures and skipped coverage. A browser build does not validate Tauri IPC or a native window.

## CI and artifacts

- CI runs on pushes to `main` and `dev`, on pull requests and on manual dispatch.
- Preserve the check names `Web (required)`, `Windows x64 (required)` and `Required release checks`.
- Build production frontend assets on every branch. Use debug native builds outside `main`. Main builds release packages for all configured desktop targets and also warms the Windows x64 debug cache.
- Keep external Actions pinned to full commit hashes. Use read-only workflow permissions and disable persisted checkout credentials.
- Run `npm run test:tooling` when changing build or release scripts. See [CI](docs/CI.md) for build profiles and checks and [Releasing](docs/RELEASING.md) for publication.
- Tags publish the verified Web and desktop release artifacts from a successful main build at the exact tag commit. Do not rebuild packages during publication. Cloudflare Pages deployment is disabled.

## Branch strategy

- Never push directly to, force-push or delete `main` or `dev`. Update them through pull requests, including repository maintenance changes.
- Create feature branches from `dev` and target `dev` with their PRs. Merge `dev` into `main` through a release PR.
- Create urgent fixes from `main`; merge them into `main` through a PR, then synchronize `main` into `dev` through another PR.
- Use `codex/<topic>` for agent branches unless the user specifies a name. Branch routes do not grant permission to merge, tag or publish.
- Do not weaken branch protection or add bypass actors to get a change merged.

## Commits and documentation

- Use one concise Conventional Commit line: `type(scope): imperative description`. Include a scope; omit bodies and footers unless requested.
- Keep documentation accurate for the current project. Use English for repository instructions and technical documents by default. Do not create translations or changelogs until the project needs them.
- Keep the application version consistent in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and `src-tauri/tauri.conf.json` when preparing a version change. There is no automatic version synchronization yet.
- Load relevant available skills for the task. Reference only skills that are available in the environment or repository.

## Project skills

- Use relevant entry points in [`.agents/skills/`](.agents/skills/README.md), loading only the skills needed for the task. See [setup](docs/SKILLS.md).
- Explicit user instructions and repository constraints take precedence over generic skill advice. Prioritize human maintenance when choosing between valid implementations.
- Keep the shared skill package and its upstream submodules at their recorded commits. Keep project-specific rules in this file; do not edit upstream skills.
