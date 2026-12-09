import { generateQuestion } from '../practice/music.ts';
import {
  chordNameZh,
  chordQualities,
  chordSymbol,
  chordTones,
  figuresFor,
  inversionNamesZh,
  isSeventh,
  pitchClasses,
  qualityNamesZh,
  realizeRoman,
  voiceChord,
  type ChordQuality,
} from '../theory/chord.ts';
import {
  intervalNameZh,
  isPerfectSize,
  formatInterval,
  intervalBetween,
  invertInterval,
  isValidInterval,
  numberZh,
  semitones,
  transpose,
  type Interval,
  type Quality,
} from '../theory/interval.ts';
import { midi, pitchClass, pitchName, spellMidi, staffStep, type Pitch } from '../theory/pitch.ts';
import {
  buildScale,
  degreeNamesZh,
  degreePitch,
  fifths,
  keyFromSignature,
  keyNameZh,
  keySignature,
  parallelKey,
  pitchNameZh,
  relativeKey,
  signatureLetters,
  type Key,
  type Mode,
  type ScaleType,
} from '../theory/scale.ts';
import type { Random } from './random.ts';
import {
  accidentalNames,
  allowedAlters,
  choice,
  clamp01,
  clefNamesZh,
  ledgerLines,
  name,
  notesAnswer,
  pitchesBetween,
  type Engine,
} from './shared.ts';
import type { Answer, Blueprint, Clef, ExpectedChord } from './types.ts';

const clefs: Clef[] = ['treble', 'bass', 'alto', 'tenor'];
const modes: Mode[] = ['major', 'minor'];

function isKeyboard(blueprint: Blueprint) {
  return blueprint.response.startsWith('keyboard');
}

function signatureZh(signature: number): string {
  if (signature === 0) return '无升降号';
  return `${Math.abs(signature)} 个${signature > 0 ? '升号' : '降号'}`;
}

function randomKey(random: Random, keyModes: readonly Mode[], maxAccidentals: number): Key {
  return keyFromSignature(random.int(-maxAccidentals, maxAccidentals), random.pick(keyModes));
}

function keyValues(key: Key): Record<string, string> {
  return {
    key: keyNameZh(key),
    tonic: pitchNameZh(key.tonic),
    mode: key.mode === 'major' ? '大调' : '小调',
    signature: signatureZh(keySignature(key)),
  };
}

export const noteEngine: Engine = (params, blueprint, random) => {
  const [low, high] = params.range('range', ['C3', 'C6']);
  const alters = allowedAlters(params.list('accidentals', accidentalNames, ['natural']));
  const clefChoices = params.list('clefs', clefs, ['treble', 'bass']);
  const maxLedger = params.int('ledgerLines', 0, 6, 2);
  const ask = params.one('ask', ['name', 'pc'] as const, 'name');
  params.finish();
  const clef = random.pick(clefChoices);
  const candidates = pitchesBetween(low, high, alters).filter(
    (pitch) => ledgerLines(pitch, clef) <= maxLedger,
  );
  const pitch = random.pick(candidates);
  const neighbors = [-2, -1, 1, 2].map((offset) => {
    const step = staffStep(pitch) + offset;
    return name({ letter: ((step % 7) + 7) % 7, alter: pitch.alter, octave: Math.floor(step / 7) });
  });
  const pc = pitchClass(pitch);
  let answer: Answer;
  if (ask === 'pc') {
    // Integer notation: C = 0; the book writes 10 and 11 as T and E in set names.
    const spelled = [String(pc), ...(pc === 10 ? ['T'] : pc === 11 ? ['E'] : [])];
    answer = isKeyboard(blueprint)
      ? notesAnswer(blueprint, [pitch], { octave: 'class' })
      : blueprint.response === 'choice'
        ? choice(
            String(pc),
            [pc - 1, pc + 1, pc + 2].map((v) => String((v + 12) % 12)),
            random,
          )
        : { kind: 'label', accepted: spelled, format: 'text' };
  } else if (isKeyboard(blueprint)) answer = notesAnswer(blueprint, [pitch], { octave: 'exact' });
  else if (blueprint.response === 'choice') answer = choice(name(pitch), neighbors, random);
  else
    answer = {
      kind: 'label',
      accepted: [name(pitch), `${pitchNameZh(pitch)}${pitch.octave}`],
      format: 'text',
    };
  return {
    values: {
      note: name(pitch),
      pitch: name(pitch),
      letter: pitchName(pitch, true),
      pc: String(pc),
      clef: clefNamesZh[clef],
    },
    display: { clef, groups: [[pitch]] },
    answer,
    features: {
      'ledger-lines': clamp01(ledgerLines(pitch, clef) / 3),
      accidentals: Math.abs(pitch.alter) / 2,
      clef: { treble: 0, bass: 0.3, alto: 0.8, tenor: 0.9 }[clef],
    },
  };
};

const qualityRarity: Record<Quality, number> = { P: 0, M: 0, m: 0, A: 0.7, d: 0.7, AA: 1, dd: 1 };

