import type { PlayedNote } from './attempt.ts';
import type { ScoreNote, Settings } from './music.ts';

export type TimingSettings = Pick<Settings, 'checkOnsets' | 'checkDurations' | 'timingToleranceMs'>;
export type TimingCheck =
  | { kind: 'unassessed'; reason: 'disabled' | 'anchor' | 'unplayed' | 'unreleased' | 'no-anchor' }
  | { kind: 'measured'; deltaMs: number; withinTolerance: boolean };

export interface NoteTiming {
  targetIndex: number;
  midi: number;
  onset: TimingCheck;
  duration: TimingCheck;
}

function measure(deltaMs: number, toleranceMs: number): TimingCheck {
  return { kind: 'measured', deltaMs, withinTolerance: Math.abs(deltaMs) <= toleranceMs };
}

// Analyze matched notes after playing. This does not change pitch matching or completion.
export function analyzeTiming({
  tempo,
  targets,
  played,
  settings,
}: {
  tempo: number;
  targets: readonly ScoreNote[];
  played: readonly PlayedNote[];
  settings: TimingSettings;
}): { anchorAt: number | null; notes: NoteTiming[] } {
  const beatMs = 60000 / tempo;
  const first = played.find((note) => note.verdict === 'correct' && note.targetIndex === 0);
  const anchorAt = first ? first.startedAt - (targets[0]?.startBeat ?? 0) * beatMs : null;
  const notes = targets.map((target, targetIndex): NoteTiming => {
    const note = played.find(
      (item) => item.verdict === 'correct' && item.targetIndex === targetIndex,
    );
    let onset: TimingCheck;
    if (!settings.checkOnsets) onset = { kind: 'unassessed', reason: 'disabled' };
    else if (!note) onset = { kind: 'unassessed', reason: 'unplayed' };
    else if (targetIndex === 0) onset = { kind: 'unassessed', reason: 'anchor' };
    else if (anchorAt === null) onset = { kind: 'unassessed', reason: 'no-anchor' };
    else
      onset = measure(
        note.startedAt - anchorAt - target.startBeat * beatMs,
        settings.timingToleranceMs,
      );

    let duration: TimingCheck;
    if (!settings.checkDurations) duration = { kind: 'unassessed', reason: 'disabled' };
    else if (!note) duration = { kind: 'unassessed', reason: 'unplayed' };
    else if (note.endedAt === null) duration = { kind: 'unassessed', reason: 'unreleased' };
    else
      duration = measure(
        note.endedAt - note.startedAt - target.beats * beatMs,
        settings.timingToleranceMs,
      );
    return { targetIndex, midi: target.midi, onset, duration };
  });
  return { anchorAt, notes };
}
