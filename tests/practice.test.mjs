import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultSettings, generateQuestion, parseSettings } from '../src/practice/music.ts';
import {
  applyNote,
  createAttempt,
  endAttempt,
  heldKeys,
  mayAdvance,
  wrongCount,
} from '../src/practice/attempt.ts';
import { decodeMidi, parseNativeMidi, parsePorts } from '../src/platform/input/midi.ts';
import { parseHistory, saveSession } from '../src/practice/storage.ts';

const question = {
  id: 'fixture',
  seed: 1,
  generatorVersion: 1,
  tempo: 80,
  notes: [60, 60, 64, 67].map((midi, index) => ({
    midi,
    key: 'c/4',
    startBeat: index,
    beats: 1,
    duration: 'q',
  })),
};
const input = (midi, kind, at, source = 'keyboard') => ({
  midi,
  kind,
  at,
  key: `${source}:${midi}`,
  velocity: kind === 'on' ? 100 : 0,
});

test('seeded questions reproduce and obey pitch and bar constraints', () => {
  for (const pattern of ['single', 'four', 'eight', 'mixed']) {
    for (const range of ['five', 'octave']) {
      const settings = { ...defaultSettings, pattern, range };
      for (let seed = 0; seed < 200; seed += 1) {
        const result = generateQuestion(settings, seed * 1234567);
        assert.deepEqual(result, generateQuestion(settings, seed * 1234567));
        assert.equal(
          result.notes.reduce((beats, note) => beats + note.beats, 0),
          4,
        );
        for (const note of result.notes) {
          assert.ok(
            [60, 62, 64, 65, 67, ...(range === 'octave' ? [69, 71, 72] : [])].includes(note.midi),
          );
          assert.ok(note.startBeat >= 0 && note.startBeat + note.beats <= 4);
        }
      }
    }
  }
});

test('mixed templates vary durations while existing v1 seeds remain unchanged', () => {
  for (const [pattern, pitches] of [
    ['single', [62]],
    ['four', [62, 60, 60, 64]],
    ['eight', [62, 60, 60, 64, 60, 60, 60, 60]],
  ]) {
    const result = generateQuestion({ ...defaultSettings, pattern }, 88);
    assert.equal(result.generatorVersion, 1);
    assert.deepEqual(
      result.notes.map((note) => note.midi),
      pitches,
    );
  }
  const rhythms = new Set();
  for (let seed = 0; seed < 100; seed += 1) {
    const result = generateQuestion({ ...defaultSettings, pattern: 'mixed' }, seed);
    assert.equal(result.generatorVersion, 2);
    assert.ok(result.notes.length >= 3 && result.notes.length <= 6);
    assert.ok(new Set(result.notes.map((note) => note.beats)).size > 1);
    let end = 0;
    for (const note of result.notes) {
      assert.equal(note.startBeat, end);
      assert.equal({ h: 2, q: 1, 8: 0.5 }[note.duration], note.beats);
      end += note.beats;
    }
    assert.equal(end, 4);
    rhythms.add(result.notes.map((note) => note.beats).join(','));
  }
  assert.equal(rhythms.size, 5);
});

test('settings and seed validation reject corrupt persistence and impossible choices', () => {
  assert.deepEqual(parseSettings(defaultSettings), defaultSettings);
  for (const value of [
    null,
    [],
    { ...defaultSettings, tempo: NaN },
    { ...defaultSettings, range: 'all' },
    { ...defaultSettings, feedbackMs: -1 },
    { ...defaultSettings, autoNext: 'true' },
    { ...defaultSettings, maxInterval: 'octave' },
    { ...defaultSettings, maxInterval: null },
  ])
    assert.equal(parseSettings(value), null);
  assert.throws(() => generateQuestion(defaultSettings, -1), /seed/);
});

test('interval choices bound every adjacent pair and retain legacy settings', () => {
  const legacy = { ...defaultSettings };
  delete legacy.maxInterval;
  assert.deepEqual(parseSettings(legacy), defaultSettings);
  const scale = [60, 62, 64, 65, 67, 69, 71, 72];
  for (const [maxInterval, limit] of [
    ['step', 1],
    ['third', 2],
    ['fifth', 4],
  ]) {
    let largest = 0;
    for (const range of ['five', 'octave']) {
      for (const pattern of ['single', 'four', 'eight', 'mixed']) {
        const settings = { ...defaultSettings, range, pattern, maxInterval };
        for (let seed = 0; seed < 100; seed += 1) {
          const question = generateQuestion(settings, seed * 1234567);
          assert.deepEqual(question, generateQuestion(settings, seed * 1234567));
          assert.equal(
            question.generatorVersion,
            maxInterval === 'third' ? (pattern === 'mixed' ? 2 : 1) : 3,
          );
          if (maxInterval !== 'third') assert.ok(question.id.endsWith(`-${maxInterval}`));
          for (const [index, note] of question.notes.entries()) {
            assert.ok(scale.includes(note.midi));
            assert.ok(note.midi <= (range === 'five' ? 67 : 72));
            if (index === 0) continue;
            const distance = Math.abs(
              scale.indexOf(note.midi) - scale.indexOf(question.notes[index - 1].midi),
            );
            assert.ok(distance <= limit);
            largest = Math.max(largest, distance);
          }
        }
      }
    }
    assert.equal(largest, limit, 'Each setting must permit its full interval range');
  }
  assert.notEqual(
    generateQuestion({ ...defaultSettings, maxInterval: 'step' }, 88).id,
    generateQuestion({ ...defaultSettings, maxInterval: 'fifth' }, 88).id,
  );
});

