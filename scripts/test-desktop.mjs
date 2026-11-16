import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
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
    await page.getByRole('button', { name: /查找 MIDI 键盘/ }).click();
    await expect(page.getByRole('button', { name: /查找 MIDI 键盘/ })).toBeEnabled();
    const ports = await page.evaluate(() => globalThis.__TAURI_INTERNALS__.invoke('midi_inputs'));
    assert.ok(Array.isArray(ports));
    const invalid = await page.evaluate(async () => {
      try {
        await globalThis.__TAURI_INTERNALS__.invoke('midi_connect', { portId: '' });
        return false;
      } catch {
        return true;
      }
    });
    assert.equal(invalid, true, 'Invalid port IDs must fail at the native boundary');
    await page.getByLabel('题目长度').selectOption('single');
    await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
    await page.getByRole('button', { name: '开始练习' }).click();
    const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
    assert.ok(label);
    const key = { C4: 'a', D4: 's', E4: 'd', F4: 'f', G4: 'g' }[label.replace('乐谱：', '')];
    assert.ok(key, `Unexpected question: ${label}`);
    await page.keyboard.press(key);
    await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '结束本次练习' }).click();
    await expect(page.getByText('已保存到本机', { exact: true })).toBeVisible();
    mkdirSync('test-results', { recursive: true });
    await page.evaluate(() => globalThis.scrollTo(0, 0));
    await page.screenshot({ path: 'test-results/desktop-native.png', fullPage: true });
    assert.deepEqual(errors, []);
    console.log(
      `PASS: native window, exercise, persistence and MIDI IPC (${ports.length} available inputs); physical keyboard not exercised`,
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
