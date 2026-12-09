import { parseInterval, semitones, transpose } from './interval.ts';
import { midi, mod, pitchClass, pitchName, type Pitch } from './pitch.ts';
import { degreePitch, pitchNameZh, type Key } from './scale.ts';

export type ChordQuality =
  | 'major'
  | 'minor'
  | 'diminished'
  | 'augmented'
  | 'dominant-7'
  | 'major-7'
  | 'minor-7'
  | 'half-diminished-7'
  | 'diminished-7'
  | 'minor-major-7'
  | 'augmented-major-7'
  | 'augmented-minor-7';

const qualityIntervals: Record<ChordQuality, string[]> = {
  major: ['P1', 'M3', 'P5'],
  minor: ['P1', 'm3', 'P5'],
  diminished: ['P1', 'm3', 'd5'],
  augmented: ['P1', 'M3', 'A5'],
  'dominant-7': ['P1', 'M3', 'P5', 'm7'],
  'major-7': ['P1', 'M3', 'P5', 'M7'],
  'minor-7': ['P1', 'm3', 'P5', 'm7'],
  'half-diminished-7': ['P1', 'm3', 'd5', 'm7'],
  'diminished-7': ['P1', 'm3', 'd5', 'd7'],
  'minor-major-7': ['P1', 'm3', 'P5', 'M7'],
  'augmented-major-7': ['P1', 'M3', 'A5', 'M7'],
  'augmented-minor-7': ['P1', 'M3', 'A5', 'm7'],
};

export const chordQualities: ChordQuality[] = [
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
  'augmented-minor-7',
];

export const qualityNamesZh: Record<ChordQuality, string> = {
  major: '大三和弦',
  minor: '小三和弦',
  diminished: '减三和弦',
  augmented: '增三和弦',
  'dominant-7': '属七和弦',
  'major-7': '大七和弦',
  'minor-7': '小七和弦',
  'half-diminished-7': '半减七和弦',
  'diminished-7': '减七和弦',
  'minor-major-7': '小大七和弦',
  'augmented-major-7': '增大七和弦',
  'augmented-minor-7': '增小七和弦',
};

export const inversionNamesZh = ['原位', '第一转位', '第二转位', '第三转位'];

export function isSeventh(quality: ChordQuality): boolean {
  return qualityIntervals[quality].length === 4;
}

/** A sounding chord: spelled pitches from the bass up. */
export interface Voicing {
  pitches: Pitch[];
}

/** Root-position chord tones stacked from `root`. */
export function chordTones(root: Pitch, quality: ChordQuality): Pitch[] {
  return qualityIntervals[quality].map((text) => {
    const pitch = transpose(root, parseInterval(text));
    if (!pitch) throw new Error('Chord tone needs more than a double accidental');
    return pitch;
  });
}

/** Close position with chord tone `inversion` in the bass. */
export function voiceChord(root: Pitch, quality: ChordQuality, inversion = 0): Pitch[] {
  const tones = chordTones(root, quality);
  if (inversion < 0 || inversion >= tones.length) throw new Error('Inversion out of range');
  const rotated = [...tones.slice(inversion), ...tones.slice(0, inversion)];
  const bass = rotated[0];
  return rotated.map((pitch, index) => {
    if (index === 0) return pitch;
    let raised = pitch;
    while (midi(raised) <= midi(bass)) raised = { ...raised, octave: raised.octave + 1 };
    return raised;
  });
}

const symbolSuffix: Record<ChordQuality, string> = {
  major: '',
  minor: 'mi',
  diminished: 'o',
  augmented: '+',
  'dominant-7': '7',
  'major-7': 'ma7',
  'minor-7': 'mi7',
  'half-diminished-7': 'ø7',
  'diminished-7': 'o7',
  'minor-major-7': 'mi(ma7)',
  'augmented-major-7': '+ma7',
  'augmented-minor-7': '+7',
};

/** Chord symbol in Open Music Theory's style: `C`, `B♭mi`, `F♯o7`, `Cmi/E♭`. */
export function chordSymbol(root: Pitch, quality: ChordQuality, bass?: Pitch): string {
  const slash = bass && pitchClass(bass) !== pitchClass(root) ? `/${pitchName(bass, true)}` : '';
  return `${pitchName(root, true)}${symbolSuffix[quality]}${slash}`;
}

/** Figured-bass figures for an inversion: 5/3, 6, 6/4 for triads; 7, 6/5, 4/3, 4/2 for sevenths. */
export function figuresFor(seventh: boolean, inversion: number): string {
  return (seventh ? ['7', '6/5', '4/3', '4/2'] : ['5/3', '6', '6/4'])[inversion] ?? '';
}

export function chordNameZh(root: Pitch, quality: ChordQuality, inversion = 0): string {
  const suffix = inversion > 0 ? `（${inversionNamesZh[inversion]}）` : '';
  return `${pitchNameZh(root)} ${qualityNamesZh[quality]}${suffix}`;
}

