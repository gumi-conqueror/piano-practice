import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultSettings, generateQuestion, parseSettings } from '../src/practice/music.ts';
import { analyzeTiming, applyNote, createAttempt, wrongCount } from '../src/practice/attempt.ts';
import { decodeMidi } from '../src/input/midi.ts';

// Four quarter notes at 60 BPM, so one beat is exactly 1000 ms.
const question = {
  tempo: 60,
  notes: [60, 60, 64, 67].map((midi, index) => ({ midi, start: index, beats: 1 })),
};
const on = (midi, at, key = `k${midi}`) => ({ key, midi, on: true, at });
const off = (midi, at, key = `k${midi}`) => ({ key, midi, on: false, at });
const play = (attempt, ...events) => events.reduce(applyNote, attempt);

test('questions are reproducible, fill one bar and respect range and interval', () => {
  const scales = { five: [60, 62, 64, 65, 67], octave: [60, 62, 64, 65, 67, 69, 71, 72] };
  const limits = { step: 1, third: 2, fifth: 4 };
  for (const rhythm of ['whole', 'quarter', 'eighth', 'mixed'])
    for (const range of ['five', 'octave'])
      for (const interval of ['step', 'third', 'fifth']) {
        const settings = { ...defaultSettings, rhythm, range, interval };
        for (let seed = 0; seed < 100; seed += 1) {
          const result = generateQuestion(settings, seed * 2654435761);
          assert.deepEqual(result, generateQuestion(settings, seed * 2654435761));
          assert.equal(
            result.notes.reduce((beats, note) => beats + note.beats, 0),
            4,
          );
          const degrees = result.notes.map((note) => scales[range].indexOf(note.midi));
          assert.ok(degrees.every((degree) => degree >= 0));
          for (let index = 1; index < degrees.length; index += 1)
            assert.ok(Math.abs(degrees[index] - degrees[index - 1]) <= limits[interval]);
        }
      }
});

test('mixed rhythm uses several templates', () => {
  const shapes = new Set();
  for (let seed = 0; seed < 50; seed += 1)
    shapes.add(
      generateQuestion({ ...defaultSettings, rhythm: 'mixed' }, seed)
        .notes.map((note) => note.beats)
        .join(),
    );
  assert.ok(shapes.size >= 4);
});

test('saved settings keep valid fields and fall back per field', () => {
  assert.deepEqual(parseSettings(null), defaultSettings);
  assert.deepEqual(parseSettings({ mode: 'listen', tempo: 300, timing: 'exact', monitor: true }), {
    ...defaultSettings,
    mode: 'listen',
    monitor: true,
  });
});

test('a wrong note keeps the target; a repeated note needs a new press', () => {
  let attempt = play(createAttempt(question), on(72, 0), off(72, 50));
  assert.equal(attempt.cursor, 0);
  assert.equal(wrongCount(attempt), 1);
  attempt = play(attempt, on(60, 100), on(60, 110));
  assert.equal(attempt.cursor, 1, 'a held key cannot answer twice');
  attempt = play(attempt, off(60, 200), on(60, 300));
  assert.equal(attempt.cursor, 2);
});

test('completion waits for every key, including extra notes, to be released', () => {
  const single = { ...question, notes: [question.notes[0]] };
  let attempt = play(createAttempt(single), on(60, 0), on(64, 10));
  attempt = play(attempt, off(60, 500));
  assert.equal(attempt.completedAt, null);
  attempt = play(attempt, off(64, 600));
  assert.equal(attempt.completedAt, 600);
  assert.equal(wrongCount(attempt), 1);
  assert.equal(play(attempt, on(67, 700)), attempt, 'a completed attempt ignores input');
});

test('releases of keys pressed before the attempt are ignored', () => {
  const attempt = play(createAttempt(question), off(60, 10));
  assert.deepEqual(attempt.notes, []);
});

test('timing is measured from the first note at the question tempo', () => {
  const attempt = play(
    createAttempt(question),
    on(60, 5000),
    off(60, 5950),
    on(60, 6100),
    off(60, 6700),
    on(64, 7300),
    off(64, 8200),
    on(67, 8000, 'other'),
    off(67, 9000, 'other'),
  );
  const loose = analyzeTiming(attempt, 200);
  assert.equal(loose.anchor, 5000);
  assert.deepEqual(
    loose.notes.map((note) => note && [note.onset, note.duration, note.ok]),
    [
      [0, -50, true],
      [100, -400, false],
      [300, -100, false],
      [0, 0, true],
    ],
  );
  assert.equal(loose.ok, false);
  assert.equal(analyzeTiming(attempt, 400).ok, true, 'tolerance bounds are inclusive');
});

test('unmatched or still-held notes fail the timing check', () => {
  const partial = play(createAttempt(question), on(60, 0), off(60, 1000), on(60, 1000));
  const timing = analyzeTiming(partial, 200);
  assert.equal(timing.notes[1].duration, null);
  assert.equal(timing.notes[2], null);
  assert.equal(timing.ok, false);
});

test('MIDI note messages decode; velocity 0 releases; other messages are ignored', () => {
  assert.deepEqual(decodeMidi([0x93, 60, 90], 5), { key: 'midi:3:60', midi: 60, on: true, at: 5 });
  assert.equal(decodeMidi(new Uint8Array([0x90, 60, 0]), 5)?.on, false);
  assert.equal(decodeMidi([0x80, 60, 64], 5)?.on, false);
  for (const message of [[0x90], [0x90, 60], [0x90, 60, 128], [0xb0, 64, 127], [0xf0, 1, 2]])
    assert.equal(decodeMidi(message, 0), null);
});
