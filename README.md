# Piano Practice

A small, offline piano practice tool for Web and desktop. Read a short bar and play it, or hear it and play it back. Wrong notes can be corrected in place, and the next question starts automatically once you release the keys, so your hands can stay on the keyboard.

Input: a MIDI keyboard, the on-screen piano, or computer keys A–K.

## Run

Use Node.js 26 and npm. The desktop app also needs the Rust toolchain in `rust-toolchain.toml` and the platform's [Tauri prerequisites](https://tauri.app/start/prerequisites/) (Linux also needs `libasound2-dev`).

```sh
npm ci
npm run dev            # Web, http://127.0.0.1:1420
npm run tauri -- dev   # Desktop window
```

Web MIDI needs Chrome or Edge on localhost or HTTPS.

## Build and test

```sh
npm run build          # Static frontend in dist/ (debug; add -- --release)
npm run package        # Desktop bundles (debug; add -- --release)
npm test               # Practice logic, music theory, exercise engines, curriculum data
npm run test:ui        # Browser flows against the last build
```

## Documents

- [Design](docs/DESIGN.md): requirements, practice rules, input, offline behavior and code map.
- [Curriculum](curriculum/README.md): knowledge points and exercise blueprints from Open Music Theory.
- [Exercises](docs/EXERCISES.md): exercise generation, grading and difficulty algorithms.
- [CI](docs/CI.md): checks, build profiles and caches.
- [Releasing](docs/RELEASING.md): Web and desktop releases.
- [AGENTS.md](AGENTS.md): instructions for coding agents.

## License

- Code: [GPL-3.0-only](LICENSE). GPLv3 is the software license Creative Commons lists as compatible with CC BY-SA 4.0, so material adapted from the book stays compatible wherever it ends up in the project.
- Curriculum data in `curriculum/`: [CC BY-SA 4.0](curriculum/LICENSE), adapted from [Open Music Theory, Version 2](https://viva.pressbooks.pub/openmusictheory/).
