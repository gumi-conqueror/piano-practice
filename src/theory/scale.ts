import { midi, mod, spellAt, spellMidi, staffStep, type Pitch } from './pitch.ts';

export type ScaleType =
  | 'major'
  | 'natural-minor'
  | 'harmonic-minor'
  | 'melodic-minor'
  | 'ionian'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian'
  | 'chromatic'
  | 'major-pentatonic'
  | 'minor-pentatonic'
  | 'blues'
  | 'whole-tone'
  | 'octatonic-hw'
  | 'octatonic-wh'
  | 'hexatonic'
  | 'acoustic';

/** Letter steps above the tonic (spelling) and semitones above the tonic (sound). */
interface Pattern {
  steps: number[];
  semitones: number[];
  /** Fifths from the parent major key's tonic, for diatonic modes; drives key signatures. */
  parentOffset?: number;
}

const heptatonic = [0, 1, 2, 3, 4, 5, 6];
const scales: Record<Exclude<ScaleType, 'chromatic'>, Pattern> = {
  major: { steps: heptatonic, semitones: [0, 2, 4, 5, 7, 9, 11], parentOffset: 0 },
  ionian: { steps: heptatonic, semitones: [0, 2, 4, 5, 7, 9, 11], parentOffset: 0 },
  dorian: { steps: heptatonic, semitones: [0, 2, 3, 5, 7, 9, 10], parentOffset: -2 },
  phrygian: { steps: heptatonic, semitones: [0, 1, 3, 5, 7, 8, 10], parentOffset: -4 },
  lydian: { steps: heptatonic, semitones: [0, 2, 4, 6, 7, 9, 11], parentOffset: 1 },
  mixolydian: { steps: heptatonic, semitones: [0, 2, 4, 5, 7, 9, 10], parentOffset: -1 },
  aeolian: { steps: heptatonic, semitones: [0, 2, 3, 5, 7, 8, 10], parentOffset: -3 },
  'natural-minor': { steps: heptatonic, semitones: [0, 2, 3, 5, 7, 8, 10], parentOffset: -3 },
  locrian: { steps: heptatonic, semitones: [0, 1, 3, 5, 6, 8, 10], parentOffset: -5 },
  'harmonic-minor': { steps: heptatonic, semitones: [0, 2, 3, 5, 7, 8, 11], parentOffset: -3 },
  'melodic-minor': { steps: heptatonic, semitones: [0, 2, 3, 5, 7, 9, 11], parentOffset: -3 },
  'major-pentatonic': { steps: [0, 1, 2, 4, 5], semitones: [0, 2, 4, 7, 9], parentOffset: 0 },
  'minor-pentatonic': { steps: [0, 2, 3, 4, 6], semitones: [0, 3, 5, 7, 10], parentOffset: -3 },
  // do–me–fa–fi–sol–te, as Open Music Theory spells it.
  blues: { steps: [0, 2, 3, 3, 4, 6], semitones: [0, 3, 5, 6, 7, 10], parentOffset: -3 },
  'whole-tone': { steps: [0, 1, 2, 3, 4, 5], semitones: [0, 2, 4, 6, 8, 10] },
  'octatonic-hw': { steps: [0, 1, 2, 2, 3, 4, 5, 6], semitones: [0, 1, 3, 4, 6, 7, 9, 10] },
  'octatonic-wh': { steps: [0, 1, 2, 3, 4, 5, 5, 6], semitones: [0, 2, 3, 5, 6, 8, 9, 11] },
  // Alternating minor seconds and minor thirds: C D♭ E F A♭ A.
  hexatonic: { steps: [0, 1, 2, 3, 5, 5], semitones: [0, 1, 4, 5, 8, 9] },
  // Lydian with a lowered seventh: C D E F♯ G A B♭.
  acoustic: { steps: heptatonic, semitones: [0, 2, 4, 6, 7, 9, 10] },
};

export const scaleTypes = [...Object.keys(scales), 'chromatic'];

/**
 * Builds a scale from `tonic` up to the tonic an octave higher (inclusive). Descending melodic
 * minor uses the natural minor; the chromatic scale uses sharps up and flats down.
 */
