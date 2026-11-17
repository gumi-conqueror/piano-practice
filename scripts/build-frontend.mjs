import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import { resolveBuildProfile } from './build-profile.mjs';

const options = process.argv.slice(2);
const native = options.includes('--native');
const selected = resolveBuildProfile(options.filter((option) => option !== '--native'));
if (selected.args.length > 0) {
  throw new Error(`Unknown frontend options: ${selected.args.join(' ')}`);
}
process.env.PIANO_BUILD_PROFILE = selected.profile;
console.log(`Frontend build: ${selected.profile} (${native ? 'desktop' : 'web'})`);

execFileSync(process.execPath, ['node_modules/vue-tsc/bin/vue-tsc.js', '--noEmit'], {
  stdio: 'inherit',
  windowsHide: true,
});
const release = selected.profile === 'release';
await build({
  mode: native ? 'desktop' : 'production',
  build: {
    minify: release ? 'oxc' : false,
    cssMinify: release,
    sourcemap: false,
    reportCompressedSize: release,
  },
});