export const intervalEngine: Engine = (params, blueprint, random) => {
  const qualities = params.list('qualities', ['P', 'M', 'm', 'A', 'd'] as const, ['P', 'M', 'm']);
  const sizes = params.ints('sizes', 1, 15, [2, 3, 4, 5, 6, 7, 8]);
  const directions = params.list('direction', ['above', 'below'] as const, ['above']);
  const forms = params.list('form', ['melodic', 'harmonic'] as const, ['melodic']);
  const [low, high] = params.range('range', ['C4', 'C5']);
  const accidentals = params.list('accidentals', accidentalNames, ['natural', 'sharp', 'flat']);
  const building = blueprint.task === 'play' || blueprint.task === 'complete';
  const ask = params.one(
    'ask',
    [
      'build',
      'identify',
      'invert',
      'pitch-intervals',
      'pc-intervals',
      'interval-class',
      'generic',
      'step',
      'consonance',
    ] as const,
    building ? 'build' : 'identify',
  );
  params.finish();
  const alters = allowedAlters(accidentals);
  const maxAlter = Math.max(1, ...alters.map(Math.abs));
  const combos: Interval[] = sizes.flatMap((size) =>
    qualities
      .map((quality) => ({ quality, size }))
      // A keyboard cannot show a zero-semitone interval such as a diminished second.
      .filter((i) => isValidInterval(i) && (semitones(i) > 0 || !isKeyboard(blueprint))),
  );
  const givens = pitchesBetween(low, high, alters);
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const direction = random.pick(directions);
    const form = random.pick(forms);
    const given = random.pick(givens);
    let interval = random.pick(combos);
    let target = transpose(given, interval, direction === 'above' ? 1 : -1);
    if (ask === 'generic') {
      // Count letters only: the target is the natural note that many staff steps away.
      const step = staffStep(given) + (direction === 'above' ? 1 : -1) * (random.pick(sizes) - 1);
      target = { letter: ((step % 7) + 7) % 7, alter: 0, octave: Math.floor(step / 7) };
      const measured = intervalBetween(given, target);
      if (!measured) continue;
      interval = measured.interval;
    }
    if (!target || Math.abs(target.alter) > maxAlter) continue;
    const lower = direction === 'above' ? given : target;
    const upper = direction === 'above' ? target : given;
    const label = intervalNameZh(interval);
    const nameChoices = (correct: Interval) => {
      const sameSize = (['m', 'M', 'A', 'd', 'P'] as Quality[])
        .map((quality) => ({ quality, size: correct.size }))
        .filter(isValidInterval);
      const sameQuality = [correct.size - 1, correct.size + 1]
        .map((size) => ({ quality: correct.quality, size }))
        .filter((i) => i.size >= 1 && isValidInterval(i));
      return [...sameSize, ...sameQuality, ...combos].map(intervalNameZh);
    };
    const signed = midi(target) - midi(given);
    const orderedPc = ((signed % 12) + 12) % 12;
    const ic = Math.min(orderedPc, 12 - orderedPc);
    const signedText = signed > 0 ? `+${signed}` : String(signed).replace('-', '−');
    const consonance =
      isPerfectSize(interval.size) && interval.quality === 'P' && interval.size % 7 !== 4
        ? '完全协和'
        : ['M', 'm'].includes(interval.quality) && [3, 6].includes(((interval.size - 1) % 7) + 1)
          ? '不完全协和'
          : '不协和';
    let answer: Answer;
    if (ask === 'step' || ask === 'consonance') {
      // Half/whole step by sound; consonance classes as in two-voice counterpoint (P4 dissonant).
      const text = ask === 'step' ? (Math.abs(signed) === 1 ? '半音' : '全音') : consonance;
      const options = ask === 'step' ? ['半音', '全音'] : ['完全协和', '不完全协和', '不协和'];
      answer =
        blueprint.response === 'choice'
          ? choice(text, options, random)
          : isKeyboard(blueprint)
            ? notesAnswer(blueprint, [target], { octave: 'exact', ignore: [midi(given)] })
            : { kind: 'label', accepted: [text], format: 'text' };
    } else if (ask === 'pitch-intervals' || ask === 'pc-intervals') {
      // Two integers: ordered then unordered pitch interval, or ordered pc interval then class.
      const [first, second] =
        ask === 'pitch-intervals' ? [signed, Math.abs(signed)] : [orderedPc, ic];
      const forms = (value: number) => (value > 0 ? [`+${value}`, String(value)] : [String(value)]);
      answer = {
        kind: 'label',
        accepted: forms(first).map((text) => `${text}, ${second}`),
        format: 'text',
      };
    } else if (ask === 'interval-class') {
      const options = [midi(given) + ic, midi(given) - ic].map((value) => spellMidi(value));
      answer = isKeyboard(blueprint)
        ? {
            kind: 'notes',
            pitches: options,
            octave: 'class',
            order: 'set',
            match: 'any',
            ignore: [midi(given)],
          }
        : { kind: 'label', accepted: [String(ic)], format: 'text' };
    } else if (ask === 'invert') {
      const inverted = invertInterval(interval);
      const text = intervalNameZh(inverted);
      if (isKeyboard(blueprint))
        answer = notesAnswer(blueprint, [upper, { ...lower, octave: lower.octave + 1 }], {
          octave: 'exact',
        });
      else if (blueprint.response === 'choice')
        answer = choice(text, [label, ...nameChoices(inverted)], random);
      else answer = { kind: 'label', accepted: [text, formatInterval(inverted)], format: 'text' };
    } else if (ask === 'build' || ask === 'generic') {
      if (isKeyboard(blueprint))
        answer = notesAnswer(blueprint, [target], { octave: 'exact', ignore: [midi(given)] });
      else {
        const spellings = [-1, 1]
          .map((shift) => ({ ...target, alter: target.alter + shift }))
          .concat([spellMidi(midi(target), target.alter >= 0)])
          .map(name);
        answer =
          blueprint.response === 'choice'
            ? choice(name(target), spellings, random)
            : { kind: 'label', accepted: [name(target), pitchName(target, true)], format: 'text' };
      }
    } else if (blueprint.response === 'choice')
      answer = choice(label, nameChoices(interval), random);
    else if (blueprint.response === 'label')
      answer = { kind: 'label', accepted: [label, formatInterval(interval)], format: 'text' };
    else
      answer = {
        kind: 'notes',
        pitches: [given, target],
        octave: 'exact',
        order: form === 'harmonic' ? 'set' : 'sequence',
      };
    const build = ask === 'build' || ask === 'generic';
    return {
      values: {
        given: name(given),
        note: name(given),
        root: name(given),
        start: name(given),
        interval: label,
        quality: label.slice(0, label.length - numberZh(interval.size).length - 1),
        size: `${numberZh(interval.size)}度`,
        direction: direction === 'above' ? '上方' : '下方',
        form: form === 'harmonic' ? '和声' : '旋律',
        note1: name(given),
        note2: name(target),
        signedSemitones: signedText,
        semitones: String(Math.abs(signed)),
        ic: String(ic),
        step: Math.abs(signed) === 1 ? '半音' : Math.abs(signed) === 2 ? '全音' : label,
      },
      display: {
        groups: build ? [[given]] : form === 'harmonic' ? [[lower, upper]] : [[given], [target]],
      },
      answer,
      features: {
        size: clamp01((((interval.size - 1) % 7) + 1 - 1) / 7),
        compound: interval.size > 8 ? 1 : 0,
        'quality-rarity': qualityRarity[interval.quality],
        accidentals: clamp01((Math.abs(given.alter) + Math.abs(target.alter)) / 2),
        direction: direction === 'below' ? 1 : 0,
      },
    };
  }
  throw new Error('No interval satisfies the blueprint params');
};

