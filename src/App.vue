<script setup lang="ts">
import { computed, ref } from 'vue';
import UiIcon from './components/UiIcon.vue';
import PianoKeyboard from './components/PianoKeyboard.vue';
import PracticeSettings from './components/PracticeSettings.vue';
import PracticeHistory from './components/PracticeHistory.vue';
import PerformanceTimeline from './components/PerformanceTimeline.vue';
import { usePractice } from './composables/usePractice.ts';
import { useMidi } from './platform/input/useMidi.ts';
import { generateQuestion, noteName } from './practice/music.ts';
import './style.css';

import ScoreView from './components/ScoreView.vue';
import AboutPage from './components/AboutPage.vue';
import { useWindowInput } from './platform/input/useWindowInput.ts';

const {
  settings,
  sessionSettings,
  history,
  storageError,
  phase,
  attempt,
  running,
  scoreVisible,
  accuracy,
  message,
  revealed,
  lastInput,
  pressed,
  completed,
  firstTry,
  skipped,
  wrong,
  elapsed,
  questionNumber,
  dispatch,
} = usePractice();
const { ports, selected, busy, error, refresh, connect, native } = useMidi(dispatch);
useWindowInput(dispatch);
const page = ref<'practice' | 'history' | 'about'>('practice');
const preview = computed(() => generateQuestion(settings.value, 88));
const question = computed(() => attempt.value?.question ?? preview.value);
const progress = computed(() => `${attempt.value?.cursor ?? 0} / ${question.value.notes.length}`);
const showScore = computed(() =>
  phase.value === 'idle' ? settings.value.mode === 'read' : scoreVisible.value,
);
const deviceName = computed(
  () => ports.value.find((port) => port.id === selected.value)?.name ?? '屏幕／电脑键盘',
);
const minutes = computed(
  () =>
    `${Math.floor(elapsed.value / 60)
      .toString()
      .padStart(2, '0')}:${(elapsed.value % 60).toString().padStart(2, '0')}`,
);
const statusLabel = computed(
  () =>
    ({
      idle: '准备开始',
      demonstrating: '正在示范',
      ready: '等待松键',
      answering: '轮到你了',
      feedback: '本题完成',
      paused: '已暂停',
      finished: '练习结束',
    })[phase.value],
);
const controlsDisabled = computed(
  () =>
    !running.value ||
    pressed.value.length > 0 ||
    phase.value === 'feedback' ||
    phase.value === 'paused',
);
function navigate(destination: 'practice' | 'history' | 'about') {
  if (destination !== 'practice') dispatch({ kind: 'pause' });
  page.value = destination;
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <a
        class="brand"
        href="#"
        aria-label="Piano Practice 练习室"
        @click.prevent="navigate('practice')"
        ><span class="brand-mark"
          ><UiIcon
            name="keyboard"
            :size="25" /></span
        ><span>Piano<span class="brand-sub">PRACTICE</span></span></a
      >
      <div class="nav-caption">你的练习空间</div>
      <nav aria-label="主导航">
        <button
          :class="['nav-item', { active: page === 'practice' }]"
          @click="navigate('practice')"
        >
          <UiIcon name="music" />练习室<span
            v-if="page === 'practice'"
            class="nav-indicator"
          />
        </button>
        <button
          :class="['nav-item', { active: page === 'history' }]"
          @click="navigate('history')"
        >
          <UiIcon name="history" />练习记录<span
            v-if="page === 'history'"
            class="nav-indicator"
          />
        </button>
        <button
          :class="['nav-item', { active: page === 'about' }]"
          @click="navigate('about')"
        >
          <UiIcon name="info" />关于<span
            v-if="page === 'about'"
            class="nav-indicator"
          />
        </button>
      </nav>
      <div class="sidebar-bottom">
        <div class="small-piano"><i /><i /><i /><i /><i /><i /></div>
        <p>一点一滴，<br />让指尖更熟悉音乐。</p>
        <span>本地优先 · 无需登录</span>
      </div>
      <div class="prototype-label"><span class="status-dot" /> 初期原型 <span>01</span></div>
    </aside>

    <main class="main-area">
      <header class="topbar">
        <span
          >我的练习空间 <span class="crumb-slash">/</span> <strong>{{
            page === 'practice' ? '练习室' : page === 'history' ? '练习记录' : '关于'
          }}</strong></span
        >
        <div class="device-pill">
          <span
            class="status-dot"
            :class="{ connected: selected }"
          />{{ deviceName }}
        </div>
      </header>

      <div
        v-if="page === 'practice'"
        class="workspace"
      >
        <div class="page-heading">
          <div>
            <div class="eyebrow">A LITTLE PRACTICE, EVERY DAY</div>
            <h1>把注意力，留在琴键上。</h1>
            <p>看见音符，听见旋律。让每一次练习自然接续。</p>
          </div>
          <span class="mode-badge">自由速度练习</span>
        </div>
        <div
          v-if="storageError"
          class="notice warning"
          role="alert"
        >
          {{ storageError }}
        </div>
        <div class="practice-layout">
          <div class="practice-column">
            <div
              class="mode-picker"
              aria-label="练习模式"
            >
              <button
                :class="['mode-card', { selected: settings.mode === 'read' }]"
                :aria-pressed="settings.mode === 'read'"
                :disabled="running"
                @click="settings.mode = 'read'"
              >
                <span class="mode-icon"
                  ><UiIcon
                    name="music"
                    :size="23" /></span
                ><span><strong>看谱弹奏</strong><small>让音符找到对应的琴键</small></span
                ><span class="radio-mark" />
              </button>
              <button
                :class="['mode-card', { selected: settings.mode === 'listen' }]"
                :aria-pressed="settings.mode === 'listen'"
                :disabled="running"
                @click="settings.mode = 'listen'"
              >
                <span class="mode-icon"
                  ><UiIcon
                    name="headphones"
                    :size="23" /></span
                ><span><strong>听后复述</strong><small>听一段，再用琴键回答</small></span
                ><span class="radio-mark" />
              </button>
            </div>

            <section
              class="score-panel panel"
              aria-label="当前练习"
            >
              <div class="score-header">
                <div>
                  <span class="eyebrow">{{
                    settings.mode === 'read' ? 'SIGHT READING' : 'LISTEN & REPEAT'
                  }}</span>
                  <h2>{{ phase === 'idle' ? '从一个小乐句开始' : `第 ${questionNumber} 题` }}</h2>
                </div>
                <div class="score-meta">
                  <span>C 大调</span><span>4/4</span><span>♩ = {{ question.tempo }}</span>
                </div>
              </div>
              <div class="score-body">
                <ScoreView
                  v-if="showScore"
                  :question="question"
                  :cursor="attempt?.cursor ?? 0"
                  :show-names="settings.showNames"
                />
                <div
                  v-else
                  class="listening-placeholder"
                >
                  <div
                    class="listening-symbol"
                    :class="{ playing: phase === 'demonstrating' }"
                  >
                    <UiIcon
                      name="headphones"
                      :size="36"
                    />
                  </div>
                  <h3>{{ phase === 'demonstrating' ? '把旋律留在耳朵里' : '先听，再弹' }}</h3>
                  <p>
                    {{
                      phase === 'answering'
                        ? '谱面已隐藏。按记忆弹出刚才的旋律。'
                        : '示范结束后，按顺序复现听到的音符。'
                    }}
                  </p>
                </div>
                <div
                  class="note-progress"
                  :aria-label="`完成进度 ${progress}`"
                >
                  <span
                    v-for="(_, index) in question.notes"
                    :key="index"
                    :class="{
                      done: index < (attempt?.cursor ?? 0),
                      current: index === (attempt?.cursor ?? 0) && phase === 'answering',
                    }"
                    >{{ index < (attempt?.cursor ?? 0) ? '✓' : index + 1 }}</span
                  >
                </div>
              </div>
              <div
                class="feedback-strip"
                :class="{ success: phase === 'feedback', paused: phase === 'paused' }"
                role="status"
                aria-live="polite"
              >
                <span class="feedback-status"><span class="status-dot" />{{ statusLabel }}</span
                ><span>{{ message || '音高与顺序判定 · 不限答题速度 · 正确后自动下一题' }}</span>
              </div>
              <div class="practice-actions">
                <button
                  v-if="phase === 'idle' || phase === 'finished'"
                  class="button primary start-button"
                  @click="dispatch({ kind: 'start' })"
                >
                  <UiIcon
                    name="play"
                    :size="17"
                  />{{ phase === 'finished' ? '再练一组' : '开始练习'
                  }}<span aria-hidden="true">→</span>
                </button>
                <button
                  v-else-if="phase === 'paused'"
                  class="button primary"
                  @click="dispatch({ kind: 'resume' })"
                >
                  <UiIcon
                    name="play"
                    :size="17"
                  />琴键已松开，继续
                </button>
                <button
                  v-else-if="phase === 'feedback'"
                  class="button primary"
                  :disabled="pressed.length > 0"
                  @click="dispatch({ kind: 'next' })"
                >
                  {{
                    pressed.length
                      ? '松开琴键后继续'
                      : settings.autoNext && !revealed
                        ? '即将进入下一题'
                        : '下一题'
                  }}<UiIcon
                    name="arrow"
                    :size="17"
                  />
                </button>
                <button
                  v-else
                  class="button primary"
                  @click="dispatch({ kind: 'pause' })"
                >
                  <UiIcon
                    name="pause"
                    :size="17"
                  />暂停练习
                </button>
                <div class="secondary-actions">
                  <button
                    class="text-button"
                    :disabled="controlsDisabled"
                    @click="dispatch({ kind: 'replay' })"
                  >
                    <UiIcon
                      name="volume"
                      :size="16"
                    />{{ settings.mode === 'listen' ? '重听' : '听示范' }}</button
                  ><button
                    class="text-button"
                    :disabled="controlsDisabled"
                    @click="dispatch({ kind: 'retry' })"
                  >
                    <UiIcon
                      name="refresh"
                      :size="15"
                    />重试</button
                  ><button
                    v-if="settings.mode === 'listen'"
                    class="text-button"
                    :disabled="!running || phase === 'demonstrating' || phase === 'feedback'"
                    @click="dispatch({ kind: 'reveal' })"
                  >
                    看答案</button
                  ><button
                    class="text-button"
                    :disabled="!running || pressed.length > 0"
                    @click="dispatch({ kind: 'skip' })"
                  >
                    跳过<UiIcon
                      name="arrow"
                      :size="14"
                    />
                  </button>
                </div>
              </div>
              <PerformanceTimeline
                v-if="
                  attempt &&
                  showScore &&
                  (phase === 'feedback' || phase === 'finished' || phase === 'paused')
                "
                :attempt="attempt"
                :settings="sessionSettings"
              />
            </section>

            <section
              class="keyboard-panel panel"
              aria-label="琴键输入"
            >
              <div class="section-heading">
                <h2>
                  <UiIcon
                    name="keyboard"
                    :size="18"
                  />你的琴键
                </h2>
                <span class="input-readout">{{
                  lastInput === null ? '等待输入' : `刚才弹奏 ${noteName(lastInput)}`
                }}</span>
              </div>
              <PianoKeyboard
                :pressed="pressed"
                @command="dispatch"
              />
              <div class="keyboard-caption">
                <span><kbd>A</kbd>–<kbd>K</kbd> 电脑键盘，或直接点击琴键</span
                ><span>中央 C = C4</span>
              </div>
            </section>

            <section
              class="session-panel panel"
              aria-label="本次练习统计"
            >
              <div class="section-heading">
                <h2>本次练习</h2>
                <span class="session-clock">{{ minutes }}</span>
              </div>
              <div class="session-metrics">
                <div><strong>{{ completed }}</strong><span>完成题目</span></div>
                <div><strong>{{ firstTry }}</strong><span>首次独立完成</span></div>
                <div>
                  <strong>{{ completed ? `${accuracy}%` : '—' }}</strong><span>首次完成率</span>
                </div>
                <div><strong>{{ wrong }}</strong><span>错音次数</span></div>
              </div>
              <div
                v-if="running || phase === 'finished'"
                class="session-footer"
              >
                <span
                  >{{ skipped }} 题跳过 ·
                  {{
                    sessionSettings.checkOnsets || sessionSettings.checkDurations
                      ? '时值分析不计入完成率'
                      : '时值未评分'
                  }}</span
                >
                <div>
                  <button
                    class="text-button"
                    @click="dispatch({ kind: 'export' })"
                  >
                    导出记录</button
                  ><button
                    v-if="running"
                    class="text-button"
                    @click="dispatch({ kind: 'finish' })"
                  >
                    结束本次练习</button
                  ><span
                    v-else
                    class="saved-label"
                    >{{ storageError ? '尚未保存' : '已保存到本机' }}</span
                  >
                </div>
              </div>
            </section>
          </div>

          <div class="right-column">
            <PracticeSettings
              v-model="settings"
              :running="running"
              :ports="ports"
              :selected="selected"
              :busy="busy"
              :error="error"
              :native="native"
              @refresh="refresh"
              @connect="connect"
            />
            <div class="practice-tip">
              <span class="tip-number">练习小提示 / 01</span>
              <h3>慢一点，也是在前进。</h3>
              <p>先找到准确的音，再考虑速度。弹错时不用从头开始，修正当前音符即可继续。</p>
              <span class="tip-line" />
            </div>
          </div>
        </div>
        <footer class="workspace-footer">
          <span>PIANO PRACTICE</span><span>单声部 · C 大调 · 音高与顺序</span>
        </footer>
      </div>

      <PracticeHistory
        v-else-if="page === 'history'"
        :history="history"
        :storage-error="storageError"
        @back="navigate('practice')"
      />
      <AboutPage v-else />
    </main>
  </div>
</template>
