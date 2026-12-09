import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateExercise, generateNear, grade, nextTarget } from '../src/exercises/index.ts';
import { checkFirstSpecies, generateCantus } from '../src/exercises/counterpoint.ts';
import { groupChords } from '../src/exercises/grade.ts';
import { onsetBeats } from '../src/exercises/rhythm.ts';
import { createRandom } from '../src/exercises/random.ts';
import { midi, parsePitch } from '../src/theory/pitch.ts';
import { intervalClassVector } from '../src/theory/post-tonal.ts';

const blueprint = (engine, response, params = {}, task = 'play') => ({
  id: `test.${engine}`,
  titleZh: '测试',
  knowledge: [],
  task,
  stimulus: ['text'],
  response,
  engine,
  params,
  promptZh: '测试 {key}',
  checksZh: ['正确'],
  difficulty: [],
  level: 1,
});
const keys = (...values) => ({
  notes: values.map((value, i) => ({ midi: value, start: i * 400, end: i * 400 + 300 })),
});
const chord = (...values) => values.map((value) => ({ midi: value, start: 0, end: 300 }));
const at = (offset, notes) => notes.map((note) => ({ ...note, start: note.start + offset }));

test('every engine generates reproducible exercises', () => {
  const cases = [
    ['note', 'keyboard-note'],
    ['interval', 'keyboard-note'],
    ['scale', 'keyboard-sequence'],
    ['key', 'keyboard-note'],
    ['chord', 'keyboard-chord'],
    ['roman', 'keyboard-chord'],
    ['progression', 'keyboard-progression'],
    ['degrees', 'keyboard-sequence'],
    ['melody', 'keyboard-sequence'],
    ['rhythm', 'keyboard-rhythm'],
    ['pc-set', 'label'],
    ['twelve-tone', 'keyboard-sequence'],
    ['counterpoint', 'keyboard-sequence'],
  ];
  for (const [engine, response] of cases)
    for (let seed = 0; seed < 30; seed += 1) {
      const item = generateExercise(blueprint(engine, response), seed);
      assert.deepEqual(item, generateExercise(blueprint(engine, response), seed), engine);
      assert.ok(item.difficulty >= 0 && item.difficulty <= 1, engine);
      assert.notEqual(item.answer.kind, 'ungraded', engine);
    }
});

test('unknown or invalid params are rejected', () => {
  assert.throws(
    () => generateExercise(blueprint('interval', 'keyboard-note', { bogus: 1 }), 1),
    /Unknown/,
  );
  assert.throws(
    () => generateExercise(blueprint('chord', 'keyboard-chord', { qualities: ['major-9'] }), 1),
    /qualities/,
  );
  assert.throws(
    () => generateExercise(blueprint('roman', 'keyboard-chord', { numerals: ['ii9'] }), 1),
    /numerals/,
  );
});

test('interval answers: the target key, octave and half-step mistakes', () => {
  const bp = blueprint('interval', 'keyboard-note', {
    qualities: ['M'],
    sizes: [3],
    range: ['C4', 'C4'],
    accidentals: ['natural'],
  });
  const item = generateExercise(bp, 7);
  assert.match(item.promptZh, /^测试/);
  assert.deepEqual(item.answer.pitches.map(midi), [64]);
  assert.equal(grade(item, keys(64)).correct, true);
  assert.equal(grade(item, keys(60, 64)).correct, true, 'playing the given note too is fine');
  const flat = grade(item, keys(63));
  assert.equal(flat.correct, false);
  assert.equal(flat.mistakes[0].kind, 'quality');
  assert.equal(grade(item, keys(76)).mistakes[0].kind, 'octave');
});