const scaleTypes: ScaleType[] = [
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
];
export const scaleNamesZh: Record<ScaleType, string> = {
  major: '大调音阶',
  'natural-minor': '自然小调音阶',
  'harmonic-minor': '和声小调音阶',
  'melodic-minor': '旋律小调音阶',
  ionian: '伊奥尼亚调式',
  dorian: '多利亚调式',
  phrygian: '弗里几亚调式',
  lydian: '利底亚调式',
  mixolydian: '混合利底亚调式',
  aeolian: '爱奥利亚调式',
  locrian: '洛克里亚调式',
  chromatic: '半音阶',
  'major-pentatonic': '大调五声音阶',
  'minor-pentatonic': '小调五声音阶',
  blues: '布鲁斯音阶',
  'whole-tone': '全音音阶',
  'octatonic-hw': '八声音阶（半全）',
  'octatonic-wh': '八声音阶（全半）',
  hexatonic: '六声音阶（半音-小三度）',
  acoustic: '声学音阶',
};
// Fifths from the tonic to the signature of the scale's parent key; null when it has none.
const parentOffset: Partial<Record<ScaleType, number>> = {
  major: 0,
  ionian: 0,
  'major-pentatonic': 0,
  lydian: 1,
  mixolydian: -1,
  dorian: -2,
  'natural-minor': -3,
  aeolian: -3,
  'harmonic-minor': -3,
  'melodic-minor': -3,
  'minor-pentatonic': -3,
  blues: -3,
  phrygian: -4,
  locrian: -5,
};
const scaleWeight: Record<ScaleType, number> = {
  major: 0,
  ionian: 0.4,
  'natural-minor': 0.3,
  aeolian: 0.4,
  'harmonic-minor': 0.5,
  'melodic-minor': 0.6,
  'major-pentatonic': 0.3,
  'minor-pentatonic': 0.4,
  dorian: 0.6,
  mixolydian: 0.6,
  lydian: 0.7,
  phrygian: 0.7,
  locrian: 0.9,
  blues: 0.6,
  chromatic: 0.5,
  'whole-tone': 0.7,
  'octatonic-hw': 0.9,
  'octatonic-wh': 0.9,
  hexatonic: 0.9,
  acoustic: 0.8,
};

// Open Music Theory's color notes: the degree that sets a mode apart from major or natural minor.
const colorDegree: Partial<Record<ScaleType, number>> = {
  dorian: 6,
  phrygian: 2,
  lydian: 4,
  mixolydian: 7,
  aeolian: 7,
  locrian: 5,
};
const whiteKeyFinals: Partial<Record<ScaleType, string>> = {
  ionian: 'C',
  dorian: 'D',
  phrygian: 'E',
  lydian: 'F',
  mixolydian: 'G',
  aeolian: 'A',
  locrian: 'B',
};

