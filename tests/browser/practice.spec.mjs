import { expect, test } from '@playwright/test';
import { choose, freezeClock, keys, scoreNotes } from './helpers.mjs';

const stats = (page) => page.locator('.stats');

test('reading: a wrong note keeps the target; the next question waits for released keys', async ({
  page,
}) => {
  await freezeClock(page);
  await page.goto('/');
  await page.getByRole('button', { name: '开始练习' }).click();
  await expect(page.getByText('第 1 题')).toBeVisible();
  const notes = await scoreNotes(page);
  expect(notes).toHaveLength(4);

  const wrong = notes[0] === 'C5' ? 'C4' : 'C5';
  await page.keyboard.press(keys[wrong]);
  await expect(page.getByRole('status')).toContainText(`${wrong} 不对，再试一次`);
  for (const note of notes) await page.keyboard.press(keys[note]);
  await expect(page.getByRole('status')).toContainText('完成 · 1 个错音');
  await expect(page.getByRole('region', { name: '演奏回看' })).toBeVisible();
  await expect(stats(page)).toContainText(/完成\s*1\s*一次弹对\s*0\s*错音\s*1/);

  // A key held during feedback postpones the next question until it is released.
  await page.keyboard.down('k');
  await page.clock.runFor(2000);
  await expect(page.getByText('第 1 题')).toBeVisible();
  await page.keyboard.up('k');
  await page.clock.runFor(1100);
  await expect(page.getByText('第 2 题')).toBeVisible();

  for (const note of await scoreNotes(page)) await page.keyboard.press(keys[note]);
  await expect(page.getByRole('status')).toHaveText(/一次弹对！/);
  await expect(stats(page)).toContainText(/完成\s*2\s*一次弹对\s*1/);
  await page.getByRole('button', { name: '结束练习' }).click();
  await expect(page.getByRole('button', { name: '开始练习' })).toBeVisible();
});

test('listening: the score stays hidden until revealed; help prevents a clean result', async ({
  page,
}) => {
  await freezeClock(page);
  await page.goto('/');
  await page.getByRole('button', { name: '听后复述' }).click();
  await page.getByRole('button', { name: '开始练习' }).click();
  await expect(page.getByRole('status')).toContainText('先听 C4');
  await expect(page.getByRole('img', { name: /^乐谱：/ })).toHaveCount(0);

  // Input during the demonstration is not graded.
  await page.keyboard.press('a');
  await page.clock.runFor(6000);
  await expect(page.getByRole('status')).toContainText('凭记忆弹出刚才的旋律');
  await expect(page.getByText('0 / 4')).toBeVisible();

  await page.getByRole('button', { name: '看答案' }).click();
  for (const note of await scoreNotes(page)) await page.keyboard.press(keys[note]);
  await expect(page.getByRole('status')).toHaveText(/完成 · 用了提示/);
  await expect(stats(page)).toContainText(/一次弹对\s*0/);

  await page.getByRole('button', { name: '下一题' }).click();
  await expect(page.getByText('第 2 题')).toBeVisible();
  await expect(page.getByRole('img', { name: /^乐谱：/ })).toHaveCount(0);
});

test('timing check reports late and short notes against the tempo', async ({ page }) => {
  await freezeClock(page);
  await page.goto('/');
  await choose(page, '节奏检查', 'strict');
  const tempo = page.getByRole('slider', { name: /速度/ });
  await tempo.focus();
  for (let step = 0; step < 4; step += 1) await tempo.press('ArrowLeft');
  await expect(tempo).toHaveValue('60');
  await page.getByRole('button', { name: '开始练习' }).click();
  const notes = await scoreNotes(page);

  // One beat is 1000 ms. The third note starts 300 ms late and is held for only 500 ms.
  const plan = [
    [0, 950],
    [1000, 950],
    [2300, 500],
    [3000, 1000],
  ];
  let now = 0;
  for (const [index, [start, hold]] of plan.entries()) {
    await page.clock.runFor(start - now);
    await page.keyboard.down(keys[notes[index]]);
    await page.clock.runFor(hold);
    await page.keyboard.up(keys[notes[index]]);
    now = start + hold;
  }
  const review = page.getByRole('region', { name: '演奏回看' });
  await expect(review).toContainText('节奏 3 / 4 在 ±100 ms 内');
  await expect(review).toContainText('第 3 个音晚 300 ms、短 500 ms');
  await expect(page.getByRole('status')).toHaveText(/完成 · 节奏有偏差/);
});

test('settings persist and stay locked during a session', async ({ page }) => {
  await page.goto('/');
  await choose(page, '节奏', 'mixed');
  await choose(page, '音域', 'octave');
  await page.getByRole('checkbox', { name: '谱面显示音名' }).check();
  await page.reload();
  await expect(page.getByLabel('节奏', { exact: true })).toHaveValue('mixed');
  await expect(page.getByLabel('音域', { exact: true })).toHaveValue('octave');
  await expect(page.getByRole('checkbox', { name: '谱面显示音名' })).toBeChecked();

  await page.getByRole('button', { name: '开始练习' }).click();
  await expect(page.getByLabel('节奏', { exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '听后复述' })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: /MIDI 键盘也由本应用发声/ })).toBeEnabled();
});

test('the layout fits a narrow window without horizontal scrolling', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: '开始练习' }).click();
  await expect(page.getByRole('img', { name: /^乐谱：/ })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
