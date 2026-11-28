import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, expect } from '@playwright/test';
import { resolveBuildProfile } from './build-profile.mjs';

if (process.platform !== 'win32') {
  console.log('SKIP: desktop smoke test requires Windows WebView2');
} else {
  const selected = resolveBuildProfile(process.argv.slice(2));
  assert.equal(selected.args.length, 0, 'Only --debug or --release is supported');
  const metadata = JSON.parse(
    execFileSync(
      'cargo',
      ['metadata', '--no-deps', '--format-version', '1', '--manifest-path', 'src-tauri/Cargo.toml'],
      { encoding: 'utf8', windowsHide: true },
    ),
  );
  assert.equal(typeof metadata.target_directory, 'string');
  const executable = join(metadata.target_directory, selected.profile, 'piano-practice.exe');
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const port = address.port;
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  const prefix = resolve(tmpdir(), 'piano-practice-webview-');
  const dataDirectory = mkdtempSync(prefix);
  const child = spawn(executable, [], {
    windowsHide: true,
    stdio: 'ignore',
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: dataDirectory,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
    },
  });
  let startupError;
  child.once('error', (error) => {
    startupError = error;
  });
  let browser;
  try {
    const deadline = Date.now() + 20_000;
    while (!browser && Date.now() < deadline) {
      if (startupError) throw startupError;
      if (child.exitCode !== null) throw new Error(`Desktop process exited: ${child.exitCode}`);
      try {
        browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 1000 });
      } catch {
        await delay(250);
      }
    }
    assert.ok(browser, 'WebView2 did not expose a debug connection');
    const page = browser.contexts()[0]?.pages()[0];
    assert.ok(page, 'No native application page');
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await expect(page.getByRole('button', { name: '开始练习' })).toBeVisible();
    const tauri = (command, args) =>
      page.evaluate(
        async ([command, args]) => {
          try {
            return { ok: true, value: await globalThis.__TAURI_INTERNALS__.invoke(command, args) };
          } catch (error) {
            return { ok: false, error: String(error) };
          }
        },
        [command, args],
      );

    const inputs = await tauri('midi_inputs');
    assert.ok(inputs.ok && Array.isArray(inputs.value), `midi_inputs failed: ${inputs.error}`);
    const channel = await page.evaluate(
      () => `__CHANNEL__:${globalThis.__TAURI_INTERNALS__.transformCallback(() => {})}`,
    );
    const missing = await tauri('midi_connect', { portId: 'missing-port', onNote: channel });
    assert.equal(missing.ok, false, 'Connecting to an unknown MIDI port must fail');
    assert.ok((await tauri('midi_disconnect')).ok);
    const opener = await tauri('plugin:opener|open_url', { url: 'https://example.com/' });
    assert.equal(opener.ok, false, 'Only the project page may open externally');

    const fetchBlocked = await page.evaluate(() =>
      fetch('https://offline.invalid/native-probe').then(
        () => false,
        () => true,
      ),
    );
    assert.ok(fetchBlocked, 'External fetch must be blocked');

    // The navigation guard keeps the window on the app. WebView2 may still send the request
    // before cancelling it, so report canary hits instead of asserting none.
    const applicationUrl = page.url();
    const hits = [];
    const canary = createHttpServer((request, response) => {
      hits.push(request.url);
      response.end('Unexpected navigation');
    });
    await new Promise((resolve) => canary.listen(0, '127.0.0.1', resolve));
    try {
      const address = canary.address();
      assert.ok(address && typeof address !== 'string');
      await page.evaluate((url) => {
        globalThis.location.href = url;
      }, `http://127.0.0.1:${address.port}/navigation`);
      await delay(750);
      assert.equal(page.url(), applicationUrl, 'Navigation must stay in the app');
    } finally {
      canary.closeAllConnections();
      await new Promise((resolve) => canary.close(resolve));
    }

    await page.getByRole('button', { name: '开始练习' }).click();
    const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
    assert.ok(label);
    const keys = { C4: 'a', D4: 's', E4: 'd', F4: 'f', G4: 'g', A4: 'h', B4: 'j', C5: 'k' };
    for (const name of label.replace('乐谱：', '').split('、'))
      await page.keyboard.press(keys[name]);
    await expect(page.getByRole('status')).toHaveText(/一次弹对！/);

    mkdirSync('test-results', { recursive: true });
    await page.screenshot({ path: 'test-results/desktop-native.png', fullPage: true });
    assert.deepEqual(errors, []);
    console.log(
      `PASS: native window, practice round, MIDI IPC (${inputs.value.length} inputs), opener scope, offline fetch and navigation guard (canary hits: ${hits.length}); physical keyboard not exercised`,
    );
  } finally {
    await browser?.close();
    if (child.pid && child.exitCode === null)
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    assert.ok(resolve(dataDirectory).startsWith(prefix));
    rmSync(dataDirectory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
