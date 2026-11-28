// Practice settings and question generation. Pure data: no DOM or Vue, so Node tests import it.

export type Mode = 'read' | 'listen';
export type Rhythm = 'whole' | 'quarter' | 'eighth' | 'mixed';
export type Range = 'five' | 'octave';
export type Interval = 'step' | 'third' | 'fifth';
export type Timing = 'off' | 'loose' | 'strict';

export interface Settings {
  mode: Mode;
  rhythm: Rhythm;
  range: Range;
  interval: Interval;
  /** Demonstration tempo and the reference for timing checks, in quarter notes per minute. */
  tempo: number;
  timing: Timing;
  autoNext: boolean;
  showNames: boolean;
  referenceTone: boolean;
  /** Sound MIDI input through the app. Off by default because digital pianos have their own. */
  monitor: boolean;
}

export const defaultSettings: Settings = {
  mode: 'read',
  rhythm: 'quarter',
  range: 'five',
  interval: 'third',
  tempo: 80,
  timing: 'off',
  autoNext: true,
  showNames: false,
  referenceTone: true,
  monitor: false,
};

/** Allowed onset and key-duration deviation for each timing level. */
export const timingToleranceMs: Record<Exclude<Timing, 'off'>, number> = {
  loose: 200,
  strict: 100,
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Restores saved settings field by field. Missing or invalid fields use the defaults. */
export function parseSettings(value: unknown): Settings {
  const saved = isRecord(value) ? value : {};
  const d = defaultSettings;
  const tempo = saved.tempo;
  return {
    mode: oneOf(saved.mode, ['read', 'listen'], d.mode),
    rhythm: oneOf(saved.rhythm, ['whole', 'quarter', 'eighth', 'mixed'], d.rhythm),
    range: oneOf(saved.range, ['five', 'octave'], d.range),
    interval: oneOf(saved.interval, ['step', 'third', 'fifth'], d.interval),
    tempo:
      typeof tempo === 'number' && Number.isInteger(tempo) && tempo >= 40 && tempo <= 160
        ? tempo
        : d.tempo,
    timing: oneOf(saved.timing, ['off', 'loose', 'strict'], d.timing),
    autoNext: flag(saved.autoNext, d.autoNext),
    showNames: flag(saved.showNames, d.showNames),
    referenceTone: flag(saved.referenceTone, d.referenceTone),
    monitor: flag(saved.monitor, d.monitor),
  };
}

/** One notated note. `start` and `beats` count quarter notes from the start of the bar. */
export interface Note {
  midi: number;
  start: number;
  beats: number;
}

export interface Question {
  tempo: number;
  notes: Note[];
}

const pitches: Record<Range, number[]> = {
  five: [60, 62, 64, 65, 67],
  octave: [60, 62, 64, 65, 67, 69, 71, 72],
};
const maxSteps: Record<Interval, number> = { step: 1, third: 2, fifth: 4 };
const rhythms: Record<Exclude<Rhythm, 'mixed'>, number[]> = {
  whole: [4],
  quarter: [1, 1, 1, 1],
  eighth: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
};
// Each template fills one 4/4 bar with half, quarter and eighth notes.
const mixedRhythms = [
  [2, 1, 1],
  [1, 1, 0.5, 0.5, 1],
  [0.5, 0.5, 1, 2],
  [1, 0.5, 0.5, 1, 1],
  [0.5, 0.5, 0.5, 0.5, 1, 1],
];

/**
 * Generates one 4/4 bar on C-major white keys. Adjacent notes move at most the selected
 * number of scale steps. The same settings and seed always produce the same bar.
 */
export function generateQuestion(
  settings: Pick<Settings, 'rhythm' | 'range' | 'interval' | 'tempo'>,
  seed: number,
): Question {
  // mulberry32: small, fast and well mixed even for neighboring seeds.
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const scale = pitches[settings.range];
  const steps = maxSteps[settings.interval];
  const rhythm =
    settings.rhythm === 'mixed'
      ? mixedRhythms[Math.floor(random() * mixedRhythms.length)]
      : rhythms[settings.rhythm];
  let position = Math.floor(random() * scale.length);
  let start = 0;
  const notes = rhythm.map((beats, index) => {
    if (index > 0) {
      const move = Math.floor(random() * (2 * steps + 1)) - steps;
      position = Math.min(scale.length - 1, Math.max(0, position + move));
    }
    const note = { midi: scale[position], start, beats };
    start += beats;
    return note;
  });
  return { tempo: settings.tempo, notes };
}

const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export function noteName(midi: number): string {
  return `${names[midi % 12]}${Math.floor(midi / 12) - 1}`;
}