/** Recognizes a played chord by pitch classes and bass; null when it is not a known quality. */
export function identifyChord(
  midis: readonly number[],
): { rootPc: number; quality: ChordQuality; inversion: number } | null {
  if (midis.length === 0) return null;
  const pcs = new Set(midis.map((value) => mod(value, 12)));
  const bass = mod(Math.min(...midis), 12);
  let best: { rootPc: number; quality: ChordQuality; inversion: number } | null = null;
  for (const quality of chordQualities) {
    const offsets = qualityIntervals[quality].map((text) => semitones(parseInterval(text)));
    if (offsets.length !== pcs.size) continue;
    for (let rootPc = 0; rootPc < 12; rootPc += 1) {
      const template = offsets.map((offset) => mod(rootPc + offset, 12));
      if (!template.every((pc) => pcs.has(pc))) continue;
      const inversion = template.indexOf(bass);
      // Symmetric chords match several roots; prefer the reading with the bass as root.
      if (!best || inversion < best.inversion) best = { rootPc, quality, inversion };
    }
  }
  return best;
}

// Roman numerals

export interface RomanOptions {
  /** `blues`: every uppercase seventh is a dominant seventh, as in a twelve-bar blues. */
  style?: 'classical' | 'blues';
}

/** A Roman numeral realized in a key; `quality` and `root` are absent for augmented sixths. */
export interface RomanChord {
  numeral: string;
  pitches: Pitch[];
  root?: Pitch;
  quality?: ChordQuality;
  inversion: number;
  chromatic: boolean;
  /** Tones a player may leave out, such as the fifth and ninth of V13. */
  optional?: Pitch[];
}

