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
    await page.getByRole('button', { name: /查找 MIDI 键盘/ }).click();
    await expect(page.getByRole('button', { name: /查找 MIDI 键盘/ })).toBeEnabled();
    const ports = await page.evaluate(() => globalThis.__TAURI_INTERNALS__.invoke('midi_inputs'));
    assert.ok(Array.isArray(ports));
    const invalid = await page.evaluate(async () => {
      try {
        await globalThis.__TAURI_INTERNALS__.invoke('midi_connect', {
          portId: '',
          connectionId: crypto.randomUUID(),
        });
        return false;
      } catch {
        return true;
      }
    });
    assert.equal(invalid, true, 'Invalid port IDs must fail at the native boundary');
    const offlineBoundary = await page.evaluate(async () => {
      const results = [];
      try {
        await fetch('https://offline.invalid/native-probe');
        results.push(false);
      } catch {
        results.push(true);
      }
      for (const link of [
        'https://example.com',
        'file:///C:/Windows',
        { url: 'https://example.com' },
      ]) {
        try {
          await globalThis.__TAURI_INTERNALS__.invoke('open_about_link', { link });
          results.push(false);
        } catch {
          results.push(true);
        }
      }
      return results;
    });
    assert.ok(
      offlineBoundary.every(Boolean),
      'External fetch and arbitrary About URLs must be denied',
    );
    const applicationUrl = page.url();
    const escaped = [];
    const canary = createHttpServer((request, response) => {
      escaped.push(request.url);
      response.end('Unexpected navigation');
    });
    await new Promise((resolve) => canary.listen(0, '127.0.0.1', resolve));
    try {
      const address = canary.address();
      assert.ok(address && typeof address !== 'string');
      const destination = `http://127.0.0.1:${address.port}/navigation`;
      const navigation = page.waitForEvent('framenavigated', { timeout: 750 }).then(
        () => true,
        () => false,
      );
      await page.evaluate((url) => {
        globalThis.location.href = url;
      }, destination);
      assert.equal(await navigation, false, 'Native navigation must stay in the app');
      assert.equal(page.url(), applicationUrl);
      assert.deepEqual(escaped, [], 'Navigation must be denied before contacting the server');
    } finally {
      canary.closeAllConnections();
      await new Promise((resolve) => canary.close(resolve));
    }
    await page.getByRole('button', { name: '关于', exact: true }).click();
    await expect(page.getByRole('link', { name: /Piano Practice · 源码/ })).toBeVisible();
    await page.getByRole('button', { name: '练习室', exact: true }).click();
    await page.getByLabel('题目长度').selectOption('mixed');
    await page.getByLabel('音域', { exact: true }).selectOption('octave');
    await page.getByLabel('相邻音跨度').selectOption('step');
    await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
    await page.getByRole('switch', { name: /分析起音/ }).check();
    await page.getByRole('switch', { name: /分析按键时长/ }).check();
    await page.getByRole('button', { name: '开始练习' }).click();
    const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
    assert.ok(label);
    const names = label.replace('乐谱：', '').split('、');
    assert.ok(names.length >= 3 && names.length <= 6);
    for (const name of names) {
      const key = { C4: 'a', D4: 's', E4: 'd', F4: 'f', G4: 'g', A4: 'h', B4: 'j', C5: 'k' }[name];
      assert.ok(key, `Unexpected question: ${label}`);
      await page.keyboard.press(key);
    }
    await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
    const review = page.getByRole('region', { name: '时值分析', exact: true });
    await expect(review).toContainText(/起音：范围内 \d+ \/ \d+/);
    await expect(review).toContainText(/按键时长：范围内 \d+ \/ \d+/);
    await page.getByRole('button', { name: '结束本次练习' }).click();
    await expect(page.getByText('已保存到本机', { exact: true })).toBeVisible();
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('piano-practice.session.v1')),
    );
    assert.equal(saved.settings.maxInterval, 'step');
    assert.equal(saved.settings.checkOnsets, true);
    assert.equal(saved.settings.checkDurations, true);
    assert.equal(saved.attempts[0].question.generatorVersion, 3);
    assert.equal(saved.summary.completed, 1);
    mkdirSync('test-results', { recursive: true });
    await page.evaluate(() => globalThis.scrollTo(0, 0));
    await page.screenshot({ path: 'test-results/desktop-native.png', fullPage: true });
    assert.deepEqual(errors, []);
    console.log(
      `PASS: native window, mixed rhythm, interval setting, timing analysis, persistence, offline/navigation boundaries, About validation and MIDI IPC (${ports.length} available inputs); physical keyboard not exercised`,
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
