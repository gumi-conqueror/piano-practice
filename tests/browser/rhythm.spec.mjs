import { expect, test } from '@playwright/test';

test('mixed rhythm renders, completes and persists its actual note durations', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByLabel('题目长度').selectOption('mixed');
  await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
  await page.getByRole('button', { name: '开始练习' }).click();
  await expect(page.locator('.staff-canvas svg')).toBeVisible();
  const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
  const names = label.replace('乐谱：', '').split('、');
  expect(names.length).toBeGreaterThanOrEqual(3);
  expect(names.length).toBeLessThanOrEqual(6);
  for (const name of names)
    await page.getByRole('button', { name: `琴键 ${name}`, exact: true }).click();
  await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '结束本次练习' }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('piano-practice.session.v1')),
  );
  expect(saved.settings.pattern).toBe('mixed');
  const question = saved.attempts[0].question;
  expect(question.generatorVersion).toBe(2);
  expect(question.notes.reduce((sum, note) => sum + note.beats, 0)).toBe(4);
  expect(new Set(question.notes.map((note) => note.beats)).size).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});
