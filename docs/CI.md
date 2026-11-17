# Continuous integration

The build workflow checks the frontend and Rust code and packages the Tauri application for desktop platforms.

## Triggers and checks

`.github/workflows/build.yml` runs on pushes to `main` and `dev`, all pull requests, and manual dispatch. There are no path filters. New runs cancel obsolete runs for the same event and ref.

| Check | Pull requests and dev | Main |
| --- | --- | --- |
| Web (required) | Tooling/core tests, lint, format check, typecheck, production build, browser tests, verified ZIP | Same |
| Windows x64 (required) | Rust checks and debug executable ZIP | Rust checks and release executable ZIP |
| Windows x64 (debug cache) | Not run | Rust checks and debug executable ZIP |
| Additional desktop targets | Manual `all_platforms` only, debug | Release builds |
| Required release checks | Require every selected job to succeed | Same |

The additional targets are Windows ARM64, Linux x64/ARM64, and macOS x64/ARM64. Linux produces DEB and AppImage packages; macOS produces and validates the app bundle and uploads a DMG. Windows ZIPs contain the executable and require WebView2 on the destination machine. Each artifact includes a manifest with source identity and package checksums. Artifacts are unsigned. The [release workflow](RELEASING.md) publishes verified release artifacts when a version tag is pushed.

The aggregate check fails if Web or Windows fails or is cancelled. Additional targets may be skipped only when they were not selected. Core tests verify generation, input matching, persistence boundaries and MIDI normalization. Playwright tests exercise the production frontend in Chromium, including a simulated MIDI device; they do not verify physical hardware. Rust tests cover native MIDI messages, connection identifiers, navigation/resource policy and fixed About links. The optional Windows-local `npm run test:desktop` checks a built WebView2 window and native IPC using an isolated data directory.

## Dependencies and caches

Node is selected by `.node-version`; Rust and its formatter/Clippy components are pinned by `rust-toolchain.toml`. `npm ci` and Cargo `--locked` use committed lockfiles. The composite action installs Linux build and packaging dependencies, including `libasound2-dev` for MIDI. The Web job installs Playwright Chromium and its system dependencies.

Web jobs run `npm run build -- --release`; native jobs run `npm run build:native -- --release` on every branch. Native jobs build the frontend before Cargo checks, then reuse those assets when packaging by disabling the second frontend build hook. The desktop action sets `PIANO_BUILD_PROFILE` before restoring Cargo caches. Cargo tests, Clippy and the Tauri wrapper use that native profile; the wrapper translates debug into the Tauri CLI's `--debug` flag.

Rust caches are separated by profile, OS and target. Only main writes Rust caches, allowing dev and PRs to reuse the default branch's caches. Main warms release caches for all desktop targets and a separate Windows x64 debug cache. Other manually selected debug targets can start with cold caches. Compiler, manifest, lockfile and relevant environment changes invalidate compatible cache keys; caches do not replace validation. Artifacts are retained for 14 days.

