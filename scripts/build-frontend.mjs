import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import { resolveBuildProfile } from './build-profile.mjs';

// One static build serves both the Web release and the Tauri desktop bundle.
const selected = resolveBuildProfile(process.argv.slice(2));
if (selected.args.length > 0) {
  throw new Error(`Unknown frontend options: ${selected.args.join(' ')}`);
}
process.env.PIANO_BUILD_PROFILE = selected.profile;
console.log(`Frontend build: ${selected.profile}`);

execFileSync(process.execPath, ['node_modules/vue-tsc/bin/vue-tsc.js', '--noEmit'], {
  stdio: 'inherit',
  windowsHide: true,
});
const release = selected.profile === 'release';
await build({
  build: {
    minify: release ? 'oxc' : false,
    cssMinify: release,
    sourcemap: false,
    reportCompressedSize: release,
  },
});
