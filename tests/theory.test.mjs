import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatPitch, midi, parsePitch, spellMidi } from '../src/theory/pitch.ts';
import {
  intervalBetween,
  intervalNameZh,
  invertInterval,
  parseInterval,
  semitones,
  transpose,
} from '../src/theory/interval.ts';
import {
  buildScale,
  degreePitch,
  keyFromSignature,
  keyNameZh,
  keySignature,
  relativeKey,
  signatureLetters,
} from '../src/theory/scale.ts';
import { identifyChord, realizeRoman, voiceChord } from '../src/theory/chord.ts';
import {
  intervalClassVector,
  normalOrder,
  primeForm,
  rowForm,
  rowLabels,
  rowMatrix,
} from '../src/theory/post-tonal.ts';

const p = parsePitch;
const names = (pitches) => pitches.map((pitch) => formatPitch(pitch)).join(' ');
const key = (text, mode) => ({ tonic: p(`${text}4`), mode });

test('pitches parse, sound and spell', () => {
  assert.equal(midi(p('C4')), 60);
  assert.equal(midi(p('A4')), 69);
  assert.equal(midi(p('B#3')), 60);
  assert.equal(midi(p('Cb4')), 59);
  assert.equal(midi(p('Fx5')), 79);
  assert.equal(formatPitch(p('Ebb4'), true), 'E𝄫4');
  assert.equal(formatPitch(spellMidi(61)), 'C#4');
  assert.equal(formatPitch(spellMidi(61, true)), 'Db4');
  assert.throws(() => p('H4'));
});

test('intervals are measured by staff steps and semitones', () => {
  const cases = [
    ['C4', 'E4', 'M3'],
    ['E4', 'C5', 'm6'],
    ['C4', 'F#4', 'A4'],
    ['C4', 'Gb4', 'd5'],
    ['B3', 'F4', 'd5'],
    ['C4', 'E5', 'M10'],
    ['D4', 'C#5', 'M7'],
    ['C#4', 'Bb4', 'd7'],
  ];
  for (const [from, to, expected] of cases) {
    const result = intervalBetween(p(from), p(to));
    assert.equal(`${result.interval.quality}${result.interval.size}`, expected, `${from}–${to}`);
    assert.equal(semitones(result.interval), midi(p(to)) - midi(p(from)));
  }
  assert.equal(intervalBetween(p('G4'), p('C4')).direction, -1);
  assert.equal(intervalNameZh(parseInterval('A4')), '增四度');
  assert.equal(intervalNameZh(parseInterval('m10')), '小十度');
  assert.throws(() => parseInterval('P3'));
  assert.throws(() => parseInterval('M5'));
});

test('transposition keeps spelling, and inversion swaps qualities', () => {
  assert.equal(formatPitch(transpose(p('E4'), parseInterval('M3'))), 'G#4');
  assert.equal(formatPitch(transpose(p('Db4'), parseInterval('M3'), -1)), 'Bbb3');
  assert.equal(formatPitch(transpose(p('F#4'), parseInterval('d7'))), 'Eb5');
  assert.equal(transpose(p('Bx4'), parseInterval('A3')), null);
  for (const [from, to] of [
    ['M3', 'm6'],
    ['A4', 'd5'],
    ['P5', 'P4'],
    ['m2', 'M7'],
    ['P8', 'P1'],
    ['P1', 'P8'],
  ]) {
    const inverted = invertInterval(parseInterval(from));
    assert.equal(`${inverted.quality}${inverted.size}`, to);
  }
});

test('scales follow the letter pattern and their defining semitones', () => {
  assert.equal(names(buildScale(p('D4'), 'major')), 'D4 E4 F#4 G4 A4 B4 C#5 D5');
  assert.equal(names(buildScale(p('A4'), 'harmonic-minor')), 'A4 B4 C5 D5 E5 F5 G#5 A5');
  assert.equal(
    names(buildScale(p('A4'), 'melodic-minor', 'descending')),
    'A5 G5 F5 E5 D5 C5 B4 A4',
  );
  assert.equal(names(buildScale(p('C4'), 'blues')), 'C4 Eb4 F4 F#4 G4 Bb4 C5');
  assert.equal(names(buildScale(p('C4'), 'octatonic-hw')), 'C4 Db4 Eb4 E4 F#4 G4 A4 Bb4 C5');
  assert.equal(names(buildScale(p('C4'), 'whole-tone')), 'C4 D4 E4 F#4 G#4 A#4 C5');
  assert.equal(names(buildScale(p('D4'), 'dorian')), 'D4 E4 F4 G4 A4 B4 C5 D5');
  assert.equal(names(buildScale(p('C4'), 'chromatic', 'descending')).split(' ')[2], 'Bb4');
});

test('keys, signatures and degrees', () => {
  assert.equal(keySignature(key('D', 'major')), 2);
  assert.equal(keySignature(key('C', 'minor')), -3);
  assert.equal(keyNameZh(keyFromSignature(-2, 'major')), '降B大调');
  assert.equal(keyNameZh(keyFromSignature(3, 'minor')), '升F小调');
  assert.deepEqual(signatureLetters(3), [3, 0, 4]);
  assert.deepEqual(signatureLetters(-2), [6, 2]);
  assert.equal(keyNameZh(relativeKey(key('A', 'minor'))), 'C大调');
  assert.equal(formatPitch(degreePitch(key('A', 'minor'), '#7')), 'G#5');
  assert.equal(formatPitch(degreePitch(key('Eb', 'major'), 'b6')), 'Cb5');
});

