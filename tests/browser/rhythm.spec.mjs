import { expect, test } from '@playwright/test';
import { installMidiSource } from '../fixtures/midi-source.mjs';

for (const maxInterval of ['step', 'fifth']) {
  test(`${maxInterval}: interval choice reaches generation and survives reload`, async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByLabel('相邻音跨度').selectOption(maxInterval);
    await page.getByLabel('音域', { exact: true }).selectOption('octave');
    await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
    await page.getByRole('button', { name: '开始练习' }).click();
    await expect(page.getByLabel('相邻音跨度')).toBeDisabled();
    const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
    for (const name of label.replace('乐谱：', '').split('、'))
      await page.getByRole('button', { name: `琴键 ${name}`, exact: true }).click();
    await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '结束本次练习' }).click();
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('piano-practice.session.v1')),
    );
    expect(saved.settings.maxInterval).toBe(maxInterval);
    const question = saved.attempts[0].question;
    expect(question.generatorVersion).toBe(3);
    const scale = [60, 62, 64, 65, 67, 69, 71, 72];
    for (let index = 1; index < question.notes.length; index += 1)
      expect(
        Math.abs(
          scale.indexOf(question.notes[index].midi) - scale.indexOf(question.notes[index - 1].midi),
        ),
      ).toBeLessThanOrEqual(maxInterval === 'step' ? 1 : 4);
    await page.reload();
    await expect(page.getByLabel('相邻音跨度')).toHaveValue(maxInterval);
  });
}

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

for (const backend of ['browser', 'native']) {
  test(`${backend}: timing analysis follows real input timestamps and session settings`, async ({
    page,
  }, testInfo) => {
    await installMidiSource(page, backend);
    await page.clock.install({ time: new Date('2026-11-17T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-11-17T00:00:01Z'));
    await page.goto('/');
    await page.getByLabel('示范速度').fill('120');
    await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
    await page.getByRole('switch', { name: /分析起音/ }).check();
    await page.getByRole('switch', { name: /分析按键时长/ }).check();
    await page.getByLabel('时值分析容差').selectOption('100');
    await page.getByRole('button', { name: /查找 MIDI 键盘/ }).click();
    await page.getByLabel('输入设备', { exact: true }).selectOption('fixture');
    await expect(page.locator('.device-pill')).toContainText('Simulated MIDI input');
    await page.getByRole('button', { name: '开始练习' }).click();
    const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
    const pitches = label
      .replace('乐谱：', '')
      .split('、')
      .map((name) => ({ C4: 60, D4: 62, E4: 64, F4: 65, G4: 67 })[name]);
    for (const [index, pitch] of pitches.entries()) {
      await page.evaluate((midi) => globalThis.midiSource.note([0x90, midi, 90]), pitch);
      await page.clock.runFor(index === 2 ? 100 : 500);
      await page.evaluate((midi) => globalThis.midiSource.note([0x90, midi, 0]), pitch);
      if (index === 2) await page.clock.runFor(800);
    }
    await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
    const review = page.getByRole('region', { name: '时值分析', exact: true });
    await expect(review).toContainText('起音：范围内 2 / 3');
    await expect(review).toContainText('按键时长：范围内 3 / 4');
    await review.getByText('逐音偏差', { exact: true }).click();
    await expect(review.getByText('晚 400 ms', { exact: true })).toBeVisible();
    await expect(review.getByText('短 400 ms', { exact: true })).toBeVisible();
    if (backend === 'browser') {
      await page
        .getByRole('region', { name: '演奏回看', exact: true })
        .screenshot({ path: testInfo.outputPath('timing-wide.png') });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.clock.runFor(300);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page
        .getByRole('region', { name: '演奏回看', exact: true })
        .screenshot({ path: testInfo.outputPath('timing-narrow.png') });
      await page.setViewportSize({ width: 1440, height: 1000 });
    }
    await page.getByRole('button', { name: '结束本次练习' }).click();
    await page.getByLabel('时值分析容差').selectOption('300');
    await page.getByRole('switch', { name: /分析按键时长/ }).uncheck();
    await expect(review).toContainText('容差 ±100 ms');
    await expect(review).toContainText('按键时长：范围内 3 / 4');
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('piano-practice.session.v1')),
    );
    expect(saved.settings.timingToleranceMs).toBe(100);
    expect(saved.settings.checkDurations).toBe(true);
    expect(saved.summary.completed).toBe(1);
    expect(saved.summary.firstTry).toBe(1);
    await page.reload();
    await expect(page.getByLabel('时值分析容差')).toHaveValue('300');
    await expect(page.getByRole('switch', { name: /分析按键时长/ })).not.toBeChecked();
  });
}
