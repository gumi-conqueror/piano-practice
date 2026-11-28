<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { version } from '../package.json';
import PianoKeyboard from './components/PianoKeyboard.vue';
import ScoreView from './components/ScoreView.vue';
import SettingsPanel from './components/SettingsPanel.vue';
import PerformanceTimeline from './components/PerformanceTimeline.vue';
import { isClean, usePractice } from './composables/usePractice.ts';
import { useSound } from './composables/useSound.ts';
import { useComputerKeys } from './input/useComputerKeys.ts';
import { useMidi } from './input/useMidi.ts';
import type { NoteEvent } from './practice/attempt.ts';
import { noteName, parseSettings, type Mode, type Settings } from './practice/music.ts';

const settingsKey = 'piano-practice.settings';
const projectUrl = 'https://github.com/gumi-conqueror/piano-practice';

function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(settingsKey) ?? '{}'));
  } catch {
    return parseSettings({});
  }
}
const settings = ref<Settings>(loadSettings());
watch(
  settings,
  (value) => {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(value));
    } catch {
      // Storage can be unavailable or full; the settings still apply to this visit.
    }
  },
  { deep: true },
);

const sound = useSound();
const practice = usePractice(settings, sound);
const { phase, attempt, questionNumber, revealed, result, soundError, stats, pressed, tolerance } =
  practice;

function play(note: NoteEvent, audible: boolean) {
  if (!note.on) sound.noteOff(note.key);
  else if (audible) sound.noteOn(note.key, note.midi);
  practice.input(note);
}
useComputerKeys((note) => play(note, true));
const midi = useMidi((note) => play(note, settings.value.monitor));
const { ports, selected, busy, error: midiError } = midi;

const running = computed(() => phase.value !== 'idle');
const listenMode = computed(() => settings.value.mode === 'listen');
const scoreVisible = computed(() => !listenMode.value || revealed.value || phase.value === 'done');
const lastNote = computed(() => attempt.value?.notes.at(-1));

const status = computed(() => {
  const outcome = result.value;
  switch (phase.value) {
    case 'idle':
      return { tone: '', text: '设置好后点击「开始练习」。' };
    case 'listening':
      return {
        tone: '',
        text: settings.value.referenceTone && listenMode.value ? '先听 C4，再听题目…' : '仔细听…',
      };
    case 'playing':
      if (lastNote.value?.target === null)
        return { tone: 'bad', text: `${noteName(lastNote.value.midi)} 不对，再试一次` };
      return { tone: '', text: listenMode.value ? '凭记忆弹出刚才的旋律' : '按谱面顺序弹奏' };
    case 'done': {
      if (!outcome || isClean(outcome)) return { tone: 'ok', text: '一次弹对！' };
      const notes = [
        outcome.wrong > 0 ? `${outcome.wrong} 个错音` : '',
        outcome.timingOk === false ? '节奏有偏差' : '',
        outcome.assisted ? '用了提示' : '',
      ].filter(Boolean);
      return { tone: 'warn', text: `完成 · ${notes.join(' · ')}` };
    }
  }
});

const modes: { mode: Mode; label: string }[] = [
  { mode: 'read', label: '看谱弹奏' },
  { mode: 'listen', label: '听后复述' },
];
function chooseMode(mode: Mode) {
  if (!running.value) settings.value.mode = mode;
}

function selectPort(event: Event) {
  if (event.target instanceof HTMLSelectElement) void midi.select(event.target.value);
}
</script>

