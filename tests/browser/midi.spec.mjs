import { expect, test } from '@playwright/test';
import { installMidiSource } from '../fixtures/midi-source.mjs';
import { scoreNotes } from './helpers.mjs';

const midiNumbers = { C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71, C5: 72 };

for (const backend of ['browser', 'native']) {
  test(`${backend}: MIDI answers questions and unplugging releases held keys`, async ({ page }) => {
    await installMidiSource(page, backend);
    await page.goto('/');
    await page.getByRole('button', { name: '查找设备' }).click();
    await expect(page.getByLabel('MIDI', { exact: true })).toHaveValue('fixture');
    await page.getByRole('checkbox', { name: '答对后自动下一题' }).uncheck();
    await page.getByRole('button', { name: '开始练习' }).click();

    for (const note of await scoreNotes(page)) {
      const midi = midiNumbers[note];
      await page.evaluate((midi) => globalThis.midiSource.send([0x90, midi, 80]), midi);
      // Note On with velocity 0 is a release.
      await page.evaluate((midi) => globalThis.midiSource.send([0x90, midi, 0]), midi);
    }
    await expect(page.getByRole('status')).toHaveText(/一次弹对！/);

    await page.getByRole('button', { name: '下一题' }).click();
    await page.evaluate(() => globalThis.midiSource.send([0x90, 72, 80]));
    await expect(page.getByText('正在按：C5')).toBeVisible();
    await page.evaluate(() => globalThis.midiSource.unplug());
    await expect(page.getByRole('alert')).toHaveText('MIDI 设备已断开。', { timeout: 5000 });
    await expect(page.getByText('正在按：')).toHaveCount(0);
    await expect(page.getByLabel('MIDI', { exact: true })).toHaveValue('');
  });
}
