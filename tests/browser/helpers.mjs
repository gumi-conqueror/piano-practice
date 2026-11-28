import { expect } from '@playwright/test';

export const keys = { C4: 'a', D4: 's', E4: 'd', F4: 'f', G4: 'g', A4: 'h', B4: 'j', C5: 'k' };

export async function scoreNotes(page) {
  const label = await page.getByRole('img', { name: /^乐谱：/ }).getAttribute('aria-label');
  expect(label).toBeTruthy();
  return label.replace('乐谱：', '').split('、');
}

/** Freezes page time so tests advance timers and `performance.now()` explicitly. */
export async function freezeClock(page) {
  await page.clock.install({ time: new Date('2026-11-28T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-11-28T00:00:01Z'));
}

export async function choose(page, label, value) {
  await page.getByLabel(label, { exact: true }).selectOption(value);
}
