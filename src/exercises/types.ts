import type { Pitch } from '../theory/pitch.ts';

export type EngineName =
  | 'note'
  | 'interval'
  | 'scale'
  | 'key'
  | 'chord'
  | 'roman'
  | 'progression'
  | 'degrees'
  | 'melody'
  | 'rhythm'
  | 'pc-set'
  | 'twelve-tone'
  | 'counterpoint';

export type Task = 'play' | 'identify' | 'dictate' | 'complete' | 'analyze' | 'tap' | 'write';
export type Stimulus = 'text' | 'notation' | 'audio' | 'keyboard';
export type ResponseKind =
  | 'keyboard-note'
  | 'keyboard-sequence'
  | 'keyboard-chord'
  | 'keyboard-progression'
  | 'keyboard-rhythm'
  | 'choice'
  | 'label'
  | 'notation';

/** One exercise blueprint from `curriculum/omt/*.json`; see curriculum/README.md. */
export interface Blueprint {
  id: string;
  titleZh: string;
  knowledge: string[];
  task: Task;
  stimulus: Stimulus[];
  response: ResponseKind;
  engine: EngineName | null;
  params?: Record<string, unknown>;
  promptZh: string;
  checksZh: string[];
  commonErrorsZh?: string[];
  difficulty: string[];
  level: number;
}

export type Clef = 'treble' | 'bass' | 'alto' | 'tenor';

/** What to put on the staff or play as the question. Groups are successive events. */
export interface Display {
  clef?: Clef;
  /** Key signature: sharps positive, flats negative. */
  signature?: number;
  /** Each group sounds or is notated together (a chord); groups follow each other. */
  groups: Pitch[][];
  /** Rhythm to show or play, in quarter-note beats. */
  rhythm?: { meter: string; events: RhythmEvent[] };
}

export interface RhythmEvent {
  start: number;
  duration: number;
  rest: boolean;
}

export interface ExpectedChord {
  pcs: number[];
  /** Pitch classes that may be left out, such as a chord's fifth in four-part writing. */
  optional: number[];
  bass: number;
  /** Required highest pitch class, when the exercise fixes the soprano. */
  top?: number;
  pitches: Pitch[];
  label: string;
}

/** The expected answer, in the form the grader compares. */
export type Answer =
  | {
      kind: 'notes';
      pitches: Pitch[];
      /** `exact`: same keys; `class`: same pitch classes in any octave. */
      octave: 'exact' | 'class';
      order: 'sequence' | 'set';
      /** Required lowest pitch class, for chords in inversion. */
      bass?: number;
      /** Keys that may be played without counting as wrong, such as the given note. */
      ignore?: number[];
      /** `any`: one of the expected notes is enough (several right answers). */
      match?: 'all' | 'any';
    }
  /** Any set in a set class (by prime form) or with an interval-class vector; optional bass. */
  | { kind: 'set-class'; size: number; prime?: number[]; icv?: number[]; bass?: number }
  | { kind: 'chords'; chords: ExpectedChord[]; checkVoiceLeading: boolean }
  | { kind: 'rhythm'; events: RhythmEvent[]; tempo: number; swing: boolean }
  | { kind: 'choice'; options: string[]; correct: number }
  /** `pcs`: an ordered pitch-class list; `pcs-set`: the same pitch classes in any order. */
  | { kind: 'label'; accepted: string[]; format: 'text' | 'pcs' | 'pcs-set' }
  | { kind: 'counterpoint'; cantus: Pitch[]; voice: 'above' | 'below' }
  | { kind: 'ungraded'; reasonZh: string };

export interface Exercise {
  blueprint: string;
  engine: EngineName;
  seed: number;
  promptZh: string;
  display: Display;
  answer: Answer;
  /** Difficulty features, each 0–1; see difficulty.ts. */
  features: Record<string, number>;
  /** Weighted difficulty 0–1 over the blueprint's difficulty factors. */
  difficulty: number;
}

/** A keyboard answer: played notes with times in ms (e.g. from the practice attempt). */
export interface PlayedNote {
  midi: number;
  start: number;
  end: number | null;
}

export type LearnerResponse = { notes: PlayedNote[] } | { choice: number } | { label: string };

export interface Mistake {
  kind:
    | 'missing'
    | 'extra'
    | 'octave'
    | 'bass'
    | 'order'
    | 'quality'
    | 'chord'
    | 'voice-leading'
    | 'timing'
    | 'rule'
    | 'choice'
    | 'label';
  /** Position in a sequence or progression, when relevant. */
  index?: number;
  detailZh: string;
  /** Warnings point out style problems without making the answer wrong. */
  severity?: 'warning';
}

export interface Evaluation {
  correct: boolean;
  /** 0–1 partial credit. */
  score: number;
  mistakes: Mistake[];
}