export function buildScale(
  tonic: Pitch,
  type: ScaleType,
  direction: 'ascending' | 'descending' = 'ascending',
): Pitch[] {
  const top = { ...tonic, octave: tonic.octave + 1 };
  if (type === 'chromatic') {
    const inner = Array.from({ length: 11 }, (_, i) =>
      spellMidi(midi(tonic) + i + 1, direction === 'descending'),
    );
    const notes = [tonic, ...inner, top];
    return direction === 'ascending' ? notes : notes.reverse();
  }
  const pattern = scales[type === 'melodic-minor' && direction === 'descending' ? 'aeolian' : type];
  const notes = pattern.steps.map((step, i) => {
    const pitch = spellAt(staffStep(tonic) + step, midi(tonic) + pattern.semitones[i]);
    if (!pitch) throw new Error(`Cannot spell ${type} on this tonic`);
    return pitch;
  });
  notes.push(top);
  return direction === 'ascending' ? notes : notes.reverse();
}

export function scaleSemitones(type: ScaleType): number[] {
  return type === 'chromatic' ? Array.from({ length: 12 }, (_, i) => i) : scales[type].semitones;
}

// Keys

export type Mode = 'major' | 'minor';

export interface Key {
  tonic: Pick<Pitch, 'letter' | 'alter'>;
  mode: Mode;
}

const fifthsOfLetter = [0, 2, 4, -1, 1, 3, 5];
const lettersByFifths = [3, 0, 4, 1, 5, 2, 6];

/** Position on the circle of fifths: C = 0, G = 1, F = -1, F♯ = 6, B♭ = -2. */
export function fifths(name: Pick<Pitch, 'letter' | 'alter'>): number {
  return fifthsOfLetter[name.letter] + 7 * name.alter;
}

function nameAtFifths(position: number): Pick<Pitch, 'letter' | 'alter'> {
  return { letter: lettersByFifths[mod(position + 1, 7)], alter: Math.floor((position + 1) / 7) };
}

/** Sharps as positive numbers, flats as negative. */
export function keySignature(key: Key): number {
  return fifths(key.tonic) - (key.mode === 'minor' ? 3 : 0);
}

export function keyFromSignature(signature: number, mode: Mode): Key {
  return { tonic: nameAtFifths(signature + (mode === 'minor' ? 3 : 0)), mode };
}

/** Accidentals of a key signature in order, as letter indices. */
export function signatureLetters(signature: number): number[] {
  const order = signature >= 0 ? [3, 0, 4, 1, 5, 2, 6] : [6, 2, 5, 1, 4, 0, 3];
  return order.slice(0, Math.abs(signature));
}

/** Keys whose signature has at most `maxAccidentals` sharps or flats. */
export function keysWithin(maxAccidentals: number, mode: Mode): Key[] {
  const keys: Key[] = [];
  for (let signature = -maxAccidentals; signature <= maxAccidentals; signature += 1)
    keys.push(keyFromSignature(signature, mode));
  return keys;
}

export function relativeKey(key: Key): Key {
  return keyFromSignature(keySignature(key), key.mode === 'major' ? 'minor' : 'major');
}

export function parallelKey(key: Key): Key {
  return { tonic: key.tonic, mode: key.mode === 'major' ? 'minor' : 'major' };
}

const accidentalZh: Record<number, string> = {
  [-2]: '重降',
  [-1]: '降',
  0: '',
  1: '升',
  2: '重升',
};
const lettersZh = 'CDEFGAB';

export function pitchNameZh(name: Pick<Pitch, 'letter' | 'alter'>): string {
  return `${accidentalZh[name.alter] ?? ''}${lettersZh[name.letter]}`;
}

export function keyNameZh(key: Key): string {
  return `${pitchNameZh(key.tonic)}${key.mode === 'major' ? '大调' : '小调'}`;
}

/**
 * A scale degree such as `"5"`, `"b6"` or `"#7"`, relative to the key's own diatonic scale
 * (major, or natural minor in minor keys). The minor leading tone is `"#7"`.
 */
export function degreePitch(key: Key, degree: string, octave = 4): Pitch {
  const match = /^(b|#)?([1-7])$/.exec(degree);
  if (!match) throw new Error(`Invalid scale degree: ${degree}`);
  const index = Number(match[2]) - 1;
  const pattern = scales[key.mode === 'major' ? 'major' : 'natural-minor'];
  const tonic = { ...key.tonic, octave };
  const alteration = match[1] === 'b' ? -1 : match[1] === '#' ? 1 : 0;
  const pitch = spellAt(
    staffStep(tonic) + index,
    midi(tonic) + pattern.semitones[index] + alteration,
  );
  if (!pitch) throw new Error(`Cannot spell degree ${degree}`);
  return pitch;
}

export const degreeNamesZh = ['主音', '上主音', '中音', '下属音', '属音', '下中音', '导音'];
