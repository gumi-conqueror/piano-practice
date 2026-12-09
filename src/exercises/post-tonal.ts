import { pitchName, spellMidi } from '../theory/pitch.ts';
import {
  formatPcs,
  pcSet,
  intervalClassVector,
  invertPcs,
  isRow,
  normalOrder,
  primeForm,
  rowForm,
  rowLabels,
  symmetry,
  transposePcs,
  type RowForm,
} from '../theory/post-tonal.ts';
import { shuffle } from './random.ts';
import { choice, clamp01, name, type Engine } from './shared.ts';
import type { Answer } from './types.ts';

const pitchesOf = (pcs: readonly number[]) => pcs.map((pc) => spellMidi(60 + pc));

export const pcSetEngine: Engine = (params, blueprint, random) => {
  const cardinalities = params.ints('cardinalities', 2, 9, [3]);
  const ask = params.one(
    'ask',
    [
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
    ] as const,
    'prime-form',
  );
  params.finish();
  const size = random.pick(cardinalities);
  const randomSet = () =>
    shuffle(
      Array.from({ length: 12 }, (_, i) => i),
      random,
    )
      .slice(0, size)
      .sort((a, b) => a - b);
  const pcs = randomSet();
  const n = random.int(1, 11);
  const prime = primeForm(pcs);
  const vector = intervalClassVector(pcs);
  const bass = random.pick(pcs);
  // Registers are scattered so the learner has to reduce pitches to pitch classes.
  const scattered = shuffle(pcs, random).map((pc) => spellMidi(48 + pc + 12 * random.int(0, 2)));
  const values: Record<string, string> = {
    set: formatPcs(pcs, '{}'),
    pcs: formatPcs(pcs, '{}'),
    pitches: scattered.map((pitch) => name(pitch)).join('、'),
    notes: pitchesOf(pcs)
      .map((pitch) => pitchName(pitch, true))
      .join(' '),
    n: String(n),
    // The book writes inversion as In (e.g. I8: each x becomes 8 − x).
    operation: ask === 'invert' ? `I${n}` : `T${n}`,
    primeForm: formatPcs(prime, '()'),
    icv: `<${vector.join('')}>`,
    note: pitchName(spellMidi(60 + bass), true),
    size: String(size),
    hexachord: formatPcs(pcs, '{}'),
  };
  const keyboard = blueprint.response.startsWith('keyboard');
  const differentClass = () => {
    for (;;) {
      const other = randomSet();
      if (primeForm(other).join() !== prime.join()) return other;
    }
  };
  let answer: Answer;
  if (ask === 'complement') {
    const rest = Array.from({ length: 12 }, (_, i) => i).filter((pc) => !pcs.includes(pc));
    answer = keyboard
      ? { kind: 'notes', pitches: pitchesOf(rest), octave: 'class', order: 'set' }
      : { kind: 'label', accepted: [formatPcs(rest)], format: 'pcs-set' };
  } else if (ask === 'relation') {
    // B is Tn or In of A; symmetric sets can relate in more than one way, so accept them all.
    const b = normalOrder(random.next() < 0.5 ? transposePcs(pcs, n) : invertPcs(pcs, n));
    const same = (other: number[]) => pcSet(other).join() === pcSet(b).join();
    const labels = Array.from({ length: 12 }, (_, k) => k).flatMap((k) => [
      ...(same(transposePcs(pcs, k)) ? [`T${k}`] : []),
      ...(same(invertPcs(pcs, k)) ? [`I${k}`] : []),
    ]);
    values.setA = formatPcs(normalOrder(pcs));
    values.setB = formatPcs(b);
    answer =
      blueprint.response === 'choice'
        ? choice(
            labels[0],
            [`T${(n + 1) % 12}`, `I${n}`, `T${n}`, `I${(n + 11) % 12}`].filter(
              (l) => !labels.includes(l),
            ),
            random,
          )
        : { kind: 'label', accepted: labels, format: 'text' };
  } else if (ask === 'transpose' || ask === 'invert') {
    const result = ask === 'transpose' ? transposePcs(pcs, n) : invertPcs(pcs, n);
    answer = keyboard
      ? { kind: 'notes', pitches: pitchesOf(result), octave: 'class', order: 'set' }
      : { kind: 'label', accepted: [formatPcs(result)], format: 'pcs-set' };
  } else if (ask === 'same-class') {
    const member = normalOrder(random.next() < 0.5 ? transposePcs(pcs, n) : invertPcs(pcs, n));
    answer =
      blueprint.response === 'choice'
        ? choice(
            formatPcs(member),
            [0, 1, 2].map(() => formatPcs(normalOrder(differentClass()))),
            random,
          )
        : { kind: 'set-class', size, prime };
  } else if (ask === 'set-class-member') {
    answer = keyboard
      ? { kind: 'set-class', size, prime, bass }
      : { kind: 'label', accepted: [formatPcs(prime, '()')], format: 'pcs' };
  } else if (ask === 'from-icv' || ask === 'interval-class-vector') {
    const text = `<${vector.join('')}>`;
    answer = keyboard
      ? { kind: 'set-class', size, icv: vector }
      : blueprint.response === 'choice'
        ? choice(
            text,
            [0, 1, 2].map(() => `<${intervalClassVector(differentClass()).join('')}>`),
            random,
          )
        : { kind: 'label', accepted: [text, text.slice(1, -1)], format: 'text' };
  } else {
    const target = ask === 'prime-form' ? prime : normalOrder(pcs);
    const text = ask === 'prime-form' ? formatPcs(target, '()') : formatPcs(target);
    if (keyboard)
      answer = { kind: 'notes', pitches: pitchesOf(target), octave: 'class', order: 'sequence' };
    else if (blueprint.response === 'choice') {
      const others = [0, 1, 2].map(() => {
        const other = differentClass();
        return ask === 'prime-form'
          ? formatPcs(primeForm(other), '()')
          : formatPcs(normalOrder(other));
      });
      answer = choice(text, others, random);
    } else answer = { kind: 'label', accepted: [text], format: 'pcs' };
  }
  const { transpositional, inversional } = symmetry(pcs);
  return {
    values,
    display: {
      groups: [ask === 'normal-order' || ask === 'prime-form' ? scattered : pitchesOf(pcs)],
    },
    answer,
    features: {
      cardinality: clamp01((size - 2) / 7),
      symmetry: transpositional > 1 || inversional > 0 ? 1 : 0,
    },
  };
};

