import { expect, test } from '@playwright/test';

const codes = {
  C4: 'a',
  'C♯4': 'w',
  D4: 's',
  'D♯4': 'e',
  E4: 'd',
  F4: 'f',
  'F♯4': 't',
  G4: 'g',
  'G♯4': 'y',
  A4: 'h',
  'A♯4': 'u',
  B4: 'j',
  C5: 'k',
};
async function answerNames(page) {
  const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
  expect(label).toBeTruthy();
  return label.replace('乐谱：', '').split('、');
}
async function press(page, name) {
  await page.keyboard.press(codes[name]);
}

async function controlClock(page) {
  await page.clock.install({ time: new Date('2026-11-16T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-11-16T00:00:01Z'));
}

test('score, wrong-note recovery, held-key boundary and automatic continuation', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await controlClock(page);
  await page.goto('/');
  await expect(page.locator('.staff-canvas svg')).toBeVisible();
  await page.getByLabel('反馈停留').selectOption('500');
  await page.getByRole('button', { name: '开始练习' }).click();
  await expect(page.getByText('轮到你了', { exact: true })).toBeVisible();
  const names = await answerNames(page);
  await press(page, 'C♯4');
  await expect(page.getByLabel('完成进度 0 / 4')).toBeVisible();
  await expect(page.getByText('这个音还不对，保持当前位置，再试一次。')).toBeVisible();
  for (const name of names.slice(0, -1)) await press(page, name);
  const finalKey = codes[names.at(-1)];
  await page.keyboard.down(finalKey);
  await expect(page.getByLabel('完成进度 4 / 4')).toBeVisible();
  await page.clock.runFor(800);
  await expect(page.getByRole('heading', { name: '第 1 题', exact: true })).toBeVisible();
  await page.keyboard.up(finalKey);
  await page.clock.runFor(600);
  await expect(page.getByRole('heading', { name: '第 2 题', exact: true })).toBeVisible();
  await expect(page.getByLabel('完成进度 0 / 4')).toBeVisible();
  await page.getByRole('button', { name: '结束本次练习' }).click();
  await page.getByRole('button', { name: '练习记录', exact: true }).click();
  await expect(page.locator('.history-row')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('listening hides all target notation, ignores demonstration input and records assistance', async ({
  page,
}) => {
  await controlClock(page);
  await page.goto('/');
  await page.getByRole('button', { name: /听后复述 听一段/ }).click();
  await page.getByLabel('题目长度').selectOption('single');
  await page.getByLabel('示范速度').fill('160');
  await page.getByRole('switch', { name: /C4 参考音/ }).uncheck();
  await expect(page.getByRole('img', { name: /^乐谱：/ })).toHaveCount(0);
  await page.getByRole('button', { name: '开始练习' }).click();
  await expect(page.getByText('正在示范', { exact: true })).toBeVisible();
  await page.keyboard.press('a');
  await expect(page.getByLabel('完成进度 0 / 1')).toBeVisible();
  await page.clock.runFor(1800);
  await expect(page.getByText('轮到你了', { exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /^乐谱：/ })).toHaveCount(0);
  await page.getByRole('button', { name: '看答案', exact: true }).click();
  const [name] = await answerNames(page);
  await press(page, name);
  await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: '演奏回看' })).toBeVisible();
  await page.clock.runFor(1300);
  await expect(page.getByRole('heading', { name: '第 1 题', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '下一题', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '结束本次练习' }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('piano-practice.session.v1')),
  );
  expect(saved.summary.completed).toBe(1);
  expect(saved.summary.firstTry).toBe(0);
  expect(saved.summary.wrong).toBe(0);
  expect(saved.attempts.at(-1).assisted).toBe(true);
});

test('visible note-name hints exclude an otherwise correct first completion', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('题目长度').selectOption('single');
  await expect(page.getByLabel('完成进度 0 / 1')).toBeVisible();
  await page.getByRole('switch', { name: /显示音名/ }).check();
  await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
  await page.getByRole('button', { name: '开始练习' }).click();
  const [name] = await answerNames(page);
  await expect(page.locator('.note-names')).toContainText(name);
  await press(page, name);
  await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '结束本次练习' }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('piano-practice.session.v1')),
  );
  expect(saved.summary.completed).toBe(1);
  expect(saved.summary.firstTry).toBe(0);
  expect(saved.summary.wrong).toBe(0);
  expect(saved.attempts[0].assisted).toBe(true);
});

test('pause cancels playback and resume starts a fresh attempt', async ({ page }) => {
  await controlClock(page);
  await page.goto('/');
  await page.getByRole('button', { name: /听后复述 听一段/ }).click();
  await page.getByLabel('示范速度').fill('160');
  await page.getByRole('button', { name: '开始练习' }).click();
  await expect(page.getByText('正在示范', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '暂停练习' }).click();
  await page.clock.runFor(3200);
  await expect(page.getByText('已暂停', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '琴键已松开，继续' }).click();
  await expect(page.getByText('正在示范', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '结束本次练习' }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('piano-practice.session.v1')),
  );
  expect(saved.attempts).toHaveLength(2);
  expect(saved.attempts.every((attempt) => attempt.status === 'interrupted')).toBe(true);
  expect(saved.attempts[1].assisted).toBe(true);
  expect(saved.attempts[1].question).toEqual(saved.attempts[0].question);
});

test('retry assists only the current question and the next question starts independently', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('题目长度').selectOption('single');
  await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
  await page.getByRole('button', { name: '开始练习' }).click();
  const [first] = await answerNames(page);
  await page.getByRole('button', { name: '重试', exact: true }).click();
  expect(await answerNames(page)).toEqual([first]);
  await press(page, first);
  await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '下一题', exact: true }).click();
  const [second] = await answerNames(page);
  await press(page, second);
  await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '结束本次练习' }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('piano-practice.session.v1')),
  );
  expect(saved.summary).toMatchObject({ completed: 2, firstTry: 1, wrong: 0 });
  expect(saved.attempts.map(({ status, assisted }) => ({ status, assisted }))).toEqual([
    { status: 'interrupted', assisted: false },
    { status: 'complete', assisted: true },
    { status: 'complete', assisted: false },
  ]);
});

test('settings survive reload and storage failure does not stop a session', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('题目长度').selectOption('single');
  await page.reload();
  await expect(page.getByLabel('题目长度')).toHaveValue('single');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('quota', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: '开始练习' }).click();
  const [name] = await answerNames(page);
  await press(page, name);
  await expect(page.getByRole('alert')).toContainText('未能保存');
  await page.getByRole('button', { name: '结束本次练习' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出记录' }).click();
  expect((await download).suggestedFilename()).toMatch(/^piano-practice-.+\.json$/);
});

test('desktop and narrow layouts render without errors or page overflow', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('.staff-canvas svg')).toBeVisible();
  await page.screenshot({ path: info.outputPath('desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(async () => Number(await page.locator('.staff-canvas svg').getAttribute('width')))
    .toBeLessThan(360);
  await expect(page.getByRole('button', { name: '开始练习' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: info.outputPath('mobile.png'), fullPage: true });
  expect(errors).toEqual([]);
});