export const scaleEngine: Engine = (params, blueprint, random) => {
  const types = params.list('types', scaleTypes, ['major']);
  const maxAccidentals = params.int('maxAccidentals', 0, 7, 4);
  const directions = params.list('direction', ['ascending', 'descending'] as const, ['ascending']);
  const ask = params.one('ask', ['scale', 'degree', 'color', 'collection-name'] as const, 'scale');
  params.finish();
  if (ask === 'color' && types.some((t) => colorDegree[t] === undefined))
    throw new Error('scale ask "color" needs modes with a color note');
  if (
    ask === 'collection-name' &&
    types.some((t) => !t.startsWith('octatonic') && t !== 'whole-tone' && t !== 'hexatonic')
  )
    throw new Error('scale ask "collection-name" needs whole-tone, octatonic or hexatonic types');
  const type = random.pick(types);
  const direction = random.pick(directions);
  const offset = parentOffset[type] ?? 0;
  const tonics: Pick<Pitch, 'letter' | 'alter'>[] = [];
  for (let letter = 0; letter < 7; letter += 1)
    for (const alter of [-1, 0, 1]) {
      const signature = fifths({ letter, alter }) + offset;
      if (Math.abs(signature) <= maxAccidentals) tonics.push({ letter, alter });
    }
  const tonicName = random.pick(tonics);
  const tonic = { ...tonicName, octave: 4 };
  const notes = buildScale(tonic, type, direction);
  const scaleLabel = `${pitchNameZh(tonic)} ${scaleNamesZh[type]}`;
  const signature = fifths(tonic) + offset;
  const values: Record<string, string> = {
    tonic: pitchNameZh(tonic),
    scale: scaleLabel,
    type: scaleNamesZh[type],
    scaleType: scaleNamesZh[type],
    mode: scaleNamesZh[type].replace(/调式$/, ''),
    collection: scaleNamesZh[type],
    whiteKeyFinal: whiteKeyFinals[type] ?? '',
    direction: direction === 'ascending' ? '上行' : '下行',
    key: ['major', 'ionian'].includes(type)
      ? keyNameZh({ tonic, mode: 'major' })
      : ['natural-minor', 'harmonic-minor', 'melodic-minor', 'aeolian'].includes(type)
        ? keyNameZh({ tonic, mode: 'minor' })
        : scaleLabel,
  };
  let answer: Answer;
  if (ask === 'color') {
    const target = buildScale(tonic, type)[(colorDegree[type] ?? 1) - 1];
    answer = isKeyboard(blueprint)
      ? notesAnswer(blueprint, [target], { octave: 'class' })
      : { kind: 'label', accepted: [pitchName(target, true), pitchNameZh(target)], format: 'text' };
  } else if (ask === 'collection-name') {
    const pcs = new Set(notes.map(pitchClass));
    // The book names collections by their lowest semitone pair: OCT0,1, HEX3,4…
    const pair = [0, 1, 2, 3].find((k) => pcs.has(k) && pcs.has(k + 1)) ?? 0;
    const label =
      type === 'whole-tone'
        ? `WT${pcs.has(0) ? 0 : 1}`
        : `${type === 'hexatonic' ? 'HEX' : 'OCT'}${pair},${pair + 1}`;
    answer =
      blueprint.response === 'choice'
        ? choice(
            label,
            ['WT0', 'WT1', 'OCT0,1', 'OCT1,2', 'OCT2,3', 'HEX0,1', 'HEX1,2', 'HEX2,3', 'HEX3,4'],
            random,
          )
        : { kind: 'label', accepted: [label], format: 'text' };
  } else if (ask === 'degree') {
    const ascending = buildScale(tonic, type);
    const index = random.int(0, ascending.length - 2);
    const target = ascending[index];
    values.degree =
      ascending.length === 8
        ? `${index + 1} 级（${degreeNamesZh[index]}）`
        : `第 ${index + 1} 个音`;
    answer = isKeyboard(blueprint)
      ? notesAnswer(blueprint, [target], { octave: 'class' })
      : { kind: 'label', accepted: [pitchNameZh(target)], format: 'text' };
  } else if (blueprint.response === 'choice')
    answer = choice(
      scaleNamesZh[type],
      types.length > 1 ? types.map((t) => scaleNamesZh[t]) : scaleTypes.map((t) => scaleNamesZh[t]),
      random,
    );
  else if (blueprint.response === 'label')
    answer = { kind: 'label', accepted: [scaleNamesZh[type], scaleLabel], format: 'text' };
  else answer = { kind: 'notes', pitches: notes, octave: 'class', order: 'sequence' };
  return {
    values,
    display: {
      signature: parentOffset[type] === undefined ? undefined : signature,
      groups: blueprint.task === 'play' ? [] : notes.map((pitch) => [pitch]),
    },
    answer,
    features: {
      'key-accidentals': clamp01(Math.abs(signature) / 7),
      'scale-type': scaleWeight[type],
      direction: direction === 'descending' ? 1 : 0,
    },
  };
};

