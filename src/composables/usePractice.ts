import { computed, onScopeDispose, reactive, ref, shallowRef, type Ref } from 'vue';
import {
  analyzeTiming,
  applyNote,
  createAttempt,
  wrongCount,
  type Attempt,
  type NoteEvent,
} from '../practice/attempt.ts';
import { generateQuestion, timingToleranceMs, type Settings } from '../practice/music.ts';
import type { Sound } from './useSound.ts';

/**
 * idle: no session. listening: the question is playing and input is not graded.
 * playing: input is graded. done: the question is complete and waits to advance.
 */
export type Phase = 'idle' | 'listening' | 'playing' | 'done';

export interface Result {
  wrong: number;
  assisted: boolean;
  /** Null when timing is not checked. */
  timingOk: boolean | null;
}

/** Feedback time before the next question; longer when there is timing detail to read. */
const advanceDelayMs = { untimed: 1000, timed: 2500 };

/** Owns one practice session. Settings must stay unchanged while a session runs. */
export function usePractice(settings: Readonly<Ref<Settings>>, sound: Sound) {
  const phase = ref<Phase>('idle');
  const attempt = shallowRef<Attempt | null>(null);
  const questionNumber = ref(0);
  const revealed = ref(false);
  const result = shallowRef<Result | null>(null);
  const soundError = ref('');
  const stats = reactive({ completed: 0, clean: 0, wrong: 0, skipped: 0 });
  const held = new Map<string, number>();
  const pressed = ref<number[]>([]);
  let assisted = false;
  let advanceTimer = 0;

  const tolerance = computed(() =>
    settings.value.timing === 'off' ? null : timingToleranceMs[settings.value.timing],
  );

  function begin(newQuestion: boolean) {
    window.clearTimeout(advanceTimer);
    sound.stop();
    const previous = attempt.value;
    if (newQuestion || !previous) {
      questionNumber.value += 1;
      revealed.value = false;
      assisted = settings.value.mode === 'read' && settings.value.showNames;
    }
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const question =
      newQuestion || !previous ? generateQuestion(settings.value, seed) : previous.question;
    attempt.value = createAttempt(question);
    result.value = null;
    phase.value = 'playing';
    if (newQuestion && settings.value.mode === 'listen') void demonstrate();
  }

  async function demonstrate() {
    const current = attempt.value;
    if (!current) return;
    phase.value = 'listening';
    soundError.value = '';
    try {
      const reference = settings.value.mode === 'listen' && settings.value.referenceTone;
      if (!(await sound.play(current.question, reference))) return;
    } catch {
      soundError.value = '无法播放声音，请检查系统的声音输出。';
    }
    if (attempt.value === current && phase.value === 'listening') phase.value = 'playing';
  }

  function complete(done: Attempt) {
    const toleranceMs = tolerance.value;
    const outcome: Result = {
      wrong: wrongCount(done),
      assisted,
      timingOk: toleranceMs === null ? null : analyzeTiming(done, toleranceMs).ok,
    };
    result.value = outcome;
    phase.value = 'done';
    stats.completed += 1;
    if (isClean(outcome)) stats.clean += 1;
    scheduleNext();
  }

  // Waits for every key to be released, so a held key never spills into the next question.
  function scheduleNext() {
    window.clearTimeout(advanceTimer);
    const completedAt = attempt.value?.completedAt;
    if (phase.value !== 'done' || !settings.value.autoNext || held.size > 0 || completedAt == null)
      return;
    const delay = tolerance.value === null ? advanceDelayMs.untimed : advanceDelayMs.timed;
    advanceTimer = window.setTimeout(next, Math.max(0, completedAt + delay - performance.now()));
  }

  function input(event: NoteEvent) {
    if (event.on) held.set(event.key, event.midi);
    else held.delete(event.key);
    pressed.value = [...held.values()];
    const current = attempt.value;
    if (phase.value === 'playing' && current) {
      const updated = applyNote(current, event);
      stats.wrong += wrongCount(updated) - wrongCount(current);
      attempt.value = updated;
      if (updated.completedAt !== null) complete(updated);
    } else if (phase.value === 'done') scheduleNext();
  }

  function start() {
    if (phase.value !== 'idle') return;
    Object.assign(stats, { completed: 0, clean: 0, wrong: 0, skipped: 0 });
    questionNumber.value = 0;
    begin(true);
  }

  function stop() {
    window.clearTimeout(advanceTimer);
    sound.stop();
    attempt.value = null;
    result.value = null;
    phase.value = 'idle';
  }

  function next() {
    if (phase.value === 'done') begin(true);
  }

  function skip() {
    if (phase.value === 'idle') return;
    if (phase.value !== 'done') stats.skipped += 1;
    begin(true);
  }

  /** Hears the question again and restarts it. Counts as assistance. */
  function replay() {
    if (phase.value !== 'playing') return;
    assisted = true;
    begin(false);
    void demonstrate();
  }

  /** Restarts the question from its first note. Counts as assistance. */
  function restart() {
    if (phase.value !== 'playing') return;
    assisted = true;
    begin(false);
  }

  /** Shows the hidden score in listening mode. Counts as assistance. */
  function reveal() {
    if (phase.value !== 'playing' && phase.value !== 'listening') return;
    assisted = true;
    revealed.value = true;
  }

  onScopeDispose(() => window.clearTimeout(advanceTimer));

  return {
    phase,
    attempt,
    questionNumber,
    revealed,
    result,
    soundError,
    stats,
    pressed,
    tolerance,
    input,
    start,
    stop,
    next,
    skip,
    replay,
    restart,
    reveal,
  };
}

/** A clean question was played without wrong notes, assistance or timing deviations. */
export function isClean(result: Result): boolean {
  return result.wrong === 0 && !result.assisted && result.timingOk !== false;
}
