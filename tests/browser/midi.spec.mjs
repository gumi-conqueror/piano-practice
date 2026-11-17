import { expect, test } from '@playwright/test';

import { installMidiSource } from '../fixtures/midi-source.mjs';

for (const backend of ['browser', 'native']) {
  test(`${backend}: MIDI normalization, disconnect and stale input use the real adapter`, async ({
    page,
  }) => {
    await installMidiSource(page, backend);
    await page.goto('/');
    await page.getByLabel('题目长度').selectOption('single');
    await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
    await page.getByRole('button', { name: /查找 MIDI 键盘/ }).click();
    await page.getByLabel('输入设备', { exact: true }).selectOption('fixture');
    await expect(page.locator('.device-pill')).toContainText('Simulated MIDI input');
    expect(await page.evaluate(() => globalThis.midiSource.listenerCount())).toBe(1);
    await page.getByRole('button', { name: '开始练习' }).click();
    const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
    const midi = { C4: 60, D4: 62, E4: 64, F4: 65, G4: 67 }[label.replace('乐谱：', '')];
    await page.evaluate((pitch) => {
      globalThis.midiSource.note([0x90, pitch, 128]);
      globalThis.midiSource.note([0xb0, 64, 127]);
      globalThis.midiSource.note([0x90]);
    }, midi);
    await expect(page.getByLabel('完成进度 0 / 1')).toBeVisible();
    await page.evaluate((pitch) => globalThis.midiSource.note([0x91, pitch, 90]), midi);
    await expect(page.getByLabel('完成进度 1 / 1')).toBeVisible();
    await expect(page.getByText('轮到你了', { exact: true })).toBeVisible();
    await page.evaluate((pitch) => globalThis.midiSource.note([0x91, pitch, 0]), midi);
    await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
    await page.evaluate(() => globalThis.midiSource.note([0x90, 60, 90]));
    await expect(page.getByRole('button', { name: '琴键 C4', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.evaluate(() => globalThis.midiSource.disconnect());
    await expect(page.getByText('已暂停', { exact: true })).toBeVisible();
    await expect(page.locator('.device-pill')).toContainText('屏幕／电脑键盘');
    expect(await page.evaluate(() => globalThis.midiSource.listenerCount())).toBe(0);
    await expect(page.locator('.piano-key.down')).toHaveCount(0);
    await page.evaluate(() => globalThis.midiSource.reconnect());
    await page.getByLabel('输入设备', { exact: true }).selectOption('fixture');
    await expect(page.locator('.device-pill')).toContainText('Simulated MIDI input');
    expect(await page.evaluate(() => globalThis.midiSource.listenerCount())).toBe(1);
    await page.getByRole('button', { name: '琴键已松开，继续' }).click();
    await page.evaluate(() => globalThis.midiSource.lateNote([0x90, 60, 90]));
    await expect(page.getByLabel('完成进度 0 / 1')).toBeVisible();
    await expect(page.locator('.piano-key.down')).toHaveCount(0);
  });
}