The pinned [rust-cache action](https://github.com/Swatinem/rust-cache/blob/d1527c8f67ef9af357290475d4af4b0fab8f12e0/src/restore.ts) sets `CARGO_INCREMENTAL=0` in CI. Local builds retain incremental compilation; CI reuses compiled dependencies without retaining incremental state.

## Build profiles

Use the npm entry points from the repository root. `build`, `package`, and `tauri -- build` default to debug locally. `tauri -- bundle` uses the same selection when packaging an existing executable. Explicit `--debug` (or `-d`) and `--release` flags override `PIANO_BUILD_PROFILE=debug|release`; conflicting flags and unknown environment values fail. The wrapper consumes these profile flags before forwarding the remaining options to Tauri. Options after `--` belong to Cargo. Raw Cargo commands use Cargo's own profile flags and do not read `PIANO_BUILD_PROFILE`.

| Command | Result |
| --- | --- |
| `npm run dev` | Web development server |
| `npm run tauri -- dev` | Desktop development window with hot reload |
| `npm run build` | Debug static frontend in `dist/` |
| `npm run build -- --release` | Release static Web frontend in `dist/` |
| `npm run build:native` | Debug desktop frontend in `dist-desktop/` with IPC policy |
| `npm run build:native -- --release` | Release desktop frontend in `dist-desktop/` with IPC policy |
| `npm run package` | Debug desktop bundles with embedded static frontend |
| `npm run package -- --release` | Release desktop bundles with embedded static frontend |
| `npm run tauri -- build --no-bundle -- --locked` | Debug desktop executable without installers |
| `npm run tauri -- build --release --no-bundle -- --locked` | Release desktop executable without installers |

Both frontend profiles run typechecking and Vite's static production build. Debug skips JS/CSS minification and compressed-size reporting. Release enables them. Both omit source maps; use the development server for source debugging. Within each delivery target, debug and release replace the preceding output. Web uses `dist/`; desktop uses `dist-desktop/` so their different CSP policies cannot overwrite each other. See [Input and offline boundaries](INPUT_AND_OFFLINE.md). Normal local Tauri builds pass the selected native profile to the frontend hook.

Local Rust dev/test builds use `opt-level = 0`, `debug = 0`, incremental compilation, 256 codegen units and no LTO at this optimization level. Debug assertions and overflow checks remain enabled. These settings favor compile/link speed; they omit native source debugging information. Set `CARGO_PROFILE_DEV_DEBUG=2` for native source debugging, or `CARGO_PROFILE_TEST_DEBUG=2` for tests. This changes compiled dependencies and can require a rebuild.

Rust release builds prioritize package size with `opt-level = "z"`, LTO, one codegen unit and `strip = "symbols"`. Panic unwinding remains enabled so release tests and packaging can reuse compatible dependencies; test harnesses require unwinding even if a package selects abort. LTO and one codegen unit increase optimization/link work. Measure executable and compressed package sizes when tuning these settings; no fixed size or speed improvement is assumed. See [Cargo profiles](https://doc.rust-lang.org/cargo/reference/profiles.html) and [Vite build options](https://vite.dev/config/build-options.html).

## Local validation

Run from the repository root with the platform's Tauri prerequisites installed:

```sh
npm ci
npm run test:tooling
npm test
npm run check:quality
npm run build
npm exec --no -- playwright install chromium
npm run test:ui
npm run build:native
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --manifest-path src-tauri/Cargo.toml --locked --all-features
cargo clippy --manifest-path src-tauri/Cargo.toml --locked --all-targets --all-features -- -D warnings
npm run tauri -- build --ci --no-bundle -- --locked
```

On Windows, run `npm run test:desktop` after the native build. It uses the debug executable in Cargo's configured target directory. Add `-- --release` after building a release executable. The script enables WebView2 debugging only for its isolated test process; shipped builds do not configure a debug port. Screenshots and failure traces are written under ignored `test-results/`.

For release validation, add `-- --release` to the frontend build, `--release` to Cargo tests and Clippy, and `--release` before the final `--` in the Tauri command. To reproduce a CI debug job, run `npm run build:native -- --release`, then run the debug native build with `--config '{"build":{"beforeBuildCommand":""}}'` to reuse those assets. The CI Bash commands are in `.github/actions/build-desktop/action.yml`.

## Lint, formatting and commit hooks

`npm ci` installs the Husky pre-commit hook through the `prepare` script. Run `npm run prepare` if hooks need to be installed again. Generated files under `.husky/_/` are not committed.

ESLint checks JavaScript tooling, TypeScript and Vue files. TypeScript and Vue scripts use type-aware rules through `tsconfig.lint.json`. Oxfmt owns formatting; ESLint's formatting rules are disabled to avoid conflicts. Markdown, TOML, editor settings, generated output and `package-lock.json` are outside the formatter scope. Rust checks remain in the native jobs.

The hook runs `lint-staged` serially. Staged code receives lint and format checks; staged CSS, HTML, JSON and YAML receive format checks. A staged lint, formatter, TypeScript, package, Vite or hook configuration triggers `npm run check:quality` for the full project. Hook tasks do not fix files or add changes to the index. lint-staged temporarily hides unstaged changes in partially staged files and restores them after checking.

Use `npm run lint:fix` or `npm run fmt` explicitly, review the result, and stage the intended changes before committing. CI independently runs `npm run check:quality`, so local hook installation is not required for CI to enforce the rules. Commit messages follow the repository instructions; there is no commit-msg hook.

The scoped `minimatch` override in `package.json` keeps the TypeScript lint dependency on a version that fixes [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249). Remove the override when the upstream dependency range includes the fix.

## Branch protection

The repository ruleset targets `refs/heads/main` and `refs/heads/dev`. It requires a pull request, blocks force pushes and prevents deletion. Its bypass list is empty, so repository administrators are also subject to these rules. It does not require another person's approval, which permits a sole maintainer to merge a PR.

The ruleset configuration is stored in `.github/branch-ruleset.json`. GitHub settings must be applied through the API or repository settings; committing that file does not apply them. CI status checks are not enforced by this initial ruleset; `Required release checks` can be required after the workflow is installed and has run.

Reference: [GitHub repository rulesets API](https://docs.github.com/en/rest/repos/rules).
