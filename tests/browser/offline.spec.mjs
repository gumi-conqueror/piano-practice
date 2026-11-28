import { expect, test } from '@playwright/test';
import { keys, scoreNotes } from './helpers.mjs';

test('the content policy blocks external requests', async ({ page }) => {
  await page.goto('/');
  const blocked = await page.evaluate(async () => {
    const violations = [];
    document.addEventListener('securitypolicyviolation', (event) =>
      violations.push(event.effectiveDirective),
    );
    const fetchFailed = await fetch('https://offline.invalid/probe').then(
      () => false,
      () => true,
    );
    for (const tag of ['img', 'script', 'iframe']) {
      const element = document.createElement(tag);
      element.src = `https://offline.invalid/${tag}`;
      document.body.append(element);
    }
    new WebSocket('wss://offline.invalid/socket');
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { fetchFailed, violations };
  });
  expect(blocked.fetchFailed).toBe(true);
  for (const directive of ['connect-src', 'img-src', 'script-src-elem', 'frame-src'])
    expect(blocked.violations).toContain(directive);
});

test('practice runs without leaving the app origin; the project link opens a new tab', async ({
  page,
  context,
}) => {
  const external = [];
  await context.route(
    (url) => !['127.0.0.1', 'localhost'].includes(url.hostname),
    (route) => {
      external.push(route.request().url());
      return route.fulfill({ body: 'external stub' });
    },
  );
  await page.goto('/');
  await page.getByRole('button', { name: '开始练习' }).click();
  for (const note of await scoreNotes(page)) await page.keyboard.press(keys[note]);
  await expect(page.getByRole('status')).toHaveText(/一次弹对！/);
  expect(external).toEqual([]);

  // On desktop the opener plugin sends this click to the system browser instead.
  const link = page.getByRole('link', { name: '项目主页' });
  await expect(link).toHaveAttribute('target', '_blank');
  const [popup] = await Promise.all([context.waitForEvent('page'), link.click()]);
  expect(popup.url()).toMatch(/^https:\/\/github\.com\/gumi-conqueror\/piano-practice/);
  expect(page.url()).toMatch(/^http:\/\/127\.0\.0\.1/);
});