test('chords voice from the bass and are recognized from keys', () => {
  assert.equal(names(voiceChord(p('C4'), 'major', 1)), 'E4 G4 C5');
  assert.equal(names(voiceChord(p('B3'), 'half-diminished-7')), 'B3 D4 F4 A4');
  assert.equal(names(voiceChord(p('F#3'), 'diminished-7', 3)), 'Eb4 F#4 A4 C5');
  assert.deepEqual(identifyChord([64, 67, 72]), { rootPc: 0, quality: 'major', inversion: 1 });
  assert.deepEqual(identifyChord([62, 65, 69, 72]), {
    rootPc: 2,
    quality: 'minor-7',
    inversion: 0,
  });
  assert.equal(identifyChord([60, 61, 62]), null);
});

test('Roman numerals follow the book: case, symbols, figures and chromatic chords', () => {
  const C = key('C', 'major');
  const a = key('A', 'minor');
  const realized = (k, numeral, style) => names(realizeRoman(k, numeral, { style }).pitches);
  assert.equal(realizeRoman(C, 'V7').quality, 'dominant-7');
  assert.equal(realizeRoman(C, 'IV7').quality, 'major-7');
  assert.equal(realizeRoman(C, 'ii7').quality, 'minor-7');
  assert.equal(realizeRoman(a, 'VII7').quality, 'dominant-7');
  assert.equal(realizeRoman(C, 'I7', { style: 'blues' }).quality, 'dominant-7');
  assert.equal(realized(a, 'viio7'), 'G#3 B3 D4 F4');
  assert.equal(realized(a, 'VII'), 'G3 B3 D4');
  assert.equal(realized(C, 'V65/V'), 'F#3 A3 C4 D4');
  assert.equal(realized(C, 'V7/ii'), 'A3 C#4 E4 G4');
  assert.equal(realized(C, 'bII6'), 'F3 Ab3 Db4');
  assert.equal(realized(C, 'N6'), 'F3 Ab3 Db4');
  assert.equal(realized(C, 'iv'), 'F3 Ab3 C4');
  assert.equal(realized(C, 'Ger+6'), 'Ab3 C4 Eb4 F#4');
  assert.equal(realized(C, 'Fr+6'), 'Ab3 C4 D4 F#4');
  assert.equal(realized(a, 'It+6'), 'F3 A3 D#4');
  assert.equal(realized(C, 'V64'), 'G3 C4 E4');
  assert.equal(realized(C, 'CTo7'), 'C3 D#3 F#3 A3');
  assert.equal(realized(C, 'CT+6'), 'C3 D#3 F#3 Ab3');
  assert.equal(realized(C, 'Ger+6/V'), 'Eb3 G3 Bb3 C#4');
  assert.equal(realized(C, 'viio7/bV'), 'F3 Ab3 Cb4 Ebb4');
  assert.equal(realized(C, '#IV'), 'F#3 A#3 C#4');
  assert.equal(realized(C, 'CTo7/V'), 'G3 A#3 C#4 E4');
  assert.equal(realizeRoman(C, 'V7/V').chromatic, true);
  assert.equal(realizeRoman(a, 'V').chromatic, false);
  assert.equal(realizeRoman(C, 'V+7').quality, 'augmented-minor-7');
  assert.equal(realized(C, 'V+7'), 'G3 B3 D#4 F4');
  assert.equal(realized(C, 'V9'), 'G3 B3 D4 F4 A4');
  assert.equal(realized(key('A', 'minor'), 'V9'), 'E3 G#3 B3 D4 F4');
  assert.equal(realized(C, 'V13'), 'G3 B3 D4 F4 A4 E5');
  assert.throws(() => realizeRoman(C, 'ii9'));
});

test('pitch-class sets follow the book: normal order, Rahn prime form, IC vector', () => {
  assert.deepEqual(normalOrder([8, 9, 3]), [3, 8, 9]);
  assert.deepEqual(primeForm([0, 4, 7]), [0, 3, 7]);
  assert.deepEqual(primeForm([0, 1, 5, 6, 8]), [0, 1, 5, 6, 8]);
  assert.deepEqual(primeForm([0, 2, 3, 6, 7, 9]), [0, 2, 3, 6, 7, 9]);
  assert.deepEqual(primeForm([0, 1, 3, 7, 8], 'forte'), [0, 1, 3, 7, 8]);
  assert.deepEqual(intervalClassVector([0, 1, 4, 6]), [1, 1, 1, 1, 1, 1]);
});

test('twelve-tone forms use P0 on C by default; I0 shares its first pc', () => {
  const row = [2, 1, 5, 9, 10, 6, 4, 8, 7, 3, 11, 0];
  assert.deepEqual(rowForm(row, 'P', 0), [0, 11, 3, 7, 8, 4, 2, 6, 5, 1, 9, 10]);
  assert.deepEqual(rowForm(row, 'I', 0), [0, 1, 9, 5, 4, 8, 10, 6, 7, 11, 3, 2]);
  assert.deepEqual(rowForm(row, 'R', 0), [10, 9, 1, 5, 6, 2, 4, 8, 7, 3, 11, 0]);
  assert.deepEqual(rowForm(row, 'P', 0, 'first-pc'), row);
  assert.ok(rowLabels(row, rowForm(row, 'RI', 5)).includes('RI5'));
  const matrix = rowMatrix(row);
  assert.deepEqual(matrix[0], rowForm(row, 'P', 0));
  assert.deepEqual(
    matrix.map((line) => line[0]),
    rowForm(row, 'I', 0),
  );
});