test('wrong octave and wrong notes retain the target; duplicate presses cannot consume repeated notes', () => {
  let attempt = createAttempt(question, 0);
  attempt = applyNote(attempt, input(72, 'on', 10), true);
  assert.equal(attempt.cursor, 0);
  attempt = applyNote(attempt, input(72, 'off', 20), true);
  attempt = applyNote(attempt, input(60, 'on', 30), true);
  attempt = applyNote(attempt, input(60, 'on', 31), true);
  assert.equal(attempt.cursor, 1);
  attempt = applyNote(attempt, input(60, 'off', 40), true);
  attempt = applyNote(attempt, input(60, 'on', 50), true);
  assert.equal(attempt.cursor, 2);
  assert.equal(wrongCount(attempt), 1);
});

test('completion waits for release and counts extra chord notes', () => {
  const single = { ...question, notes: [question.notes[0]] };
  let attempt = createAttempt(single, 0);
  attempt = applyNote(attempt, input(60, 'on', 1), true);
  assert.equal(attempt.status, 'active');
  assert.equal(mayAdvance(attempt, 9999, 500), false);
  attempt = applyNote(attempt, input(61, 'on', 2), true);
  attempt = applyNote(attempt, input(60, 'off', 100), true);
  assert.equal(attempt.status, 'active');
  attempt = applyNote(attempt, input(61, 'off', 200), true);
  assert.equal(attempt.status, 'complete');
  assert.equal(wrongCount(attempt), 1);
  assert.equal(mayAdvance(attempt, 699, 500), false);
  assert.equal(mayAdvance(attempt, 700, 500), true);
  attempt = applyNote(attempt, input(64, 'on', 701), false);
  assert.equal(mayAdvance(attempt, 900, 500), false);
  attempt = applyNote(attempt, input(64, 'off', 950), false);
  assert.equal(mayAdvance(attempt, 950, 500), true);
});

test('demonstration input stays ungraded and source-specific releases do not cancel other keys', () => {
  let attempt = createAttempt(question, 0);
  attempt = applyNote(attempt, input(60, 'on', 10, 'midi:a'), false);
  attempt = applyNote(attempt, input(60, 'on', 11, 'midi:b'), false);
  attempt = applyNote(attempt, input(60, 'off', 20, 'midi:a'), true);
  assert.equal(heldKeys(attempt).length, 1);
  assert.equal(attempt.cursor, 0);
  assert.equal(wrongCount(attempt), 0);
  assert.equal(endAttempt(attempt, 'interrupted', 30).status, 'interrupted');
});

test('MIDI normalizes zero velocity and rejects malformed and non-note messages', () => {
  assert.equal(decodeMidi([0x93, 60, 90], 'device', 10)?.key, 'device:3:60');
  assert.equal(decodeMidi([0x90, 60, 0], 'device', 10)?.kind, 'off');
  for (const packet of [
    [0x90],
    [0x90, 60],
    [0x90, 60, 128],
    [0xb0, 64, 127],
    [0xf0, 1, 2],
    [0x90, -1, 60],
  ])
    assert.equal(decodeMidi(packet, 'device', 0), null);
  assert.equal(parseNativeMidi({ port: 'x', connection: 'active', data: [144, '60', 1] }), null);
  assert.equal(parseNativeMidi({ port: 'x', data: [144, 60, 1] }), null);
  const native = parseNativeMidi({ port: 'x', connection: 'active', data: [0x93, 60, 90] });
  assert.ok(native);
  assert.equal(native.connection, 'active');
  assert.deepEqual(
    decodeMidi(native.data, 'device', 10),
    decodeMidi(new Uint8Array([0x93, 60, 90]), 'device', 10),
  );
  assert.throws(() => parsePorts([{ id: 1, name: 'broken' }]), /Invalid/);
});

test('history validation drops invalid entries and write failure is propagated', () => {
  const summary = {
    id: 'session',
    date: '2026-11-16T00:00:00Z',
    mode: 'read',
    completed: 2,
    firstTry: 1,
    skipped: 0,
    wrong: 1,
    seconds: 12,
  };
  assert.deepEqual(parseHistory([null, { ...summary, firstTry: 4 }, summary]), [summary]);
  assert.throws(
    () =>
      saveSession(
        {
          setItem() {
            throw new Error('quota');
          },
        },
        { version: 1, summary, settings: defaultSettings, attempts: [] },
        [],
      ),
    /quota/,
  );
});
