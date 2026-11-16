import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { resolveBuildProfile } from './build-profile.mjs';

test('local builds default to debug, including a short debug flag', () => {
  assert.equal(resolveBuildProfile([], {}).profile, 'debug');
  assert.deepEqual(resolveBuildProfile(['-d'], {}), { profile: 'debug', args: [] });
});

test('explicit flags override the inherited build profile', () => {
  assert.equal(resolveBuildProfile([], { PIANO_BUILD_PROFILE: 'release' }).profile, 'release');
  assert.equal(
    resolveBuildProfile(['--debug'], { PIANO_BUILD_PROFILE: 'release' }).profile,
    'debug',
  );
  assert.equal(
    resolveBuildProfile(['--release'], { PIANO_BUILD_PROFILE: 'debug' }).profile,
    'release',
  );
});

test('invalid and conflicting profiles fail before launching a build', () => {
  assert.throws(() => resolveBuildProfile(['--debug', '--release'], {}), /either/);
  assert.throws(() => resolveBuildProfile(['-d', '--release'], {}), /either/);
  for (const profile of ['', 'typo']) {
    assert.throws(() => resolveBuildProfile([], { PIANO_BUILD_PROFILE: profile }), /must be/);
  }
});

test('profile selection preserves Tauri options and trailing Cargo arguments', () => {
  const options = ['--target', 'x86_64-pc-windows-msvc', '--config', '{"build":{}}'];
  assert.deepEqual(resolveBuildProfile(['--release', ...options, '--', '--locked'], {}), {
    profile: 'release',
    args: [...options, '--', '--locked'],
  });
  assert.deepEqual(resolveBuildProfile(['--', '--release'], {}), {
    profile: 'debug',
    args: ['--', '--release'],
  });
});

for (const command of ['build', 'bundle']) {
  for (const profile of ['debug', 'release']) {
    test(`Tauri ${command} accepts ${profile} and delegates to the installed CLI`, () => {
      const result = spawnSync(
        process.execPath,
        ['scripts/tauri.mjs', command, `--${profile}`, '--help'],
        {
          encoding: 'utf8',
          env: { ...process.env, PIANO_BUILD_PROFILE: profile === 'debug' ? 'release' : 'debug' },
          timeout: 15_000,
          windowsHide: true,
        },
      );
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, new RegExp(`Tauri ${command}: ${profile}`));
      assert.match(result.stdout, /--debug/);
    });
  }
}

test('frontend build rejects unknown options before generating assets', () => {
  const result = spawnSync(process.execPath, ['scripts/build-frontend.mjs', '--unknown'], {
    encoding: 'utf8',
    env: { ...process.env, PIANO_BUILD_PROFILE: 'debug' },
    timeout: 15_000,
    windowsHide: true,
  });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Unknown frontend options: --unknown/);
});