const numeralPattern =
  /^(b|#)?(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(o|ø|\+)?(7|65|43|42|2|6|64|9|13)?$/;
const numeralDegrees = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

function degreeOf(numeral: string): number {
  return numeralDegrees.indexOf(numeral.toLowerCase()) + 1;
}

function rootOf(key: Key, numeral: string, prefix: string | undefined, octave: number): Pitch {
  const degree = degreeOf(numeral);
  // In minor, a lowercase vii is built on the raised leading tone; uppercase VII on the subtonic.
  const raised = key.mode === 'minor' && degree === 7 && numeral === numeral.toLowerCase();
  const alteration = prefix ?? (raised ? '#' : '');
  // Keep the root's letter in the requested octave so the bass stays in a fixed register.
  return { ...degreePitch(key, `${alteration}${degree}`, octave), octave };
}

function figureInversion(figure: string): { seventh: boolean; inversion: number } {
  const table: Record<string, { seventh: boolean; inversion: number }> = {
    '': { seventh: false, inversion: 0 },
    '6': { seventh: false, inversion: 1 },
    '64': { seventh: false, inversion: 2 },
    '7': { seventh: true, inversion: 0 },
    '65': { seventh: true, inversion: 1 },
    '43': { seventh: true, inversion: 2 },
    '42': { seventh: true, inversion: 3 },
    '2': { seventh: true, inversion: 3 },
  };
  return table[figure] ?? { seventh: false, inversion: 0 };
}

function placeAbove(bass: Pitch, upper: Pitch[]): Pitch[] {
  return [
    bass,
    ...upper.map((pitch) => {
      let placed = { ...pitch, octave: bass.octave };
      while (midi(placed) <= midi(bass)) placed = { ...placed, octave: placed.octave + 1 };
      return placed;
    }),
  ].sort((a, b) => midi(a) - midi(b));
}

function above(tonic: Pitch, interval: string): Pitch {
  const pitch = transpose(tonic, parseInterval(interval));
  if (!pitch) throw new Error('Cannot spell chord tone');
  return pitch;
}

/**
 * Realizes a Roman numeral in a key, bass in octave 3, upper voices in close position.
 * Follows Open Music Theory's conventions: case and symbols give triad quality; a capital
 * numeral with 7 is a major seventh chord except V7 (and VII7 in minor); `V64` is the
 * cadential six-four; augmented sixths, CTo7 and CT+6 are built on their fixed scale degrees.
 */
export function realizeRoman(key: Key, numeral: string, options: RomanOptions = {}): RomanChord {
  const slash = /^(.+)\/(b|#)?(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)$/.exec(numeral);
  if (slash) {
    // Applied chords, including augmented sixths and common-tone chords (Ger+6/V, CTo7/V):
    // realize the chord in the key of its target, major for an uppercase target.
    const [, base = '', targetPrefix, target = 'I'] = slash;
    const local: Key = {
      tonic: rootOf(key, target, targetPrefix, 4),
      mode: target === target.toUpperCase() ? 'major' : 'minor',
    };
    return { ...realizeRoman(local, base, options), numeral, chromatic: true };
  }
  const tonic3 = { ...key.tonic, octave: 3 };
  const tonic4 = { ...key.tonic, octave: 4 };
  const special = /^(It|Fr|Ger)\+6$/.exec(numeral);
  if (special) {
    const bass = { ...above(tonic3, 'm6'), octave: 3 };
    const upper = [tonic4, above(tonic4, 'A4')];
    if (special[1] === 'Fr') upper.push(above(tonic4, 'M2'));
    if (special[1] === 'Ger') upper.push(above(tonic4, 'm3'));
    return { numeral, pitches: placeAbove(bass, upper), inversion: 0, chromatic: true };
  }
  if (numeral === 'CT+6') {
    // Same notes as a German sixth (le–do–ri–fi) over the common tone do, embellishing I.
    const upper = ['m6', 'A2', 'A4'].map((interval) => above(tonic4, interval));
    return { numeral, pitches: placeAbove(tonic3, upper), inversion: 0, chromatic: true };
  }
  if (numeral === 'CTo7') {
    const upper = ['A2', 'A4', 'M6'].map((interval) => above(tonic4, interval));
    return { numeral, pitches: placeAbove(tonic3, upper), inversion: 0, chromatic: true };
  }
  const parsed = numeralPattern.exec(numeral === 'N6' ? 'bII6' : numeral);
  if (!parsed) throw new Error(`Unsupported Roman numeral: ${numeral}`);
  const [, prefix, roman = 'I', symbol = '', figure = ''] = parsed;
  const uppercase = roman === roman.toUpperCase();
  const degree = degreeOf(roman);
  if (uppercase && degree === 5 && figure === '64' && !prefix && !symbol) {
    // Cadential six-four: dominant in the bass under a 6–4 suspension of the tonic triad.
    const bass = { ...degreePitch(key, '5', 3), octave: 3 };
    const upper = [degreePitch(key, '1', 4), degreePitch(key, '3', 4)];
    return { numeral, pitches: placeAbove(bass, upper), inversion: 2, chromatic: false };
  }
  if (figure === '9' || figure === '13') {
    // Extended dominants in root position: V7 plus a ninth (minor in minor keys), or plus a
    // thirteenth with the fifth and ninth optional and no eleventh.
    if (!uppercase || symbol) throw new Error(`Unsupported Roman numeral: ${numeral}`);
    const root = rootOf(key, roman, prefix, 3);
    const tones = chordTones(root, 'dominant-7');
    const minor = key.mode === 'minor';
    const ninth = above(root, minor ? 'm9' : 'M9');
    const pitches =
      figure === '9' ? [...tones, ninth] : [...tones, ninth, above(root, minor ? 'm13' : 'M13')];
    const optional = figure === '13' ? [tones[2], ninth] : [tones[2]];
    return { numeral, pitches, root, inversion: 0, chromatic: !isDiatonic(key, pitches), optional };
  }
  const { seventh, inversion } = figureInversion(figure);
  const root = rootOf(key, roman, prefix, 3);
  let quality: ChordQuality;
  if (symbol === 'ø') quality = 'half-diminished-7';
  else if (symbol === 'o') quality = seventh ? 'diminished-7' : 'diminished';
  // V+7: an augmented triad with a minor seventh (the augmented dominant seventh).
  else if (symbol === '+') quality = seventh ? 'augmented-minor-7' : 'augmented';
  else if (!seventh) quality = uppercase ? 'major' : 'minor';
  else if (!uppercase) quality = 'minor-7';
  else {
    const dominant =
      options.style === 'blues' ||
      degree === 5 ||
      (degree === 7 && (key.mode === 'minor' || prefix === 'b'));
    quality = dominant ? 'dominant-7' : 'major-7';
  }
  if (quality === 'half-diminished-7' && !seventh) throw new Error(`ø needs a seventh: ${numeral}`);
  const voiced = voiceChord(root, quality, inversion);
  // Every bass sits in octave 3, so an inversion does not jump above the other chords' basses.
  const shift = 3 - voiced[0].octave;
  const pitches = voiced.map((pitch) => ({ ...pitch, octave: pitch.octave + shift }));
  const diatonic = isDiatonic(key, pitches);
  return { numeral, pitches, root, quality, inversion, chromatic: !diatonic };
}

/** Whether every pitch belongs to the key's scale (harmonic minor's leading tone counts in minor). */
export function isDiatonic(key: Key, pitches: readonly Pitch[]): boolean {
  const scale = ['1', '2', '3', '4', '5', '6', '7'].map((degree) => degreePitch(key, degree));
  if (key.mode === 'minor') scale.push(degreePitch(key, '#7'));
  return pitches.every((pitch) =>
    scale.some((tone) => tone.letter === pitch.letter && tone.alter === pitch.alter),
  );
}

export function pitchClasses(pitches: readonly Pitch[]): number[] {
  return [...new Set(pitches.map(pitchClass))];
}
