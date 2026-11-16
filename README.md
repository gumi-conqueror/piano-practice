# Tauri + Vue + TypeScript

This template should help get you started developing with Vue 3 and TypeScript in Vite. The template uses Vue 3 `<script setup>` SFCs, check out the [script setup docs](https://v3.vuejs.org/api/sfc-script-setup.html#sfc-script-setup) to learn more.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Vue - Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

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
scope, architecture and open questions. It is pending review; application features
are not implemented yet.
