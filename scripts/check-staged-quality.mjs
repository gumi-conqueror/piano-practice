import { spawnSync } from 'node:child_process';

// npm supplies its CLI path to lint-staged. Avoid shell-dependent npm.cmd lookup.
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this check through npm run lint:staged');
const result = spawnSync(process.execPath, [npm, 'run', 'check:quality'], {
  stdio: 'inherit',
  windowsHide: true,
});
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
