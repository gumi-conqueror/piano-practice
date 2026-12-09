import { formatPitch, midi, staffStep, type Pitch } from '../theory/pitch.ts';
import type { Params } from './params.ts';
import { shuffle, type Random } from './random.ts';
import type { Answer, Blueprint, Clef, Display } from './types.ts';

/** What an engine produces; the registry adds the prompt text and the difficulty score. */
export interface Generated {
  values: Record<string, string>;
  display: Display;
  answer: Answer;
  features: Record<string, number>;
}

export type Engine = (params: Params, blueprint: Blueprint, random: Random) => Generated;

export const accidentalNames = ['natural', 'sharp', 'flat', 'double-sharp', 'double-flat'] as const;
export type AccidentalName = (typeof accidentalNames)[number];
const alterOf: Record<AccidentalName, number> = {
  natural: 0,
  sharp: 1,
  flat: -1,
  'double-sharp': 2,
  'double-flat': -2,
};

export function allowedAlters(names: readonly AccidentalName[]): number[] {
  return names.map((name) => alterOf[name]);
}

/** Every spelled pitch between `low` and `high` (by sound) using the allowed accidentals. */
export function pitchesBetween(low: Pitch, high: Pitch, alters: readonly number[]): Pitch[] {
  const result: Pitch[] = [];
  for (let octave = low.octave - 1; octave <= high.octave + 1; octave += 1)
    for (let letter = 0; letter < 7; letter += 1)
      for (const alter of alters) {
        const pitch = { letter, alter, octave };
        if (midi(pitch) >= midi(low) && midi(pitch) <= midi(high)) result.push(pitch);
      }
  return result;
}

const bottomLine: Record<Clef, number> = { treble: 30, bass: 18, alto: 24, tenor: 22 };

export function ledgerLines(pitch: Pitch, clef: Clef): number {
  const step = staffStep(pitch);
  const bottom = bottomLine[clef];
  const top = bottom + 8;
  if (step < bottom) return Math.floor((bottom - step) / 2);
  if (step > top) return Math.floor((step - top) / 2);
  return 0;
}

export const clefNamesZh: Record<Clef, string> = {
  treble: '高音谱号',
  bass: '低音谱号',
  alto: '中音谱号',
  tenor: '次中音谱号',
};

export function name(pitch: Pitch): string {
  return formatPitch(pitch, true);
}

/** A multiple-choice answer with up to three distinct distractors in random order. */
export function choice(correct: string, distractors: readonly string[], random: Random): Answer {
  const others = shuffle(
    [...new Set(distractors)].filter((item) => item !== correct),
    random,
  ).slice(0, 3);
  const options = shuffle([correct, ...others], random);
  return { kind: 'choice', options, correct: options.indexOf(correct) };
}

/** Keyboard answer for notes; the blueprint's response decides order. */
export function notesAnswer(
  blueprint: Blueprint,
  pitches: Pitch[],
  options: { octave: 'exact' | 'class'; bass?: number; ignore?: number[] },
): Answer {
  const order =
    blueprint.response === 'keyboard-chord' || blueprint.response === 'keyboard-note'
      ? 'set'
      : 'sequence';
  return { kind: 'notes', pitches, order, ...options };
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Replaces `{name}` with generated values; unknown names stay visible for the data test. */
export function fillPrompt(template: string, values: Record<string, string>): string {
  return template.replace(
    /\{([A-Za-z][A-Za-z0-9]*)\}/g,
    (whole: string, key: string) => values[key] ?? whole,
  );
}
