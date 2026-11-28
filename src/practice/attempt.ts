// Matching played notes against a question. Pure functions over immutable attempts.
import type { Question } from './music.ts';

/** A key press or release from any input device, normalized by the input adapters. */
export interface NoteEvent {
  /** Identifies one physical key so its release matches its press. Opaque to practice logic. */
  key: string;
  midi: number;
  on: boolean;
  /** `performance.now()` milliseconds. */
  at: number;
}

export interface PlayedNote {
  key: string;
  midi: number;
  start: number;
  end: number | null;
  /** Index of the matched question note, or null for a wrong note. */
  target: number | null;
}

export interface Attempt {
  question: Question;
  notes: PlayedNote[];
  /** Index of the next question note to play. */
  cursor: number;
  completedAt: number | null;
}

export function createAttempt(question: Question): Attempt {
  return { question, notes: [], cursor: 0, completedAt: null };
}

/**
 * Applies one key event. A wrong note leaves the cursor in place, so the player corrects it
 * and continues. The attempt completes when every note is matched and every key is released.
 */
export function applyNote(attempt: Attempt, event: NoteEvent): Attempt {
  if (attempt.completedAt !== null) return attempt;
  const held = attempt.notes.findIndex((note) => note.key === event.key && note.end === null);
  if (!event.on) {
    // Releases of keys pressed before this attempt began are ignored.
    if (held < 0) return attempt;
    const notes = attempt.notes.map((note, index) =>
      index === held ? { ...note, end: Math.max(note.start, event.at) } : note,
    );
    const complete =
      attempt.cursor === attempt.question.notes.length && notes.every((note) => note.end !== null);
    return { ...attempt, notes, completedAt: complete ? event.at : null };
  }
  if (held >= 0) return attempt;
  const correct = attempt.question.notes.at(attempt.cursor)?.midi === event.midi;
  const played: PlayedNote = {
    key: event.key,
    midi: event.midi,
    start: event.at,
    end: null,
    target: correct ? attempt.cursor : null,
  };
  return {
    ...attempt,
    cursor: attempt.cursor + (correct ? 1 : 0),
    notes: [...attempt.notes, played],
  };
}

export function wrongCount(attempt: Attempt): number {
  return attempt.notes.filter((note) => note.target === null).length;
}

export interface NoteTiming {
  /** Start deviation in ms. The first note anchors the timeline, so its onset is 0. */
  onset: number;
  /** Held minus notated duration in ms, or null while the key is still held. */
  duration: number | null;
  ok: boolean;
}

/**
 * Compares matched notes with the notated rhythm at the question tempo, aligned to the first
 * matched note. Returns null for notes that were never matched.
 */
export function analyzeTiming(
  attempt: Attempt,
  toleranceMs: number,
): { anchor: number | null; notes: (NoteTiming | null)[]; ok: boolean } {
  const { tempo, notes: targets } = attempt.question;
  const beatMs = 60000 / tempo;
  const matched = targets.map((_, index) => attempt.notes.find((note) => note.target === index));
  const first = matched[0];
  const anchor = first ? first.start - targets[0].start * beatMs : null;
  const notes = targets.map((target, index): NoteTiming | null => {
    const note = matched[index];
    if (!note || anchor === null) return null;
    const onset = note.start - anchor - target.start * beatMs;
    const duration = note.end === null ? null : note.end - note.start - target.beats * beatMs;
    const ok =
      Math.abs(onset) <= toleranceMs && duration !== null && Math.abs(duration) <= toleranceMs;
    return { onset, duration, ok };
  });
  return { anchor, notes, ok: notes.every((note) => note?.ok === true) };
}