const formWeight: Record<RowForm, number> = { P: 0, R: 0.4, I: 0.6, RI: 1 };

export const twelveToneEngine: Engine = (params, blueprint, random) => {
  const forms = params.list('forms', ['P', 'I', 'R', 'RI'] as const, ['P']);
  const ask = params.one(
    'ask',
    ['play-form', 'identify-form', 'convert-label'] as const,
    'play-form',
  );
  const labeling = params.one('labeling', ['fixed', 'first-pc'] as const, 'fixed');
  const rows = params.raw('rows');
  params.finish();
  let row: number[];
  if (rows === undefined || rows === 'random')
    row = shuffle(
      Array.from({ length: 12 }, (_, i) => i),
      random,
    );
  else if (
    Array.isArray(rows) &&
    rows.length > 0 &&
    rows.every((r) => Array.isArray(r) && isRow(r.map(Number)))
  )
    row = random.pick(rows.map((r: unknown[]) => r.map(Number)));
  else throw new Error('twelve-tone param "rows" must be "random" or a list of twelve-tone rows');
  const form = random.pick(forms);
  const n = random.int(0, 11);
  const ordered = rowForm(row, form, n, labeling);
  const label = `${form}${n}`;
  const p0 = rowForm(row, 'P', 0, labeling);
  const values: Record<string, string> = {
    row: formatPcs(p0, '[]'),
    P0: formatPcs(p0, '[]'),
    form: label,
    label,
    n: String(n),
    ordered: formatPcs(ordered, '[]'),
    candidate: formatPcs(ordered, '[]'),
  };
  let answer: Answer;
  if (ask === 'convert-label') {
    // Moveable zero: P0 starts on pc z, so every moveable index n is fixed index n + z.
    const z = random.int(1, 11);
    values.z = String(z);
    values.label = label;
    const fixed = `${form}${(n + z) % 12}`;
    answer =
      blueprint.response === 'choice'
        ? choice(
            fixed,
            [`${form}${(n + 12 - z) % 12}`, `${form}${z}`, `${form}${(n + z + 1) % 12}`],
            random,
          )
        : { kind: 'label', accepted: [fixed], format: 'text' };
  } else if (ask === 'play-form' && blueprint.response.startsWith('keyboard'))
    answer = { kind: 'notes', pitches: pitchesOf(ordered), octave: 'class', order: 'sequence' };
  else if (blueprint.response === 'choice') {
    const others = [0, 1, 2, 3].map(
      () =>
        `${random.pick(forms.length > 1 ? forms : (['P', 'I', 'R', 'RI'] as const))}${random.int(0, 11)}`,
    );
    answer = choice(
      label,
      others.filter((other) => !rowLabels(row, ordered, labeling).includes(other)),
      random,
    );
  } else answer = { kind: 'label', accepted: rowLabels(row, ordered, labeling), format: 'text' };
  return {
    values,
    display: { groups: pitchesOf(ask === 'identify-form' ? ordered : p0).map((pitch) => [pitch]) },
    answer,
    features: { 'row-form': formWeight[form], transposition: n === 0 ? 0 : 0.5 + n / 22 },
  };
};