test('chord answers check pitch classes and the bass, and name what was played', () => {
  const bp = blueprint('chord', 'keyboard-chord', {
    qualities: ['major'],
    inversions: [1],
    range: ['C3', 'C3'],
    accidentals: ['natural'],
  });
  const item = generateExercise(bp, 3);
  assert.equal(grade(item, { notes: chord(52, 55, 60, 64) }).correct, true, 'doubling is allowed');
  const root = grade(item, { notes: chord(48, 52, 55) });
  assert.equal(root.correct, false);
  assert.ok(root.mistakes.some((m) => m.kind === 'bass'));
  const minor = grade(item, { notes: chord(51, 55, 60) });
  assert.ok(minor.mistakes.some((m) => m.kind === 'chord' && m.detailZh.includes('小三和弦')));
});

test('sequences align expected and played notes', () => {
  const bp = blueprint('scale', 'keyboard-sequence', { types: ['major'], maxAccidentals: 0 });
  const item = generateExercise(bp, 1);
  const scale = item.answer.pitches.map(midi);
  assert.equal(grade(item, keys(...scale)).correct, true);
  assert.equal(grade(item, keys(...scale.map((value) => value + 12))).correct, true, 'any octave');
  const skipped = grade(item, keys(...scale.filter((_, i) => i !== 3)));
  assert.equal(skipped.mistakes.length, 1);
  assert.equal(skipped.mistakes[0].kind, 'missing');
  assert.ok(skipped.score > 0.8 && skipped.score < 1);
});

test('progressions group chords by onset and catch parallel fifths', () => {
  const bp = blueprint('progression', 'keyboard-progression', {
    modes: ['major'],
    maxAccidentals: 0,
    progressions: [['I', 'ii', 'V', 'I']],
    checkVoiceLeading: true,
  });
  const item = generateExercise(bp, 0);
  const good = [
    ...chord(48, 64, 67, 72),
    ...at(1000, chord(50, 65, 69, 74)),
    ...at(2000, chord(43, 62, 67, 71)),
    ...at(3000, chord(48, 64, 67, 72)),
  ];
  assert.equal(groupChords(good).length, 4);
  const result = grade(item, { notes: good });
  assert.equal(result.correct, false, 'C–D with the same voicing moves in parallel fifths');
  assert.ok(result.mistakes.every((m) => m.kind === 'voice-leading'));
  const smooth = [
    ...chord(48, 64, 67, 72),
    ...at(1000, chord(50, 62, 65, 69)),
    ...at(2000, chord(43, 62, 67, 71)),
    ...at(3000, chord(36, 60, 64, 72)),
  ];
  assert.deepEqual(grade(item, { notes: smooth }).mistakes, []);
});

test('rhythm taps are aligned to the first tap and checked within tolerance', () => {
  const bp = blueprint('rhythm', 'keyboard-rhythm', { meters: ['4/4'], values: ['q'] }, 'tap');
  const item = generateExercise(bp, 2);
  const beat = 60000 / item.answer.tempo;
  const taps = (offsets) => ({
    notes: offsets.map((offset) => ({ midi: 60, start: 5000 + offset, end: 5000 + offset + 100 })),
  });
  assert.equal(grade(item, taps([0, beat, 2 * beat, 3 * beat])).correct, true);
  const late = grade(item, taps([0, beat, 2 * beat + 250, 3 * beat]));
  assert.equal(late.mistakes[0].kind, 'timing');
  assert.equal(
    grade(item, taps([0, beat, 2 * beat, 3 * beat, 3.5 * beat])).mistakes.at(-1).kind,
    'extra',
  );
});

test('rhythm features listed in a blueprint always appear', () => {
  const params = {
    meters: ['2/4', '4/4'],
    values: ['q', 'q.', '8', '16'],
    features: ['syncopation', 'ties', 'dots', 'rests'],
    bars: 2,
  };
  for (let seed = 0; seed < 30; seed += 1) {
    const item = generateExercise(blueprint('rhythm', 'keyboard-sequence', params, 'tap'), seed);
    assert.equal(item.features.syncopation, 1);
    assert.equal(item.features.ties, 1);
    assert.ok(item.answer.events.some((event) => event.rest));
    assert.ok(item.answer.events.some((event) => [0.75, 1.5].includes(event.duration)));
  }
});