export const keyEngine: Engine = (params, blueprint, random) => {
  const keyModes = params.list('modes', modes, ['major']);
  const maxAccidentals = params.int('maxAccidentals', 0, 7, 7);
  const ask = params.one(
    'ask',
    ['tonic', 'signature', 'relative', 'parallel', 'tonic-triad'] as const,
    'tonic',
  );
  params.finish();
  const key = randomKey(random, keyModes, maxAccidentals);
  const signature = keySignature(key);
  const tonic = { ...key.tonic, octave: 4 };
  const values = keyValues(key);
  const nearbySignatures = [signature - 1, signature + 1, -signature, signature + 2]
    .filter((s) => Math.abs(s) <= 7)
    .map(signatureZh);
  let answer: Answer;
  let groups: Pitch[][] = [];
  if (ask === 'signature') {
    const accidentals = signatureLetters(signature).map((letter) => ({
      letter,
      alter: Math.sign(signature),
      octave: 4,
    }));
    answer = isKeyboard(blueprint)
      ? { kind: 'notes', pitches: accidentals, octave: 'class', order: 'sequence' }
      : blueprint.response === 'choice'
        ? choice(signatureZh(signature), nearbySignatures, random)
        : { kind: 'label', accepted: [signatureZh(signature), String(signature)], format: 'text' };
  } else if (ask === 'relative' || ask === 'parallel') {
    const other = ask === 'relative' ? relativeKey(key) : parallelKey(key);
    values.relative = keyNameZh(other);
    values.target = keyNameZh(other);
    if (isKeyboard(blueprint)) {
      const triad = voiceChord(
        { ...other.tonic, octave: 3 },
        other.mode === 'major' ? 'major' : 'minor',
      );
      answer =
        blueprint.response === 'keyboard-chord'
          ? notesAnswer(blueprint, triad, { octave: 'class', bass: pitchClass(other.tonic) })
          : notesAnswer(blueprint, [{ ...other.tonic, octave: 4 }], { octave: 'class' });
    } else if (blueprint.response === 'choice') {
      const distractors = [
        parallelKey(key),
        relativeKey(parallelKey(key)),
        keyFromSignature(signature + 1, other.mode),
      ].map(keyNameZh);
      answer = choice(keyNameZh(other), distractors, random);
    } else answer = { kind: 'label', accepted: [keyNameZh(other)], format: 'text' };
  } else if (ask === 'tonic-triad') {
    const triad = voiceChord({ ...key.tonic, octave: 3 }, key.mode === 'major' ? 'major' : 'minor');
    groups = [triad];
    answer = notesAnswer(blueprint, triad, { octave: 'class', bass: pitchClass(key.tonic) });
  } else {
    answer = isKeyboard(blueprint)
      ? notesAnswer(blueprint, [tonic], { octave: 'class' })
      : blueprint.response === 'choice'
        ? choice(
            keyNameZh(key),
            [relativeKey(key), keyFromSignature(signature + 1, key.mode), parallelKey(key)].map(
              keyNameZh,
            ),
            random,
          )
        : { kind: 'label', accepted: [keyNameZh(key), pitchNameZh(key.tonic)], format: 'text' };
  }
  return {
    values,
    display: { signature, groups },
    answer,
    features: {
      'key-accidentals': clamp01(Math.abs(signature) / 7),
      minor: key.mode === 'minor' ? 1 : 0,
    },
  };
};

const chordRarity: Record<ChordQuality, number> = {
  major: 0,
  minor: 0,
  diminished: 0.5,
  augmented: 0.7,
  'dominant-7': 0.4,
  'major-7': 0.5,
  'minor-7': 0.5,
  'half-diminished-7': 0.7,
  'diminished-7': 0.8,
  'minor-major-7': 1,
  'augmented-major-7': 1,
  'augmented-minor-7': 0.9,
};
const triadFigures = ['', '6', '64'];
const seventhFigures = ['7', '65', '43', '42'];

