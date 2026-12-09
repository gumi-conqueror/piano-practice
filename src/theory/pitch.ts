// Spelled pitches. A spelling (letter + accidental) matters for notation and interval names;
// the keyboard only reports MIDI numbers, so grading compares `midi()` or `pitchClass()`.

export const letterNames = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const naturalSemitones = [0, 2, 4, 5, 7, 9, 11];

export interface Pitch {
  /** 0–6 for C–B. */
  letter: number;
  /** Semitones added by the accidental: -2 (double flat) to 2 (double sharp). */
  alter: number;
  /** ASPN octave; C4 is middle C. */
  octave: number;
}

export function mod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

const accidentalText: Record<string, number> = { bb: -2, b: -1, '': 0, '#': 1, x: 2, '##': 2 };

/** Parses ASPN with ASCII accidentals: `C4`, `F#3`, `Bb2`, `Fx5`, `Ebb4`. */
export function parsePitch(text: string): Pitch {
  const match = /^([A-G])(bb|b|##|#|x)?(-?\d)$/.exec(text);
  if (!match) throw new Error(`Invalid pitch: ${text}`);
  const [, letter = 'C', accidental = '', octave = '4'] = match;
  return {
    letter: 'CDEFGAB'.indexOf(letter),
    alter: accidentalText[accidental] ?? 0,
    octave: Number(octave),
  };
}

const asciiAccidentals: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 0: '', 1: '#', 2: 'x' };
const unicodeAccidentals: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' };

/** `C#` style name without octave; `unicode` uses ♯ ♭ 𝄪 𝄫 for display. */
export function pitchName(pitch: Pick<Pitch, 'letter' | 'alter'>, unicode = false): string {
  const accidentals = unicode ? unicodeAccidentals : asciiAccidentals;
  return `${letterNames[pitch.letter]}${accidentals[pitch.alter] ?? '?'}`;
}

export function formatPitch(pitch: Pitch, unicode = false): string {
  return `${pitchName(pitch, unicode)}${pitch.octave}`;
}

export function midi(pitch: Pitch): number {
  return 12 * (pitch.octave + 1) + naturalSemitones[pitch.letter] + pitch.alter;
}

export function pitchClass(pitch: Pick<Pitch, 'letter' | 'alter'>): number {
  return mod(naturalSemitones[pitch.letter] + pitch.alter, 12);
}

/** Staff position counted in letter steps: C4 = 28, D4 = 29. */
export function staffStep(pitch: Pitch): number {
  return pitch.octave * 7 + pitch.letter;
}

/** Spells `targetMidi` on the letter at `step`, or null when that needs more than a double accidental. */
export function spellAt(step: number, targetMidi: number): Pitch | null {
  const letter = mod(step, 7);
  const octave = Math.floor(step / 7);
  const alter = targetMidi - midi({ letter, alter: 0, octave });
  return Math.abs(alter) <= 2 ? { letter, alter, octave } : null;
}

/** The usual name for a played key: naturals, otherwise a sharp or a flat. */
export function spellMidi(value: number, preferFlats = false): Pitch {
  const octave = Math.floor(value / 12) - 1;
  const pc = mod(value, 12);
  const natural = naturalSemitones.indexOf(pc);
  if (natural >= 0) return { letter: natural, alter: 0, octave };
  return preferFlats
    ? { letter: naturalSemitones.indexOf(pc + 1), alter: -1, octave }
    : { letter: naturalSemitones.indexOf(pc - 1), alter: 1, octave };
}

/** VexFlow key string such as `c#/4`; accidental glyphs are separate VexFlow modifiers. */
export function vexflowKey(pitch: Pitch): string {
  const accidental = { [-2]: 'bb', [-1]: 'b', 0: '', 1: '#', 2: '##' }[pitch.alter] ?? '';
  return `${letterNames[pitch.letter].toLowerCase()}${accidental}/${pitch.octave}`;
}
