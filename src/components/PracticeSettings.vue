<script setup lang="ts">
import type { Settings } from '../practice/music.ts';
import type { MidiPort } from '../platform/input/midi.ts';
import UiIcon from './UiIcon.vue';
const settings = defineModel<Settings>({ required: true });
defineProps<{
  running: boolean;
  ports: readonly MidiPort[];
  selected: string;
  busy: boolean;
  error: string;
  native: boolean;
}>();
const emit = defineEmits<{ refresh: []; connect: [id: string] }>();
function selectPort(event: Event) {
  if (event.target instanceof HTMLSelectElement) emit('connect', event.target.value);
}
</script>
<template>
  <aside
    class="settings-panel panel"
    aria-label="练习设置"
  >
    <div class="section-heading">
      <h2>
        <UiIcon
          name="settings"
          :size="17"
        />
        练习设置
      </h2>
      <span>本机保存</span>
    </div>
    <fieldset
      :disabled="running"
      class="settings-fields"
    >
      <label
        class="field-label"
        for="pattern"
        >题目长度</label
      >
      <select
        id="pattern"
        v-model="settings.pattern"
        class="settings-select"
      >
        <option value="single">单音 · 全音符</option>
        <option value="four">4 个音 · 四分音符</option>
        <option value="eight">8 个音 · 八分音符</option>
        <option value="mixed">混合节奏 · 3–6 个音</option>
      </select>
      <label
        class="field-label"
        for="range"
        >音域</label
      >
      <select
        id="range"
        v-model="settings.range"
        class="settings-select"
      >
        <option value="five">五指位置 · C4–G4</option>
        <option value="octave">一个八度 · C4–C5</option>
      </select>
      <label
        class="field-label"
        for="max-interval"
        >相邻音跨度</label
      >
      <select
        id="max-interval"
        v-model="settings.maxInterval"
        class="settings-select"
      >
        <option value="step">级进或重复</option>
        <option value="third">三度以内</option>
        <option value="fifth">五度以内</option>
      </select>
      <p class="field-help">按 C 大调音级计算，均允许重复音。</p>
      <div class="field-label inline-label">
        <label for="tempo">示范速度</label><span>{{ settings.tempo }} <small>BPM</small></span>
      </div>
      <input
        id="tempo"
        v-model.number="settings.tempo"
        type="range"
        min="40"
        max="160"
        step="5"
      />
      <div class="range-labels"><span>从容</span><span>轻快</span></div>
      <div class="settings-divider" />
      <label class="toggle-row"
        ><span>自动下一题<small>答对、松键后继续</small></span
        ><input
          v-model="settings.autoNext"
          type="checkbox"
          role="switch"
      /></label>
      <label
        class="field-label"
        for="feedback"
        >反馈停留</label
      >
      <select
        id="feedback"
        v-model.number="settings.feedbackMs"
        class="settings-select"
      >
        <option :value="500">0.5 秒</option>
        <option :value="1000">1 秒</option>
        <option :value="2000">2 秒</option>
        <option :value="3000">3 秒</option>
      </select>
      <label class="toggle-row"
        ><span>显示音名<small>谱面下方的辅助提示</small></span
        ><input
          v-model="settings.showNames"
          type="checkbox"
          role="switch"
      /></label>
      <label
        v-if="settings.mode === 'listen'"
        class="toggle-row"
        ><span>C4 参考音<small>示范前先给出中央 C</small></span
        ><input
          v-model="settings.referenceTone"
          type="checkbox"
          role="switch"
      /></label>
      <label class="toggle-row"
        ><span>MIDI 输入发声<small>电子琴自带声音时可关闭</small></span
        ><input
          v-model="settings.monitor"
          type="checkbox"
          role="switch"
      /></label>
      <p
        v-if="running"
        class="field-help"
      >
        结束本次练习后可调整设置。
      </p>
      <div class="settings-divider" />
      <h3>答后时值分析</h3>
      <label class="toggle-row"
        ><span>分析起音<small>相对首个正确音检查早晚</small></span
        ><input
          v-model="settings.checkOnsets"
          type="checkbox"
          role="switch"
      /></label>
      <label class="toggle-row"
        ><span>分析按键时长<small>比较谱面时值与实际松键</small></span
        ><input
          v-model="settings.checkDurations"
          type="checkbox"
          role="switch"
      /></label>
      <template v-if="settings.checkOnsets || settings.checkDurations">
        <label
          class="field-label"
          for="timing-tolerance"
          >时值分析容差</label
        >
        <select
          id="timing-tolerance"
          v-model.number="settings.timingToleranceMs"
          class="settings-select"
        >
          <option :value="100">±100 ms</option>
          <option :value="200">±200 ms</option>
          <option :value="300">±300 ms</option>
        </select>
        <p class="field-help">
          按示范速度分析，不影响音高完成判定。关闭自动下一题可停留查看；踏板余音不计入按键时长。
        </p>
      </template>
    </fieldset>
    <div class="settings-divider" />
    <div class="section-heading">
      <h3>
        <UiIcon
          name="keyboard"
          :size="17"
        />
        MIDI 设备
      </h3>
      <button
        class="icon-button"
        :disabled="busy"
        aria-label="刷新 MIDI 设备"
        @click="emit('refresh')"
      >
        <UiIcon
          name="refresh"
          :size="16"
        />
      </button>
    </div>
    <label
      class="sr-only"
      for="midi-input"
      >输入设备</label
    >
    <select
      id="midi-input"
      class="settings-select"
      :value="selected"
      :disabled="busy"
      @change="selectPort"
    >
      <option value="">屏幕／电脑键盘</option>
      <option
        v-for="port in ports"
        :key="port.id"
        :value="port.id"
      >
        {{ port.name }}
      </option>
    </select>
    <button
      class="text-button midi-connect"
      :disabled="busy"
      @click="emit('refresh')"
    >
      {{ busy ? '正在连接…' : '查找 MIDI 键盘' }} <span aria-hidden="true">↗</span>
    </button>
    <p
      v-if="error"
      class="field-help error-text"
      role="status"
    >
      {{ error }}
    </p>
    <p
      v-else
      class="field-help"
    >
      {{ native ? '使用系统 MIDI 输入。' : 'Chrome 需要允许访问 MIDI 设备。' }}
      首次连接后在此选择你的琴。
    </p>
  </aside>