export const chordEngine: Engine = (params, blueprint, random) => {
  const qualities = params.list('qualities', chordQualities, ['major', 'minor']);
  const inversions = params.ints('inversions', 0, 3, [0]);
  const [low, high] = params.range('range', ['C3', 'B3']);
  const alters = allowedAlters(
    params.list('accidentals', accidentalNames, ['natural', 'sharp', 'flat']),
  );
  params.one('voicing', ['close', 'any'] as const, 'any');
  const ask = params.one(
    'ask',
    ['build', 'quality', 'symbol', 'figures'] as const,
    isKeyboard(blueprint) ? 'build' : 'quality',
  );
  params.finish();
  const roots = pitchesBetween(low, high, alters);
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const quality = random.pick(qualities);
    const inversion = random.pick(inversions);
    const root = random.pick(roots);
    if (inversion === 3 && !isSeventh(quality)) continue;
    let pitches: Pitch[];
    try {
      pitches = voiceChord(root, quality, inversion);
    } catch {
      continue;
    }
    const label = chordNameZh(root, quality, inversion);
    const symbol = chordSymbol(root, quality, pitches[0]);
    // By ear or on the staff the root is given by context, so name the quality (and position).
    const describe = (q: ChordQuality, i: number) =>
      inversions.length > 1 ? `${qualityNamesZh[q]}（${inversionNamesZh[i]}）` : qualityNamesZh[q];
    let answer: Answer;
    if (isKeyboard(blueprint))
      answer = notesAnswer(blueprint, pitches, { octave: 'class', bass: pitchClass(pitches[0]) });
    else if (ask === 'figures') {
      const figures = figuresFor(isSeventh(quality), inversion);
      const all = isSeventh(quality) ? ['7', '6/5', '4/3', '4/2'] : ['5/3', '6', '6/4'];
      answer =
        blueprint.response === 'choice'
          ? choice(figures, [...all, ...(isSeventh(quality) ? ['6', '6/4'] : ['7', '6/5'])], random)
          : {
              kind: 'label',
              accepted: [figures, figures.replace('/', ''), figures === '5/3' ? '原位' : figures],
              format: 'text',
            };
    } else if (ask === 'symbol') {
      const ascii = symbol.replace(/♯/g, '#').replace(/♭/g, 'b');
      const others = chordQualities
        .filter((q) => q !== quality && isSeventh(q) === isSeventh(quality))
        .map((q) => chordSymbol(root, q, pitches[0]));
      answer =
        blueprint.response === 'choice'
          ? choice(symbol, [...others, chordSymbol(root, quality)], random)
          : { kind: 'label', accepted: [symbol, ascii, label], format: 'text' };
    } else if (ask === 'build') {
      const notes = pitches.map((pitch) => pitchName(pitch, true)).join(' ');
      answer = { kind: 'label', accepted: [notes], format: 'text' };
    } else {
      const configured = qualities.filter((q) => isSeventh(q) === isSeventh(quality));
      const options = (configured.length > 1 ? configured : chordQualities)
        .filter((q) => isSeventh(q) === isSeventh(quality))
        .flatMap((q) => inversions.filter((i) => i < 3 || isSeventh(q)).map((i) => describe(q, i)));
      answer =
        blueprint.response === 'choice'
          ? choice(describe(quality, inversion), options, random)
          : {
              kind: 'label',
              accepted: [describe(quality, inversion), qualityNamesZh[quality], label],
              format: 'text',
            };
    }
    const figures = isSeventh(quality) ? seventhFigures : triadFigures;
    return {
      values: {
        root: pitchNameZh(root),
        chord: label,
        quality: qualityNamesZh[quality],
        inversion: inversionNamesZh[inversion],
        figure: figures[inversion] || '（原位）',
        figures: figuresFor(isSeventh(quality), inversion),
        bass: pitchNameZh(pitches[0]),
        symbol: chordSymbol(root, quality, pitches[0]),
      },
      display: { groups: [pitches] },
      answer,
      features: {
        'quality-rarity': chordRarity[quality],
        inversion: inversion / 3,
        accidentals: clamp01(pitches.filter((p) => p.alter !== 0).length / 4),
        seventh: isSeventh(quality) ? 1 : 0,
      },
    };
  }
  throw new Error('No chord satisfies the blueprint params');
};

const numeralCheck = (numeral: string) => {
  try {
    realizeRoman({ tonic: { letter: 0, alter: 0 }, mode: 'major' }, numeral);
    return true;
  } catch {
    return false;
  }
};

function realizeInKey(key: Key, numeral: string, style: 'classical' | 'blues') {
  const chord = realizeRoman(key, numeral, { style });
  if (chord.pitches.some((p) => Math.abs(p.alter) > 2)) throw new Error('Unspellable');
  return chord;
}

export const romanEngine: Engine = (params, blueprint, random) => {
  const keyModes = params.list('modes', modes, ['major']);
  const maxAccidentals = params.int('maxAccidentals', 0, 7, 3);
  const numerals = params.strings('numerals', [], numeralCheck);
  params.finish();
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const key = randomKey(random, keyModes, maxAccidentals);
    const pool = numerals.length
      ? numerals
      : key.mode === 'major'
        ? ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'viio']
        : ['i', 'iio', 'III', 'iv', 'V', 'VI', 'viio'];
    const numeral = random.pick(pool);
    let chord;
    try {
      chord = realizeInKey(key, numeral, 'classical');
    } catch {
      continue;
    }
    const bass = chord.pitches[0];
    const label =
      chord.root && chord.quality
        ? chordNameZh(chord.root, chord.quality, chord.inversion)
        : numeral;
    let answer: Answer;
    if (isKeyboard(blueprint))
      answer = notesAnswer(blueprint, chord.pitches, { octave: 'class', bass: pitchClass(bass) });
    else if (blueprint.response === 'choice') answer = choice(numeral, pool, random);
    else answer = { kind: 'label', accepted: [numeral], format: 'text' };
    const rootStep = chord.root ?? bass;
    const degree = ((rootStep.letter - key.tonic.letter + 7) % 7) + 1;
    return {
      values: {
        ...keyValues(key),
        numeral,
        chord: label,
        bass: pitchNameZh(bass),
        degree: `${degree} 级`,
        degreeName: degreeNamesZh[degree - 1],
        figures: figuresFor(chord.pitches.length >= 4, chord.inversion),
        symbol:
          chord.root && chord.quality ? chordSymbol(chord.root, chord.quality, bass) : numeral,
      },
      display: { signature: keySignature(key), groups: [chord.pitches] },
      answer,
      features: {
        'key-accidentals': clamp01(Math.abs(keySignature(key)) / 7),
        minor: key.mode === 'minor' ? 1 : 0,
        inversion: chord.inversion / 3,
        chromatic: chord.chromatic ? 1 : 0,
        seventh: chord.pitches.length >= 4 ? 1 : 0,
      },
    };
  }
  throw new Error('No Roman numeral can be realized for the blueprint params');
};

/**
 * Keyboard-style voicing with a chosen top note: the bass stays and the other chord tones sit
 * in close position just below the soprano, doubling the bass when there is room. Of the
 * octaves that keep every tone above the bass, the soprano takes the one nearest the previous
 * soprano (or B4 for the first chord). Throws if the soprano is not a chord tone.
 */