test('labels accept equivalent spellings', () => {
  const prime = generateExercise(
    blueprint('pc-set', 'label', { cardinalities: [3], ask: 'prime-form' }, 'identify'),
    4,
  );
  const text = prime.answer.accepted[0];
  assert.equal(grade(prime, { label: text }).correct, true);
  assert.equal(
    grade(prime, { label: text.replace('(', '[').replace(')', ']').split('').join(' ') }).correct,
    true,
  );
  assert.equal(grade(prime, { label: '(0)' }).correct, false);
  const choice = generateExercise(
    blueprint(
      'chord',
      'choice',
      { qualities: ['major', 'minor', 'diminished', 'augmented'] },
      'identify',
    ),
    9,
  );
  assert.equal(grade(choice, { choice: choice.answer.correct }).correct, true);
  assert.equal(choice.answer.options.length, 4);
});

test('first species: the book example passes; parallel fifths and dissonance fail', () => {
  const cantus = ['C4', 'D4', 'F4', 'E4', 'D4', 'C4'].map(parsePitch);
  const good = ['G4', 'F4', 'A4', 'G4', 'B4', 'C5'].map((t) => midi(parsePitch(t)));
  assert.deepEqual(checkFirstSpecies(cantus, good, 'above'), []);
  const parallel = ['G4', 'A4', 'A4', 'G4', 'B4', 'C5'].map((t) => midi(parsePitch(t)));
  assert.ok(
    checkFirstSpecies(cantus, parallel, 'above').some((m) => m.detailZh.includes('连续五度')),
  );
  const dissonant = ['G4', 'G4', 'A4', 'G4', 'B4', 'C5'].map((t) => midi(parsePitch(t)));
  assert.ok(
    checkFirstSpecies(cantus, dissonant, 'above').some((m) => m.detailZh.includes('纯四度')),
  );
  // Fux's Dorian cantus with his first-species answer above: C♯ is the raised leading tone.
  const dorian = ['D3', 'F3', 'E3', 'D3', 'G3', 'F3', 'A3', 'G3', 'F3', 'E3', 'D3'].map(parsePitch);
  const fux = ['A3', 'A3', 'G3', 'A3', 'B3', 'C4', 'C4', 'B3', 'D4', 'C#4', 'D4'].map((t) =>
    midi(parsePitch(t)),
  );
  const errors = (line) =>
    checkFirstSpecies(dorian, line, 'above').filter((m) => m.severity !== 'warning');
  assert.deepEqual(errors(fux), []);
  const natural = fux.with(9, midi(parsePitch('C4')));
  assert.ok(errors(natural).some((m) => m.detailZh.includes('导音')));
  const random = createRandom(5);
  for (let i = 0; i < 20; i += 1) {
    const line = generateCantus(
      'dorian',
      { tonic: { letter: 1, alter: 0 }, mode: 'minor' },
      10,
      3,
      random,
    );
    assert.equal(line[0].letter, 1);
    assert.equal(line.at(-1).letter, 1);
    assert.equal(line.at(-2).letter, 2);
  }
});

test('target difficulty picks the closest candidate; the staircase moves 2-down/1-up', () => {
  const bp = {
    ...blueprint('interval', 'keyboard-note', { qualities: ['P', 'M', 'm', 'A', 'd'] }),
    difficulty: ['quality-rarity', 'accidentals'],
  };
  const easy = generateNear(bp, 0, 11);
  const hard = generateNear(bp, 1, 11);
  assert.ok(easy.exercise.difficulty < hard.exercise.difficulty);
  assert.ok(easy.range[0] <= easy.exercise.difficulty && hard.exercise.difficulty <= hard.range[1]);
  let state = { target: 0.5, streak: 0 };
  state = nextTarget(state, true);
  assert.equal(state.target, 0.5);
  state = nextTarget(state, true);
  assert.equal(state.target, 0.6);
  state = nextTarget(state, false);
  assert.equal(state.target, 0.5);
});