</template>
<style scoped>
.settings-panel {
  padding: 23px 21px;
}
.settings-panel .section-heading {
  margin-bottom: 20px;
}
.settings-fields {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.field-label {
  font-size: 11px;
  color: #829075;
  display: block;
  margin: 21px 0 9px;
}
.field-label:first-child {
  margin-top: 0;
}
.settings-select {
  background: #fbfcf7;
  border: 1px solid #dfe5d5;
  border-radius: 5px;
  padding: 10px 9px;
  color: #5d7052;
  font-size: 11px;
  width: 100%;
}
.settings-select:disabled {
  opacity: 0.65;
}
.inline-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.inline-label > span {
  font-size: 13px;
  color: #4d7042;
}
.inline-label small {
  font-size: 9px;
  color: #9ba68f;
}
.settings-fields input[type='range'] {
  width: 100%;
  accent-color: #6d8b5d;
  height: 3px;
  display: block;
  margin: 17px 0 11px;
}
.range-labels {
  display: flex;
  justify-content: space-between;
  font-size: 9px;
  color: #a9b19e;
}
.settings-divider {
  height: 1px;
  background: #e7ebdf;
  margin: 22px 0;
}
.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  margin: 19px 0 0;
  font-size: 11px;
  color: #657b58;
}
.toggle-row small {
  display: block;
  font-size: 9px;
  font-weight: 400;
  color: #a0a994;
  margin-top: 6px;
  line-height: 1.6;
}
.toggle-row input {
  appearance: none;
  width: 28px;
  height: 16px;
  border: 1px solid #d1d9c6;
  background: #e3e8db;
  border-radius: 20px;
  position: relative;
  flex-shrink: 0;
  cursor: pointer;
}
.toggle-row input::before {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 10px;
  height: 10px;
  background: #fffefa;
  border-radius: 50%;
  transition: transform 0.15s;
}
.toggle-row input:checked {
  background: #73935f;
  border-color: #73935f;
}
.toggle-row input:checked::before {
  transform: translateX(12px);
}
.toggle-row input:disabled {
  opacity: 0.5;
  cursor: default;
}
.field-help {
  font-size: 10px;
  color: #a1a995;
  line-height: 1.85;
  margin: 12px 0 0;
}
.field-help.error-text {
  color: #a47a4f;
}
.icon-button {
  background: none;
  color: #849774;
  border: 0;
  padding: 0;
  display: inline-flex;
}
.midi-connect {
  margin-top: 12px;
  width: 100%;
  justify-content: space-between;
}
</style>