function voiceUnder(chord: readonly Pitch[], soprano: Pitch, previous?: Pitch): Pitch[] {
  const bass = chord[0];
  const top = chord.find((pitch) => pitchClass(pitch) === pitchClass(soprano));
  if (!top) throw new Error('Soprano is not a chord tone');
  const others = chord.slice(1).filter((pitch) => pitchClass(pitch) !== pitchClass(top));
  const below = (pitch: Pitch, high: Pitch) => {
    let placed = { ...pitch, octave: high.octave };
    while (midi(placed) >= midi(high)) placed = { ...placed, octave: placed.octave - 1 };
    return placed;
  };
  const voicings = [3, 4, 5, 6].flatMap((octave) => {
    const high = { ...top, octave };
    const inner = others.map((pitch) => below(pitch, high));
    if (midi(high) <= midi(bass) || inner.some((pitch) => midi(pitch) <= midi(bass))) return [];
    const doubled = below(bass, high);
    if (inner.length < 2 && midi(doubled) > midi(bass)) inner.push(doubled);
    return [[bass, ...inner.sort((a, b) => midi(a) - midi(b)), high]];
  });
  const target = previous ? midi(previous) : 71;
  const distance = (voicing: Pitch[]) => Math.abs(midi(voicing[voicing.length - 1]) - target);
  return voicings.reduce((best, voicing) => (distance(voicing) < distance(best) ? voicing : best));
}

export const progressionEngine: Engine = (params, blueprint, random) => {
  const keyModes = params.list('modes', modes, ['major']);
  const maxAccidentals = params.int('maxAccidentals', 0, 7, 3);
  const progressions = params.stringLists('progressions', [['I', 'IV', 'V', 'I']], numeralCheck);
  params.one('voicing', ['any', 'keyboard', 'satb'] as const, 'any');
  const checkVoiceLeading = params.bool('checkVoiceLeading', false);
  const style = params.one('style', ['classical', 'blues'] as const, 'classical');
  // Optional names for the progressions (e.g. PAC, HC), used by choice and label answers.
  const labels = params.strings('labels', [], (label) => label.length > 0);
  // Optional soprano scale degree per chord; it decides the top voice (e.g. PAC vs IAC).
  const sopranos = params.stringLists('sopranos', [], degreeCheck);
  params.finish();
  if (labels.length && labels.length !== progressions.length)
    throw new Error('progression param "labels" must match "progressions" in length');
  if (
    sopranos.length &&
    (sopranos.length !== progressions.length ||
      sopranos.some((line, i) => line.length !== progressions[i].length))
  )
    throw new Error('progression param "sopranos" must give one degree per chord');
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const key = randomKey(random, keyModes, maxAccidentals);
    const index = random.int(0, progressions.length - 1);
    const numerals = progressions[index];
    let chords;
    try {
      chords = numerals.map((numeral) => realizeInKey(key, numeral, style));
    } catch {
      continue;
    }
    const tops = sopranos.length
      ? sopranos[index].map((degree) => degreePitch(key, degree))
      : undefined;
    const voiced: Pitch[][] = [];
    try {
      for (const [i, chord] of chords.entries())
        voiced.push(
          tops ? voiceUnder(chord.pitches, tops[i], voiced.at(-1)?.at(-1)) : chord.pitches,
        );
    } catch {
      throw new Error(`Soprano degree is not a chord tone in ${numerals.join('–')}`);
    }
    const expected: ExpectedChord[] = chords.map((chord, i) => ({
      pcs: pitchClasses(chord.pitches),
      // Four-part writing may omit a chord's fifth (e.g. a complete V7 to an incomplete I).
      optional: chord.optional
        ? chord.optional.map(pitchClass)
        : chord.root && chord.quality
          ? [pitchClass(chordTones(chord.root, chord.quality)[2])]
          : [],
      bass: pitchClass(chord.pitches[0]),
      ...(tops ? { top: pitchClass(tops[i]) } : {}),
      pitches: voiced[i],
      label: chord.numeral,
    }));
    const text = numerals.join('–');
    let answer: Answer;
    if (isKeyboard(blueprint)) answer = { kind: 'chords', chords: expected, checkVoiceLeading };
    else if (labels.length)
      answer =
        blueprint.response === 'choice'
          ? choice(labels[index], labels, random)
          : { kind: 'label', accepted: [labels[index]], format: 'text' };
    else if (blueprint.response === 'choice')
      answer = choice(
        text,
        progressions.map((p) => p.join('–')),
        random,
      );
    else
      answer = {
        kind: 'label',
        accepted: [text, numerals.join(' '), numerals.join('-')],
        format: 'text',
      };
    return {
      values: {
        ...keyValues(key),
        progression: text,
        numerals: text,
        numeral: text,
        // The bass and soprano lines, one note per chord.
        bass: voiced.map((chord) => name(chord[0])).join('–'),
        soprano: voiced.map((chord) => name(chord[chord.length - 1])).join('–'),
      },
      display: { signature: keySignature(key), groups: voiced },
      answer,
      features: {
        length: clamp01(numerals.length / 8),
        'key-accidentals': clamp01(Math.abs(keySignature(key)) / 7),
        chromatic: chords.filter((chord) => chord.chromatic).length / chords.length,
        inversion: chords.filter((chord) => chord.inversion > 0).length / chords.length,
        'voice-leading': checkVoiceLeading ? 1 : 0,
      },
    };
  }
  throw new Error('No progression can be realized for the blueprint params');
};

