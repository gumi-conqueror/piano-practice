import { computed, onScopeDispose, readonly, ref, shallowRef, watch } from 'vue';
import {
  applyNote,
  createAttempt,
  endAttempt,
  mayAdvance,
  wrongCount,
  type Attempt,
  type NoteInput,
} from '../practice/attempt.ts';
import { defaultSettings, generateQuestion, type Settings } from '../practice/music.ts';
import {
  loadLocal,
  recentAttemptLimit,
  saveSession,
  saveSettings,
  type SessionRecord,
  type SessionSummary,
} from '../practice/storage.ts';
import { useSound } from './useSound.ts';
import {
  interruptionMessages,
  type PracticeCommand,
  type NoteCommand,
} from '../practice/commands.ts';

type Phase = 'idle' | 'demonstrating' | 'ready' | 'answering' | 'feedback' | 'paused' | 'finished';

export function usePractice() {
  const settings = ref<Settings>({ ...defaultSettings });
  const history = ref<SessionSummary[]>([]);
  const storageError = ref('');
  try {
    const saved = loadLocal(localStorage);
    settings.value = saved.settings;
    history.value = saved.history;
  } catch {
    storageError.value = '无法读取本地记录，已使用默认设置。本次仍可练习。';
  }
  const phase = ref<Phase>('idle');
  const attempt = shallowRef<Attempt | null>(null);
  const revealed = ref(false);
  const message = ref('');
  const lastInput = ref<number | null>(null);
  const pressed = ref<number[]>([]);
  const completed = ref(0);
  const firstTry = ref(0);
  const skipped = ref(0);
  const wrong = ref(0);
  const questionNumber = ref(1);
  const elapsed = ref(0);
  const sound = useSound();
  const live = new Map<string, number>();
  let sessionId = '';
  let startedAt = 0;
  const sessionSettings = shallowRef<Settings>({ ...defaultSettings });
  let attempts: Attempt[] = [];
  let archived = false;
  let epoch = 0;
  let disposed = false;

  const running = computed(() => phase.value !== 'idle' && phase.value !== 'finished');
  const scoreVisible = computed(
    () =>
      settings.value.mode === 'read' ||
      revealed.value ||
      phase.value === 'feedback' ||
      phase.value === 'finished',
  );
  const accuracy = computed(() =>
    completed.value ? Math.round((firstTry.value / completed.value) * 100) : 0,
  );

  watch(
    settings,
    (value) => {
      try {
        saveSettings(localStorage, value);
        storageError.value = '';
      } catch {
        storageError.value = '设置未能保存，请检查浏览器存储空间。';
      }
    },
    { deep: true },
  );

  function snapshot(): SessionRecord {
    return {
      version: 1,
      settings: { ...sessionSettings.value },
      attempts: [...attempts, ...(!archived && attempt.value ? [attempt.value] : [])].slice(
        -recentAttemptLimit,
      ),
      summary: {
        id: sessionId,
        date: new Date().toISOString(),
        mode: sessionSettings.value.mode,
        completed: completed.value,
        firstTry: firstTry.value,
        skipped: skipped.value,
        wrong: wrong.value,
        seconds: Math.floor(elapsed.value),
      },
    };
  }

  function persist() {
    if (!sessionId) return;
    try {
      history.value = saveSession(localStorage, snapshot(), history.value);
      storageError.value = '';
    } catch {
      storageError.value = '本次记录未能保存。练习可以继续，请在结束前导出记录。';
    }
  }

  function archive() {
    if (!attempt.value || archived) return;
    attempts = [...attempts, attempt.value].slice(-recentAttemptLimit);
    archived = true;
    persist();
  }

  function cancel() {
    epoch += 1;
    sound.stop();
  }

  async function demonstrate() {
    const current = attempt.value;
    if (!current) return;
    const ticket = ++epoch;
    phase.value = 'demonstrating';
    message.value = sessionSettings.value.referenceTone
      ? '先听参考音 C4，再听完整题目。'
      : '听完后，在琴键上复现这段旋律。';
    try {
      const finished = await sound.play(
        current.question,
        sessionSettings.value.mode === 'listen' && sessionSettings.value.referenceTone,
      );
      if (!finished || ticket !== epoch || disposed) return;
      phase.value = live.size ? 'ready' : 'answering';
      message.value = live.size
        ? '示范结束。请先松开所有琴键。'
        : '轮到你了。按记忆弹奏，不限答题速度。';
    } catch {
      if (ticket !== epoch || disposed) return;
      phase.value = 'paused';
      message.value = '声音无法播放。请检查声音权限，然后点击继续。';
    }
  }

  function prepare(newQuestion: boolean) {
    cancel();
    const question =
      newQuestion || !attempt.value
        ? generateQuestion(
            sessionSettings.value,
            crypto.getRandomValues(new Uint32Array(1))[0] ?? 0,
          )
        : attempt.value.question;
    // Reusing a question is a retry, including an explicit resume after interruption.
    const assisted =
      !newQuestion || (sessionSettings.value.mode === 'read' && sessionSettings.value.showNames);
    attempt.value = createAttempt(question, performance.now(), assisted);
    archived = false;
    revealed.value = false;
    lastInput.value = null;
    if (sessionSettings.value.mode === 'listen') void demonstrate();
    else {
      phase.value = live.size ? 'ready' : 'answering';
      message.value = live.size ? '请先松开所有琴键。' : '按谱面顺序弹奏。弹错可在当前位置继续。';
    }
  }

  async function start() {
    if (running.value) return;
    cancel();
    sessionSettings.value = { ...settings.value };
    sessionId = crypto.randomUUID();
    startedAt = performance.now();
    completed.value = 0;
    firstTry.value = 0;
    skipped.value = 0;
    wrong.value = 0;
    questionNumber.value = 1;
    elapsed.value = 0;
    attempts = [];
    attempt.value = null;
    archived = false;
    phase.value = 'ready';
    const ticket = epoch;
    try {
      await sound.activate();
    } catch {
      message.value = '声音未启用，可点击重播再次尝试。';
    }
    if (disposed || ticket !== epoch) return;
    prepare(true);
  }

  function next() {
    if (phase.value !== 'feedback' || !attempt.value || live.size) return;
    archive();
    questionNumber.value += 1;
    prepare(true);
  }

  function receive(note: NoteInput, playback: NoteCommand['playback']) {
    if (note.kind === 'on') {
      if (live.has(note.key)) return;
      live.set(note.key, note.midi);
      lastInput.value = note.midi;
      if (settings.value.monitor || playback === 'audition') {
        const inputEpoch = epoch;
        void sound
          .activate()
          .then(() => {
            if (
              !disposed &&
              inputEpoch === epoch &&
              live.has(note.key) &&
              phase.value !== 'demonstrating' &&
              phase.value !== 'paused'
            )
              sound.noteOn(note.key, note.midi);
          })
          .catch(() => {
            message.value = '声音未启用，请检查浏览器声音权限。';
          });
      }
    } else {
      live.delete(note.key);
      sound.noteOff(note.key);
    }
    pressed.value = [...live.values()];
    if (
      !attempt.value ||
      phase.value === 'idle' ||
      phase.value === 'finished' ||
      phase.value === 'paused'
    )
      return;
    if (attempt.value.notes.length > 500) {
      pause('本次输入过多，请松开琴键后继续。');
      return;
    }
    const priorWrong = wrongCount(attempt.value);
    attempt.value = applyNote(attempt.value, note, phase.value === 'answering');
    if (phase.value === 'ready' && live.size === 0) {
      phase.value = 'answering';
      message.value = '准备好了，请开始弹奏。';
    }
    const errors = wrongCount(attempt.value) - priorWrong;
    if (errors > 0) {
      wrong.value += errors;
      message.value = '这个音还不对，保持当前位置，再试一次。';
    } else if (phase.value === 'answering' && note.kind === 'on')
      message.value =
        attempt.value.cursor === attempt.value.question.notes.length
          ? '音符已完成，松开琴键后进入反馈。'
          : '正确，继续下一个音。';
    if (attempt.value.status === 'complete' && phase.value === 'answering') {
      completed.value += 1;
      if (!attempt.value.assisted && wrongCount(attempt.value) === 0) firstTry.value += 1;
      phase.value = 'feedback';
      message.value = wrongCount(attempt.value)
        ? '完成了。错音已记录，可以查看下方演奏记录。'
        : !attempt.value.assisted
          ? '一次完成，很好。'
          : '练习完成。本题使用过辅助或重试。';
      persist();
    }
  }

  function retry(replay = false) {
    if (!attempt.value || !running.value || live.size || phase.value === 'feedback') return;
    cancel();
    if (attempt.value.status === 'active')
      attempt.value = endAttempt(attempt.value, 'interrupted', performance.now());
    archive();
    prepare(false);
    if (replay && sessionSettings.value.mode === 'read') {
      void demonstrate();
    }
  }

  function reveal() {
    if (
      !attempt.value ||
      phase.value === 'demonstrating' ||
      phase.value === 'feedback' ||
      !running.value
    )
      return;
    revealed.value = true;
    attempt.value = { ...attempt.value, assisted: true };
    message.value = '答案已显示。本题会标记为辅助练习。';
  }

  function skip() {
    if (!attempt.value || !running.value || live.size) return;
    cancel();
    if (attempt.value.status !== 'complete') {
      skipped.value += 1;
      attempt.value = endAttempt(attempt.value, 'skipped', performance.now());
    }
    archive();
    questionNumber.value += 1;
    prepare(true);
  }

  function pause(reason = '练习已暂停。松开所有琴键后，点击继续会从本题开头开始。') {
    if (!running.value || phase.value === 'paused') return;
    cancel();
    if (attempt.value?.status === 'active')
      attempt.value = endAttempt(attempt.value, 'interrupted', performance.now());
    archive();
    phase.value = 'paused';
    message.value = reason;
  }

  function resume() {
    if (phase.value !== 'paused') return;
    // This explicit action is the user's confirmation that physical keys are released.
    live.clear();
    pressed.value = [];
    if (attempt.value?.status === 'complete') {
      phase.value = 'feedback';
      next();
    } else prepare(false);
  }

  function finish() {
    if (!running.value) return;
    cancel();
    if (attempt.value?.status === 'active')
      attempt.value = endAttempt(attempt.value, 'interrupted', performance.now());
    archive();
    phase.value = 'finished';
    persist();
  }

  function exportSession() {
    const record = snapshot();
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `piano-practice-${sessionId}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const timer = window.setInterval(() => {
    if (running.value) elapsed.value = Math.floor((performance.now() - startedAt) / 1000);
    if (
      phase.value === 'feedback' &&
      sessionSettings.value.autoNext &&
      !revealed.value &&
      attempt.value &&
      mayAdvance(attempt.value, performance.now(), sessionSettings.value.feedbackMs) &&
      live.size === 0
    )
      next();
  }, 100);
  function dispatch(command: PracticeCommand) {
    if (disposed) return;
    switch (command.kind) {
      case 'note':
        receive(command.note, command.playback);
        break;
      case 'interrupt':
        pause(interruptionMessages[command.reason]);
        // Also silence audition notes when no session is running.
        cancel();
        live.clear();
        pressed.value = [];
        break;
      case 'start':
        void start();
        break;
      case 'next':
        next();
        break;
      case 'retry':
        retry();
        break;
      case 'replay':
        retry(true);
        break;
      case 'reveal':
        reveal();
        break;
      case 'skip':
        skip();
        break;
      case 'pause':
        pause();
        break;
      case 'resume':
        resume();
        break;
      case 'finish':
        finish();
        break;
      case 'export':
        exportSession();
        break;
      default: {
        const exhaustive: never = command;
        return exhaustive;
      }
    }
  }
  onScopeDispose(() => {
    disposed = true;
    finish();
    cancel();
    window.clearInterval(timer);
  });
  return {
    settings,
    sessionSettings: readonly(sessionSettings),
    history: readonly(history),
    storageError: readonly(storageError),
    phase: readonly(phase),
    attempt: readonly(attempt),
    running,
    scoreVisible,
    accuracy,
    revealed: readonly(revealed),
    message: readonly(message),
    lastInput: readonly(lastInput),
    pressed: readonly(pressed),
    completed: readonly(completed),
    firstTry: readonly(firstTry),
    skipped: readonly(skipped),
    wrong: readonly(wrong),
    elapsed: readonly(elapsed),
    questionNumber: readonly(questionNumber),
    dispatch,
  };
}
