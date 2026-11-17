import { expect, test } from '@playwright/test';

test('application CSP blocks network APIs and external content', async ({ page, context }) => {
  const escaped = [];
  await context.route('https://offline.invalid/**', (route) => {
    escaped.push(route.request().url());
    return route.fulfill({ body: 'blocked probe reached network' });
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '开始练习' })).toBeVisible();
  const result = await page.evaluate(async () => {
    const violations = [];
    document.addEventListener('securitypolicyviolation', (event) =>
      violations.push(event.effectiveDirective),
    );
    const failures = await Promise.all([
      fetch('https://offline.invalid/fetch').then(
        () => false,
        () => true,
      ),
      fetch('/unexpected-api').then(
        () => false,
        () => true,
      ),
      new Promise((resolve) => {
        const request = new XMLHttpRequest();
        request.open('GET', 'https://offline.invalid/xhr');
        request.onload = () => resolve(false);
        request.onerror = () => resolve(true);
        request.send();
      }),
      ...['img', 'script', 'iframe'].map(
        (tag) =>
          new Promise((resolve) => {
            const element = document.createElement(tag);
            const directive = { img: 'img-src', script: 'script-src-elem', iframe: 'frame-src' }[
              tag
            ];
            const blocked = (event) => {
              if (event.effectiveDirective === directive) {
                document.removeEventListener('securitypolicyviolation', blocked);
                element.remove();
                resolve(true);
              }
            };
            document.addEventListener('securitypolicyviolation', blocked);
            element.src = `https://offline.invalid/${tag}`;
            document.body.append(element);
          }),
      ),
    ]);
    const socketBlocked = await new Promise((resolve) => {
      const blocked = (event) => {
        if (
          event.blockedURI === 'wss://offline.invalid/socket' &&
          event.effectiveDirective === 'connect-src'
        ) {
          document.removeEventListener('securitypolicyviolation', blocked);
          resolve(true);
        }
      };
      document.addEventListener('securitypolicyviolation', blocked);
      const socket = new WebSocket('wss://offline.invalid/socket');
      socket.onopen = () => {
        socket.close();
        resolve(false);
      };
    });
    const beaconBlocked = await new Promise((resolve) => {
      const blocked = (event) => {
        if (
          event.blockedURI === 'https://offline.invalid/beacon' &&
          event.effectiveDirective === 'connect-src'
        ) {
          document.removeEventListener('securitypolicyviolation', blocked);
          resolve(true);
        }
      };
      document.addEventListener('securitypolicyviolation', blocked);
      navigator.sendBeacon('https://offline.invalid/beacon', 'probe');
    });
    return { failures, socketBlocked, beaconBlocked, violations };
  });
  expect(result.failures.every(Boolean)).toBe(true);
  expect(result.socketBlocked).toBe(true);
  expect(result.beaconBlocked).toBe(true);
  expect(result.violations).toContain('connect-src');
  expect(escaped).toEqual([]);
});

test('loaded app completes both modes and exports with the browser offline', async ({
  page,
  context,
}) => {
  await page.clock.install({ time: new Date('2026-11-16T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-11-16T00:00:01Z'));
  await page.goto('/');
  await expect(page.locator('.staff-canvas svg')).toBeVisible();
  await context.setOffline(true);
  await page.getByLabel('题目长度').selectOption('single');
  await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
  for (const mode of ['read', 'listen']) {
    if (mode === 'listen') {
      await page.getByRole('button', { name: /听后复述 听一段/ }).click();
      await page.getByLabel('示范速度').fill('160');
      await page.getByRole('switch', { name: /C4 参考音/ }).uncheck();
    }
    await page.getByRole('button', { name: mode === 'read' ? '开始练习' : '再练一组' }).click();
    if (mode === 'listen') {
      await expect(page.getByText('正在示范', { exact: true })).toBeVisible();
      await page.clock.runFor(1800);
      await expect(page.getByText('轮到你了', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: '看答案', exact: true }).click();
    }
    const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
    await page
      .getByRole('button', { name: `琴键 ${label.replace('乐谱：', '')}`, exact: true })
      .click();
    await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '结束本次练习' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出记录' }).click();
    expect((await download).suggestedFilename()).toMatch(/^piano-practice-.*\.json$/);
  }
  await page.getByRole('button', { name: '练习记录', exact: true }).click();
  await expect(page.locator('.history-row')).toHaveCount(2);
  await page.getByRole('button', { name: '关于', exact: true }).click();
  await expect(page.getByRole('link', { name: /Piano Practice · 源码/ })).toBeVisible();
});

test('About links open outside the app only after a click', async ({ page, context }) => {
  const requests = [];
  const url = 'https://github.com/gumi-conqueror/piano-practice';
  // This test never contacts GitHub; only the new-tab handoff is exercised.
  await context.route(`${url}**`, (route) => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<h1>Project destination</h1>' });
  });
  await page.goto('/');
  await page.getByRole('button', { name: '关于', exact: true }).click();
  const link = page.getByRole('link', { name: /Piano Practice · 源码/ });
  await expect(link).toHaveAttribute('href', url);
  expect(requests).toEqual([]);
  const popup = page.waitForEvent('popup');
  await link.click();
  const external = await popup;
  await expect(external.getByRole('heading')).toHaveText('Project destination');
  expect(await external.evaluate(() => window.opener)).toBeNull();
  expect(new URL(page.url()).pathname).toBe('/');
  expect(requests).toEqual([url]);
});
