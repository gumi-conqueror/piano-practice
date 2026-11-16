import type { Question } from './music.ts';

export interface NoteInput {
  key: string;
  midi: number;
  velocity: number;
  at: number;
  kind: 'on' | 'off';
}

export interface PlayedNote {
  key: string;
  midi: number;
  velocity: number;
  startedAt: number;
  endedAt: number | null;
  verdict: 'correct' | 'wrong' | 'ignored';
  targetIndex: number | null;
}

export interface Attempt {
  question: Question;
  startedAt: number;
  endedAt: number | null;
  status: 'active' | 'complete' | 'interrupted' | 'skipped';
  cursor: number;
  notes: PlayedNote[];
  assisted: boolean;
}

export function createAttempt(question: Question, at: number, assisted = false): Attempt {
  return {
    question,
    startedAt: at,
    endedAt: null,
    status: 'active',
    cursor: 0,
    notes: [],
    assisted,
  };
}

export function heldKeys(attempt: Attempt): PlayedNote[] {
  return attempt.notes.filter((note) => note.endedAt === null);
}

export function wrongCount(attempt: Attempt): number {
  return attempt.notes.filter((note) => note.verdict === 'wrong').length;
}

export function applyNote(attempt: Attempt, input: NoteInput, accepting: boolean): Attempt {
  const activeIndex = attempt.notes.findIndex(
    (note) => note.key === input.key && note.endedAt === null,
  );
  if (input.kind === 'off') {
    if (activeIndex < 0) return attempt;
    const notes = attempt.notes.map((note, index) =>
      index === activeIndex ? { ...note, endedAt: Math.max(note.startedAt, input.at) } : note,
    );
    const complete =
      accepting &&
      attempt.status === 'active' &&
      attempt.cursor === attempt.question.notes.length &&
      notes.every((note) => note.endedAt !== null);
    return {
      ...attempt,
      notes,
      status: complete ? 'complete' : attempt.status,
      endedAt: complete ? input.at : attempt.endedAt,
    };
  }
  if (activeIndex >= 0) return attempt;
  const target = attempt.question.notes[attempt.cursor];
  const judging = accepting && attempt.status === 'active';
  const correct = judging && target?.midi === input.midi;
  const played: PlayedNote = {
    key: input.key,
    midi: input.midi,
    velocity: input.velocity,
    startedAt: input.at,
    endedAt: null,
    verdict: judging ? (correct ? 'correct' : 'wrong') : 'ignored',
    targetIndex: correct ? attempt.cursor : null,
  };
  return {
    ...attempt,
    cursor: attempt.cursor + Number(correct),
    notes: [...attempt.notes, played],
  };
}

export function endAttempt(
  attempt: Attempt,
  status: 'interrupted' | 'skipped',
  at: number,
): Attempt {
  return { ...attempt, status, endedAt: at };
}

export function mayAdvance(attempt: Attempt, now: number, feedbackMs: number): boolean {
  return (
    attempt.status === 'complete' &&
    attempt.endedAt !== null &&
    now - attempt.endedAt >= feedbackMs &&
    heldKeys(attempt).length === 0
  );
}