<template>
  <div class="app">
    <header class="topbar">
      <h1>Piano Practice</h1>
      <div
        class="modes"
        role="group"
        aria-label="练习模式"
      >
        <button
          v-for="option in modes"
          :key="option.mode"
          type="button"
          :aria-pressed="settings.mode === option.mode"
          :disabled="running"
          @click="chooseMode(option.mode)"
        >
          {{ option.label }}
        </button>
      </div>
      <div class="device">
        <label for="midi-input">MIDI</label>
        <select
          id="midi-input"
          :value="selected"
          :disabled="busy"
          @change="selectPort"
        >
          <option value="">{{ ports.length ? '不使用' : '未连接' }}</option>
          <option
            v-for="port in ports"
            :key="port.id"
            :value="port.id"
          >
            {{ port.name }}
          </option>
        </select>
        <button
          type="button"
          class="btn"
          :disabled="busy"
          @click="midi.refresh"
        >
          {{ busy ? '连接中…' : '查找设备' }}
        </button>
      </div>
    </header>
    <p
      v-if="midiError || soundError"
      class="notice"
      role="alert"
    >
      {{ midiError || soundError }}
    </p>

    <div class="layout">
      <main class="main">
        <section
          class="card stage"
          aria-label="练习"
        >
          <div class="stage-head">
            <strong>{{
              running ? `第 ${questionNumber} 题` : listenMode ? '听后复述' : '看谱弹奏'
            }}</strong>
            <dl class="stats">
              <div>
                <dt>完成</dt>
                <dd>{{ stats.completed }}</dd>
              </div>
              <div>
                <dt>一次弹对</dt>
                <dd>{{ stats.clean }}</dd>
              </div>
              <div>
                <dt>错音</dt>
                <dd>{{ stats.wrong }}</dd>
              </div>
              <div>
                <dt>跳过</dt>
                <dd>{{ stats.skipped }}</dd>
              </div>
            </dl>
          </div>
          <p
            :class="['status', status.tone]"
            role="status"
          >
            {{ status.text }}
            <span
              v-if="attempt && phase !== 'done'"
              class="progress"
              >{{ attempt.cursor }} / {{ attempt.question.notes.length }}</span
            >
          </p>

          <ScoreView
            v-if="attempt && scoreVisible"
            :question="attempt.question"
            :cursor="attempt.cursor"
            :show-names="settings.showNames"
          />
          <div
            v-else
            class="placeholder"
          >
            <template v-if="attempt">
              <span class="glyph">♪</span>
              {{ phase === 'listening' ? '正在播放' : '谱面已隐藏' }}
            </template>
            <ul v-else>
              <li>弹错不用重来，改对当前音即可继续。</li>
              <li>答对并松开琴键后，自动进入下一题。</li>
              <li>没有 MIDI 键盘时，可点击下方琴键或用电脑键盘 A–K。</li>
            </ul>
          </div>

          <PerformanceTimeline
            v-if="attempt && phase === 'done'"
            :attempt="attempt"
            :tolerance-ms="tolerance"
          />

          <div class="actions">
            <button
              v-if="!running"
              type="button"
              class="btn primary"
              @click="practice.start"
            >
              开始练习
            </button>
            <template v-else-if="phase === 'done'">
              <button
                type="button"
                class="btn primary"
                @click="practice.next"
              >
                下一题
              </button>
            </template>
            <template v-else>
              <button
                type="button"
                class="btn"
                :disabled="phase !== 'playing'"
                @click="practice.replay"
              >
                {{ listenMode ? '重听' : '示范' }}
              </button>
              <button
                type="button"
                class="btn"
                :disabled="phase !== 'playing'"
                @click="practice.restart"
              >
                重弹
              </button>
              <button
                v-if="listenMode"
                type="button"
                class="btn"
                :disabled="revealed"
                @click="practice.reveal"
              >
                看答案
              </button>
              <button
                type="button"
                class="btn"
                @click="practice.skip"
              >
                跳过
              </button>
            </template>
            <button
              v-if="running"
              type="button"
              class="btn quiet"
              @click="practice.stop"
            >
              结束练习
            </button>
          </div>
        </section>

        <section
          class="card"
          aria-label="琴键"
        >
          <PianoKeyboard
            :pressed="pressed"
            @note="play($event, true)"
          />
          <p class="key-hint">
            <span>电脑键盘 A–K 对应 C4–C5，W E T Y U 为黑键</span>
            <span v-if="pressed.length">正在按：{{ pressed.map(noteName).join(' ') }}</span>
          </p>
        </section>
      </main>

      <SettingsPanel
        v-model="settings"
        :locked="running"
      />
    </div>

    <footer>
      Piano Practice {{ version }} · 在本机运行，不联网 ·
      <a
        :href="projectUrl"
        target="_blank"
        rel="noreferrer"
        >项目主页</a
      >
    </footer>
  </div>
</template>