const degreeCheck = (degree: string) => /^(b|#)?[1-7]$/.test(degree);

/** Places each degree in the octave nearest the previous note, starting in the register's home. */
export function placeDegrees(
  key: Key,
  degrees: readonly string[],
  register: 'bass' | 'melody',
): Pitch[] {
  const home = register === 'bass' ? 3 : 4;
  const placed: Pitch[] = [];
  for (const degree of degrees) {
    const pitch = degreePitch(key, degree, home);
    const previous = placed.at(-1);
    if (!previous) {
      placed.push(pitch);
      continue;
    }
    const options = [-1, 0, 1].map((shift) => ({ ...pitch, octave: pitch.octave + shift }));
    options.sort((a, b) => Math.abs(midi(a) - midi(previous)) - Math.abs(midi(b) - midi(previous)));
    placed.push(options[0]);
  }
  return placed;
}

const syllables = [
  ['do', 'di', 'de'],
  ['re', 'ri', 'ra'],
  ['mi', 'mis', 'me'],
  ['fa', 'fi', 'fe'],
  ['sol', 'si', 'se'],
  ['la', 'li', 'le'],
  ['ti', 'tis', 'te'],
];
const majorSemitones = [0, 2, 4, 5, 7, 9, 11];

/** Movable-do solfège with do as the tonic in both modes (minor 3̂ is me), as the book uses. */
export function solfege(key: Key, pitch: Pitch): string {
  const step = (((pitch.letter - key.tonic.letter) % 7) + 7) % 7;
  const tonic = { ...key.tonic, octave: pitch.octave };
  const offset = (((midi(pitch) - midi(tonic)) % 12) + 12) % 12;
  const alteration = ((offset - majorSemitones[step] + 18) % 12) - 6;
  const syllable = alteration === 0 ? 0 : alteration === 1 ? 1 : alteration === -1 ? 2 : -1;
  return syllable < 0 ? String(step + 1) : syllables[step][syllable];
}

export const degreesEngine: Engine = (params, blueprint, random) => {
  const keyModes = params.list('modes', modes, ['major']);
  const maxAccidentals = params.int('maxAccidentals', 0, 7, 3);
  const patterns = params.stringLists('patterns', [['1', '2', '3', '2', '1']], degreeCheck);
  const register = params.one('register', ['bass', 'melody'] as const, 'melody');
  params.finish();
  const key = randomKey(random, keyModes, maxAccidentals);
  const pattern = random.pick(patterns);
  const pitches = placeDegrees(key, pattern, register);
  const leaps = pitches
    .slice(1)
    .filter((pitch, i) => Math.abs(staffStep(pitch) - staffStep(pitches[i])) > 1).length;
  const answer: Answer = isKeyboard(blueprint)
    ? { kind: 'notes', pitches, octave: 'class', order: 'sequence' }
    : {
        kind: 'label',
        accepted: [pattern.join('–'), pattern.join(' '), pattern.join('-')],
        format: 'text',
      };
  return {
    values: {
      ...keyValues(key),
      pattern: pattern.join('–'),
      degrees: pattern.join('–'),
      solfege: pitches.map((pitch) => solfege(key, pitch)).join('–'),
    },
    display: { signature: keySignature(key), groups: pitches.map((pitch) => [pitch]) },
    answer,
    features: {
      length: clamp01(pattern.length / 12),
      'key-accidentals': clamp01(Math.abs(keySignature(key)) / 7),
      chromatic: pattern.filter((degree) => /[b#]/.test(degree)).length / pattern.length,
      leaps: pitches.length > 1 ? leaps / (pitches.length - 1) : 0,
    },
  };
};

export const melodyEngine: Engine = (params, blueprint, random) => {
  const rhythm = random.pick(
    params.list('rhythm', ['whole', 'quarter', 'eighth', 'mixed'] as const, ['quarter']),
  );
  const range = random.pick(params.list('range', ['five', 'octave'] as const, ['five']));
  const interval = random.pick(
    params.list('interval', ['step', 'third', 'fifth'] as const, ['third']),
  );
  params.finish();
  const question = generateQuestion(
    { rhythm, range, interval, tempo: 80 },
    random.int(0, 0xffffffff),
  );
  const pitches = question.notes.map((note) => spellMidi(note.midi));
  return {
    values: { key: 'C大调', notes: String(pitches.length) },
    display: {
      signature: 0,
      groups: pitches.map((pitch) => [pitch]),
      rhythm: {
        meter: '4/4',
        events: question.notes.map((note) => ({
          start: note.start,
          duration: note.beats,
          rest: false,
        })),
      },
    },
    answer: isKeyboard(blueprint)
      ? { kind: 'notes', pitches, octave: 'exact', order: 'sequence' }
      : { kind: 'ungraded', reasonZh: '旋律题目前只支持键盘作答。' },
    features: {
      range: range === 'octave' ? 1 : 0,
      leaps: { step: 0, third: 0.5, fifth: 1 }[interval],
      rhythm: { whole: 0, quarter: 0.2, eighth: 0.5, mixed: 1 }[rhythm],
    },
  };
};

export { isPerfectSize };