// Every option of every engine, in every response form: generation must not throw, and the
// expected answer played back must grade as correct.
const allOptions = {
  note: ['name', 'pc'].map((ask) => ({
    ask,
    range: ['A0', 'C8'],
    accidentals: ['natural', 'sharp', 'flat', 'double-sharp', 'double-flat'],
    clefs: ['treble', 'bass', 'alto', 'tenor'],
    ledgerLines: 6,
  })),
  interval: [
    'build',
    'identify',
    'invert',
    'pitch-intervals',
    'pc-intervals',
    'interval-class',
    'generic',
    'step',
    'consonance',
  ].map((ask) => ({
    qualities: ['P', 'M', 'm', 'A', 'd'],
    sizes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    direction: ['above', 'below'],
    form: ['melodic', 'harmonic'],
    range: ['C2', 'C6'],
    accidentals: ['natural', 'sharp', 'flat'],
    ask,
  })),
  scale: ['scale', 'degree'].map((ask) => ({
    types: [
      'major',
      'natural-minor',
      'harmonic-minor',
      'melodic-minor',
      'ionian',
      'dorian',
      'phrygian',
      'lydian',
      'mixolydian',
      'aeolian',
      'locrian',
      'chromatic',
      'major-pentatonic',
      'minor-pentatonic',
      'blues',
      'whole-tone',
      'octatonic-hw',
      'octatonic-wh',
      'hexatonic',
      'acoustic',
    ],
    maxAccidentals: 7,
    direction: ['ascending', 'descending'],
    ask,
  })),
  'scale-extra': [
    {
      types: ['dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'],
      maxAccidentals: 7,
      ask: 'color',
    },
    {
      types: ['whole-tone', 'octatonic-hw', 'octatonic-wh', 'hexatonic'],
      maxAccidentals: 7,
      ask: 'collection-name',
    },
  ],
  key: ['tonic', 'signature', 'relative', 'parallel', 'tonic-triad'].map((ask) => ({
    modes: ['major', 'minor'],
    maxAccidentals: 7,
    ask,
  })),
  chord: ['build', 'quality', 'symbol', 'figures'].map((ask) => ({
    ask,
    qualities: [
      'major',
      'minor',
      'diminished',
      'augmented',
      'dominant-7',
      'major-7',
      'minor-7',
      'half-diminished-7',
      'diminished-7',
      'minor-major-7',
      'augmented-major-7',
    ],
    inversions: [0, 1, 2, 3],
    range: ['C2', 'C5'],
    accidentals: ['natural', 'sharp', 'flat'],
  })),
  roman: [
    {
      modes: ['major', 'minor'],
      maxAccidentals: 7,
      numerals: [
        'I',
        'ii',
        'iii',
        'IV',
        'V',
        'vi',
        'viio',
        'V7',
        'ii7',
        'viio7',
        'viiø7',
        'I6',
        'V65',
        'V43',
        'V42',
        'V64',
        'V7/V',
        'viio7/V',
        'V65/ii',
        'bII6',
        'N6',
        'It+6',
        'Fr+6',
        'Ger+6',
        'CTo7',
        'bVI',
        'bIII',
        'bVII',
        'iv',
        'iio',
        'IV7',
        'VII7',
        'III+',
      ],
    },
  ],
  progression: [
    {
      modes: ['major'],
      maxAccidentals: 7,
      progressions: [
        ['I', 'IV', 'V', 'I'],
        ['I', 'V6', 'I'],
        ['I', 'ii6', 'V7', 'I'],
      ],
      sopranos: [
        ['1', '1', '7', '1'],
        ['3', '2', '1'],
        ['3', '4', '4', '3'],
      ],
      labels: ['PAC', 'IAC', 'PD'],
    },
    {
      labels: ['plagal', 'minor', 'long', 'blues'],

      modes: ['major', 'minor'],
      maxAccidentals: 7,
      progressions: [
        ['I', 'IV', 'V', 'I'],
        ['i', 'iv', 'V7', 'i'],
        ['I', 'vi', 'ii65', 'V7', 'I'],
        ['I7', 'IV7', 'I7', 'V7', 'IV7', 'I7'],
      ],
      style: 'classical',
    },
    {
      progressions: [['I7', 'IV7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7']],
      style: 'blues',
      maxAccidentals: 7,
    },
  ],
  degrees: [
    {
      modes: ['major', 'minor'],
      maxAccidentals: 7,
      patterns: [
        ['1', '7', '1'],
        ['5', '#4', '5'],
        ['b6', '5', '4', '3'],
        ['1', '#7', '1'],
      ],
      register: 'bass',
    },
  ],
  melody: [
    {
      rhythm: ['whole', 'quarter', 'eighth', 'mixed'],
      range: ['five', 'octave'],
      interval: ['step', 'third', 'fifth'],
    },
  ],
  rhythm: [
    {
      meters: ['2/4', '3/4', '4/4', '6/8', '9/8', '12/8', '5/8', '7/8', '3/8', '2/2'],
      values: ['w', 'h', 'q', '8', '16', 'h.', 'q.', '8.'],
      features: ['rests', 'ties', 'dots', 'syncopation', 'triplets', 'swing'],
      bars: 4,
    },
    { meters: ['4/4'], values: ['q', '8'], features: ['swing'], bars: 2 },
    {
      meters: ['3/4'],
      patterns: [
        ['h', 'h', 'h'],
        ['q', 'r8', '8', 'q', 'h.'],
      ],
    },
    { meters: ['3/4', '6/8'], values: ['q', '8'], ask: 'meter' },
  ],
  'pc-set': [
    'normal-order',
    'prime-form',
    'interval-class-vector',
    'transpose',
    'invert',
    'same-class',
    'set-class-member',
    'from-icv',
    'complement',
    'relation',
  ].map((ask) => ({ cardinalities: [2, 3, 4, 5, 6, 7, 8, 9], ask })),
  'twelve-tone': ['play-form', 'identify-form', 'convert-label'].flatMap((ask) =>
    ['fixed', 'first-pc'].map((labeling) => ({ forms: ['P', 'I', 'R', 'RI'], ask, labeling })),
  ),
  counterpoint: [
    {
      species: [1],
      voice: ['above', 'below'],
      modes: ['major', 'minor', 'dorian', 'phrygian', 'mixolydian', 'aeolian'],
    },
  ],
};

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
      const k = answer.pitches.map(midi);
      if (answer.match === 'any') return { notes: press([k[0]], 0) };
      return {
        notes: answer.order === 'set' ? press(k, 0) : k.flatMap((x, i) => press([x], i * 500)),
      };
    }
    case 'chords':
      return { notes: answer.chords.flatMap((c, i) => press(c.pitches.map(midi), i * 1000)) };
    case 'rhythm': {
      const beat = 60000 / answer.tempo;
      return {
        notes: onsetBeats(answer.events, answer.swing).flatMap((o) => press([60], o * beat)),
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

test('all engine options generate exercises whose expected answer grades as correct', () => {
  const responses = [
    'keyboard-note',
    'keyboard-sequence',
    'keyboard-chord',
    'keyboard-progression',
    'keyboard-rhythm',
    'choice',
    'label',
  ];
  for (const [group, paramSets] of Object.entries(allOptions))
    for (const params of paramSets)
      for (const response of responses)
        for (const task of ['play', 'identify'])
          for (let seed = 0; seed < 10; seed += 1) {
            const engine = group.replace(/-extra$/, '');
            const item = generateExercise(blueprint(engine, response, params, task), seed);
            const ideal = idealResponse(item.answer);
            if (!ideal) continue;
            const errors = grade(item, ideal).mistakes.filter((m) => m.severity !== 'warning');
            assert.deepEqual(errors, [], `${engine} ${response} ${task} seed ${seed}`);
          }
});
