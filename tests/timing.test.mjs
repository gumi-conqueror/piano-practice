import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeTiming } from '../src/practice/timing.ts';
import { defaultSettings, parseSettings } from '../src/practice/music.ts';

const targets = [
  { midi: 60, key: 'c/4', startBeat: 0, beats: 1, duration: 'q' },
  { midi: 62, key: 'd/4', startBeat: 1, beats: 1, duration: 'q' },
  { midi: 64, key: 'e/4', startBeat: 2, beats: 2, duration: 'h' },
];
const played = [
  {
    key: 'wrong',
    midi: 61,
    velocity: 90,
    startedAt: 100,
    endedAt: 200,
    verdict: 'wrong',
    targetIndex: null,
  },
  {
    key: 'one',
    midi: 60,
    velocity: 90,
    startedAt: 1000,
    endedAt: 1500,
    verdict: 'correct',
    targetIndex: 0,
  },
  {
    key: 'two',
    midi: 62,
    velocity: 90,
    startedAt: 1500,
    endedAt: 2100,
    verdict: 'correct',
    targetIndex: 1,
  },
  {
    key: 'three',
    midi: 64,
    velocity: 90,
    startedAt: 2250,
    endedAt: 2800,
    verdict: 'correct',
    targetIndex: 2,
  },
];
const settings = {
  ...defaultSettings,
  checkOnsets: true,
  checkDurations: true,
  timingToleranceMs: 100,
};

test('timing uses the first matched note as anchor and measures independent dimensions', () => {
  const before = structuredClone(played);
  const result = analyzeTiming({ tempo: 120, targets, played, settings });
  assert.equal(result.anchorAt, 1000);
  assert.deepEqual(result.notes[0].onset, { kind: 'unassessed', reason: 'anchor' });
  assert.deepEqual(result.notes[0].duration, {
    kind: 'measured',
    deltaMs: 0,
    withinTolerance: true,
  });
  assert.deepEqual(result.notes[1].onset, { kind: 'measured', deltaMs: 0, withinTolerance: true });
  assert.deepEqual(result.notes[1].duration, {
    kind: 'measured',
    deltaMs: 100,
    withinTolerance: true,
  });
  assert.deepEqual(result.notes[2].onset, {
    kind: 'measured',
    deltaMs: 250,
    withinTolerance: false,
  });
  assert.deepEqual(result.notes[2].duration, {
    kind: 'measured',
    deltaMs: -450,
    withinTolerance: false,
  });
  assert.deepEqual(played, before);
  const later = played.map((note) => ({
    ...note,
    startedAt: note.startedAt + 10000,
    endedAt: note.endedAt + 10000,
  }));
  assert.deepEqual(
    analyzeTiming({ tempo: 120, targets, played: later, settings }).notes,
    result.notes,
  );
});

test('tolerance boundaries include both endpoints and preserve sub-millisecond differences', () => {
  for (const [delta, within] of [
    [-100, true],
    [100, true],
    [-100.01, false],
    [100.01, false],
  ]) {
    const input = [played[1], { ...played[2], startedAt: 1500 + delta, endedAt: 2000 + delta }];
    const check = analyzeTiming({ tempo: 120, targets, played: input, settings }).notes[1];
    assert.equal(check.onset.withinTolerance, within);
    assert.ok(Math.abs(check.duration.deltaMs) < 1e-9);
  }
});

test('disabled, missing and unreleased measurements stay unassessed', () => {
  const incomplete = [{ ...played[1], endedAt: null }];
  const result = analyzeTiming({ tempo: 120, targets, played: incomplete, settings });
  assert.deepEqual(result.notes[0].duration, { kind: 'unassessed', reason: 'unreleased' });
  assert.deepEqual(result.notes[1].onset, { kind: 'unassessed', reason: 'unplayed' });
  assert.deepEqual(result.notes[1].duration, { kind: 'unassessed', reason: 'unplayed' });
  const off = analyzeTiming({ tempo: 120, targets, played, settings: defaultSettings });
  assert.ok(
    off.notes.every(
      (note) => note.onset.reason === 'disabled' && note.duration.reason === 'disabled',
    ),
  );
  const ignored = analyzeTiming({
    tempo: 120,
    targets,
    played: played.map((note) => ({ ...note, verdict: 'ignored' })),
    settings,
  });
  assert.equal(ignored.anchorAt, null);
  assert.ok(ignored.notes.every((note) => note.onset.reason === 'unplayed'));
});

test('each timing switch is independent and target tempo changes the measured reference', () => {
  const durations = analyzeTiming({
    tempo: 60,
    targets,
    played,
    settings: { ...settings, checkOnsets: false },
  });
  assert.equal(durations.notes[1].onset.reason, 'disabled');
  assert.equal(durations.notes[1].duration.deltaMs, -400);
  const onsets = analyzeTiming({
    tempo: 120,
    targets,
    played,
    settings: { ...settings, checkDurations: false },
  });
  assert.equal(onsets.notes[2].onset.deltaMs, 250);
  assert.equal(onsets.notes[2].duration.reason, 'disabled');
});

test('legacy settings migrate without enabling timing analysis and invalid settings are rejected', () => {
  const legacy = { ...defaultSettings };
  delete legacy.checkOnsets;
  delete legacy.checkDurations;
  delete legacy.timingToleranceMs;
  assert.deepEqual(parseSettings(legacy), defaultSettings);
  for (const invalid of [
    { checkOnsets: null },
    { checkDurations: 1 },
    { timingToleranceMs: -1 },
    { timingToleranceMs: 100.1 },
  ]) {
    assert.equal(parseSettings({ ...defaultSettings, ...invalid }), null);
  }
});
