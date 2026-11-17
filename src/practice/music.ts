export type PracticeMode = 'read' | 'listen';
export type Pattern = 'single' | 'four' | 'eight' | 'mixed';
export type NoteRange = 'five' | 'octave';
export type MaxInterval = 'step' | 'third' | 'fifth';

export interface Settings {
  mode: PracticeMode;
  pattern: Pattern;
  range: NoteRange;
  maxInterval: MaxInterval;
  tempo: number;
  autoNext: boolean;
  feedbackMs: number;
  showNames: boolean;
  monitor: boolean;
  referenceTone: boolean;
  checkOnsets: boolean;
  checkDurations: boolean;
  timingToleranceMs: number;
}

export const defaultSettings: Settings = {
  mode: 'read',
  pattern: 'four',
  range: 'five',
  maxInterval: 'third',
  tempo: 80,
  autoNext: true,
  feedbackMs: 1000,
  showNames: false,
  monitor: false,
  referenceTone: true,
  checkOnsets: false,
  checkDurations: false,
  timingToleranceMs: 200,
};

export interface ScoreNote {
  midi: number;
  key: string;
  startBeat: number;
  beats: number;
  duration: 'w' | 'h' | 'q' | '8';
}

export interface Question {
  id: string;
  seed: number;
  generatorVersion: 1 | 2 | 3;
  tempo: number;
  notes: ScoreNote[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseSettings(value: unknown): Settings | null {
  if (!isRecord(value)) return null;
  const { mode, pattern, range, tempo, autoNext, feedbackMs, showNames, monitor, referenceTone } =
    value;
  // Earlier generators always limited adjacent pitches to a diatonic third.
  const maxInterval = value.maxInterval === undefined ? 'third' : value.maxInterval;
  // Saved v1 settings from before timing analysis keep their original free-tempo behavior.
  const checkOnsets = value.checkOnsets === undefined ? false : value.checkOnsets;
  const checkDurations = value.checkDurations === undefined ? false : value.checkDurations;
  const timingToleranceMs = value.timingToleranceMs === undefined ? 200 : value.timingToleranceMs;
  if (
    (mode !== 'read' && mode !== 'listen') ||
    (pattern !== 'single' && pattern !== 'four' && pattern !== 'eight' && pattern !== 'mixed') ||
    (range !== 'five' && range !== 'octave') ||
    (maxInterval !== 'step' && maxInterval !== 'third' && maxInterval !== 'fifth') ||
    typeof tempo !== 'number' ||
    !Number.isInteger(tempo) ||
    tempo < 40 ||
    tempo > 160 ||
    typeof feedbackMs !== 'number' ||
    !Number.isInteger(feedbackMs) ||
    feedbackMs < 500 ||
    feedbackMs > 3000 ||
    typeof autoNext !== 'boolean' ||
    typeof showNames !== 'boolean' ||
    typeof monitor !== 'boolean' ||
    typeof referenceTone !== 'boolean' ||
    typeof checkOnsets !== 'boolean' ||
    typeof checkDurations !== 'boolean' ||
    typeof timingToleranceMs !== 'number' ||
    ![100, 200, 300].includes(timingToleranceMs)
  )
    return null;
  return {
    mode,
    pattern,
    range,
    maxInterval,
    tempo,
    autoNext,
    feedbackMs,
    showNames,
    monitor,
    referenceTone,
    checkOnsets,
    checkDurations,
    timingToleranceMs,
  };
}

export function noteName(midi: number): string {
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

// The prototype uses one complete 4/4 bar and the C-major white keys.
export function generateQuestion(settings: Settings, seed: number): Question {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Invalid seed');
  const pitches =
    settings.range === 'five' ? [60, 62, 64, 65, 67] : [60, 62, 64, 65, 67, 69, 71, 72];
  const maxSteps = { step: 1, third: 2, fifth: 4 }[settings.maxInterval];
  const count = settings.pattern === 'single' ? 1 : settings.pattern === 'four' ? 4 : 8;
  const mixedRhythms = [
    [2, 1, 1],
    [1, 1, 0.5, 0.5, 1],
    [0.5, 0.5, 1, 2],
    [1, 0.5, 0.5, 1, 1],
    [0.5, 0.5, 0.5, 0.5, 1, 1],
  ] satisfies [number[], ...number[][]];
  const beats =
    settings.pattern === 'mixed'
      ? (mixedRhythms[seed % mixedRhythms.length] ?? mixedRhythms[0])
      : Array.from({ length: count }, () => 4 / count);
  let state = seed;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  let position = Math.floor(random() * pitches.length);
  const notes: ScoreNote[] = [];
  let startBeat = 0;
  for (const [index, durationBeats] of beats.entries()) {
    if (index > 0)
      position = Math.max(
        0,
        Math.min(
          pitches.length - 1,
          position + Math.floor(random() * (2 * maxSteps + 1)) - maxSteps,
        ),
      );
    const midi = pitches[position];
    if (midi === undefined) throw new Error('Pitch range is empty');
    const name = noteName(midi);
    notes.push({
      midi,
      key: `${name.slice(0, -1).toLowerCase()}/${name.slice(-1)}`,
      startBeat,
      beats: durationBeats,
      duration:
        durationBeats === 4 ? 'w' : durationBeats === 2 ? 'h' : durationBeats === 1 ? 'q' : '8',
    });
    startBeat += durationBeats;
  }
  const generatorVersion =
    settings.maxInterval !== 'third' ? 3 : settings.pattern === 'mixed' ? 2 : 1;
  const intervalId = generatorVersion === 3 ? `-${settings.maxInterval}` : '';
  return {
    id: `v${generatorVersion}-${seed}-${settings.pattern}-${settings.range}${intervalId}`,
    seed,
    generatorVersion,
    tempo: settings.tempo,
    notes,
  };
}
