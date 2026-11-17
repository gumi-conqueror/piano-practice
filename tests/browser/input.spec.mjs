import { expect, test } from '@playwright/test';

test('pointer cancellation and focus loss release held input without completing an interrupted attempt', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('题目长度').selectOption('single');
  await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
  await page.getByRole('button', { name: '开始练习' }).click();
  const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
  const key = page.getByRole('button', {
    name: `琴键 ${label.replace('乐谱：', '')}`,
    exact: true,
  });
  await key.hover();
  await page.mouse.down();
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByText('已暂停', { exact: true })).toBeVisible();
  await expect(key).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.up();
  await page.getByRole('button', { name: '琴键已松开，继续' }).click();
  await expect(page.getByLabel('完成进度 0 / 1')).toBeVisible();
  await key.hover();
  await page.mouse.down();
  await key.dispatchEvent('pointercancel', { pointerId: 1 });
  await expect(key).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
  await page.mouse.up();
});

test('focused Space and Enter presses have independent releases and typing fields are ignored', async ({
  page,
}) => {
  await page.goto('/');
  const tempo = page.getByLabel('示范速度');
  await tempo.focus();
  await page.keyboard.press('a');
  await expect(page.locator('.piano-key.down')).toHaveCount(0);
  const key = page.getByRole('button', { name: '琴键 C4', exact: true });
  await key.focus();
  await page.keyboard.down('Space');
  await page.keyboard.down('Enter');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.up('Space');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.up('Enter');
  await expect(key).toHaveAttribute('aria-pressed', 'false');
});
