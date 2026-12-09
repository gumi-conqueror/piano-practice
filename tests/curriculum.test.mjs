import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readPart } from '../src/exercises/curriculum.ts';
import { generateExercise, grade } from '../src/exercises/index.ts';
import { onsetBeats } from '../src/exercises/rhythm.ts';
import { midi } from '../src/theory/pitch.ts';
import { formatPcs, intervalClassVector, parsePcs, primeForm } from '../src/theory/post-tonal.ts';

const folder = new URL('../curriculum/omt/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(name, folder), 'utf8'));
const book = load('book.json');
const parts = book.parts.map((part) => readPart(load(`${part.id}.json`)));
const chapters = parts.flatMap((part) => part.chapters);
const knowledge = chapters.flatMap((chapter) => chapter.knowledge);
const blueprints = chapters.flatMap((chapter) => chapter.exercises);

/** The response a perfect learner would give, built from the expected answer. */
/** Some set of `size` pitch classes with the given interval-class vector. */
function setWithVector(icv, size) {
  for (let mask = 0; mask < 4096; mask += 1) {
    const pcs = [...Array(12).keys()].filter((pc) => mask & (1 << pc));
    if (pcs.length === size && intervalClassVector(pcs).join('') === icv.join('')) return pcs;
  }
  throw new Error('no set with that vector');
}

function idealResponse(answer) {
  const press = (values, start) =>
    values.map((value) => ({ midi: value, start, end: start + 300 }));
  switch (answer.kind) {
    case 'notes': {
      const keys = answer.pitches.map(midi);
      if (answer.match === 'any') return { notes: press([keys[0]], 0) };
      return {
        notes:
          answer.order === 'set' ? press(keys, 0) : keys.flatMap((key, i) => press([key], i * 500)),
      };
    }
    case 'chords':
      return {
        notes: answer.chords.flatMap((chord, i) => press(chord.pitches.map(midi), i * 1000)),
      };
    case 'rhythm': {
      const beat = 60000 / answer.tempo;
      return {
        notes: onsetBeats(answer.events, answer.swing).flatMap((onset) =>
          press([60], onset * beat),
        ),
      };
    }
    case 'set-class': {
      const pcs = answer.prime ?? setWithVector(answer.icv, answer.size);
      const shift = (answer.bass ?? pcs[0]) - pcs[0];
      return {
        notes: press(
          pcs.map((pc, i) => 48 + ((pc + shift + 12) % 12) + (i === 0 ? 0 : 12)),
          0,
        ),
      };
    }
    case 'choice':
      return { choice: answer.correct };
    case 'label':
      return { label: answer.accepted[0] };
    default:
      return null;
  }
}

test('part files are valid; ids are unique and every reference resolves', () => {
  assert.equal(parts.length, book.parts.length);
  const ids = [
    ...chapters.map((c) => c.id),
    ...knowledge.map((k) => k.id),
    ...blueprints.map((b) => b.id),
  ];
  const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(duplicates, []);
  const chapterIds = new Set(chapters.map((c) => c.id));
  const knowledgeIds = new Set(knowledge.map((k) => k.id));
  for (const chapter of chapters) {
    assert.equal(chapter.url, `https://viva.pressbooks.pub/openmusictheory/chapter/${chapter.id}/`);
    for (const item of [...chapter.knowledge, ...chapter.exercises])
      assert.ok(item.id.startsWith(`${chapter.id}.`), item.id);
    for (const exercise of chapter.exercises)
      for (const ref of exercise.knowledge)
        assert.ok(knowledgeIds.has(ref), `${exercise.id} → ${ref}`);
  }
  for (const point of knowledge)
    for (const ref of point.requires ?? [])
      assert.ok(knowledgeIds.has(ref) || chapterIds.has(ref), `${point.id} requires ${ref}`);
});

test('every engine blueprint generates complete, self-consistent exercises', () => {
  const engineBlueprints = blueprints.filter((bp) => bp.engine);
  assert.ok(engineBlueprints.length > 0);
  for (const blueprint of engineBlueprints)
    for (let seed = 0; seed < 6; seed += 1) {
      const where = `${blueprint.id} seed ${seed}`;
      const exercise = generateExercise(blueprint, seed);
      assert.doesNotMatch(
        exercise.promptZh,
        /\{[A-Za-z][A-Za-z0-9]*\}/,
        `${where}: unfilled placeholder`,
      );
      assert.doesNotMatch(
        exercise.promptZh,
        /(大调|小调|调式)\s*(大调|小调|调式)/,
        `${where}: doubled mode`,
      );
      assert.ok(
        !exercise.promptZh.includes('{}') && [...exercise.promptZh].every((ch) => ch >= ' '),
        `${where}: broken prompt text`,
      );
      for (const factor of blueprint.difficulty)
        assert.ok(factor in exercise.features, `${where}: unknown difficulty factor ${factor}`);
      const response = idealResponse(exercise.answer);
      if (!response) continue;
      const result = grade(exercise, response);
      const errors = result.mistakes.filter(
        (m) => m.severity !== 'warning' && m.kind !== 'voice-leading',
      );
      assert.deepEqual(errors, [], `${where}: the expected answer must grade as correct`);
    }
});

test('the set-class table agrees with the prime-form and vector algorithms', () => {
  const table = load('set-classes.json').classes;
  assert.equal(table.length, 208);
  for (const row of table) {
    const pcs = parsePcs(`(${row.prime})`);
    assert.equal(formatPcs(primeForm(pcs), '()'), `(${row.prime})`, row.forte);
    assert.equal(intervalClassVector(pcs).join(''), row.icv, row.forte);
  }
});
