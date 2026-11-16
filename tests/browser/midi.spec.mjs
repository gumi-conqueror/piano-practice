import { expect, test } from '@playwright/test';

test('MIDI zero-velocity release and disconnect use the real input adapter', async ({ page }) => {
  // Only the unavailable hardware boundary is simulated. The app adapter and session run normally.
  await page.addInitScript(() => {
    const port = {
      id: 'fixture',
      name: 'Simulated MIDI input',
      state: 'connected',
      onmidimessage: null,
      async open() {},
      async close() {},
    };
    const access = { inputs: new Map([['fixture', port]]), onstatechange: null };
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => access });
    globalThis.midiFixture = {
      note(data) {
        port.onmidimessage?.({ data: new Uint8Array(data) });
      },
      disconnect() {
        port.state = 'disconnected';
        access.inputs.clear();
        access.onstatechange?.();
      },
    };
  });
  await page.goto('/');
  await page.getByLabel('题目长度').selectOption('single');
  await page.getByRole('switch', { name: /自动下一题/ }).uncheck();
  await page.getByRole('button', { name: /查找 MIDI 键盘/ }).click();
  await page.getByLabel('输入设备', { exact: true }).selectOption('fixture');
  await expect(page.locator('.device-pill')).toContainText('Simulated MIDI input');
  await page.getByRole('button', { name: '开始练习' }).click();
  const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
  const midi = { C4: 60, D4: 62, E4: 64, F4: 65, G4: 67 }[label.replace('乐谱：', '')];
  await page.evaluate((pitch) => globalThis.midiFixture.note([0x91, pitch, 90]), midi);
  await expect(page.getByLabel('完成进度 1 / 1')).toBeVisible();
  await expect(page.getByText('轮到你了', { exact: true })).toBeVisible();
  await page.evaluate((pitch) => globalThis.midiFixture.note([0x91, pitch, 0]), midi);
  await expect(page.getByText('本题完成', { exact: true })).toBeVisible();
  await page.evaluate(() => globalThis.midiFixture.disconnect());
  await expect(page.getByText('已暂停', { exact: true })).toBeVisible();
  await expect(page.locator('.device-pill')).toContainText('屏幕／电脑键盘');
});
