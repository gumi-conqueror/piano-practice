<script setup lang="ts">
import type { Settings } from '../practice/music.ts';

const settings = defineModel<Settings>({ required: true });
/** Question settings stay fixed during a session; input monitoring can change any time. */
defineProps<{ locked: boolean }>();
</script>

<template>
  <aside
    class="card settings"
    aria-label="练习设置"
  >
    <h2>练习设置</h2>
    <fieldset :disabled="locked">
      <div class="field">
        <label for="rhythm">节奏</label>
        <select
          id="rhythm"
          v-model="settings.rhythm"
        >
          <option value="whole">全音符 · 1 个音</option>
          <option value="quarter">四分音符 · 4 个音</option>
          <option value="eighth">八分音符 · 8 个音</option>
          <option value="mixed">混合节奏 · 3–6 个音</option>
        </select>
      </div>
      <div class="field">
        <label for="range">音域</label>
        <select
          id="range"
          v-model="settings.range"
        >
          <option value="five">C4–G4 · 五指位置</option>
          <option value="octave">C4–C5 · 一个八度</option>
        </select>
      </div>
      <div class="field">
        <label for="interval">相邻音跨度</label>
        <select
          id="interval"
          v-model="settings.interval"
        >
          <option value="step">级进</option>
          <option value="third">三度以内</option>
          <option value="fifth">五度以内</option>
        </select>
      </div>
      <div class="field">
        <label
          for="tempo"
          class="row"
          >速度 <span class="value">♩ = {{ settings.tempo }}</span></label
        >
        <input
          id="tempo"
          v-model.number="settings.tempo"
          type="range"
          min="40"
          max="160"
          step="5"
        />
      </div>
      <div class="field">
        <label for="timing">节奏检查</label>
        <select
          id="timing"
          v-model="settings.timing"
        >
          <option value="off">不检查</option>
          <option value="loose">宽松 · ±200 ms</option>
          <option value="strict">严格 · ±100 ms</option>
        </select>
      </div>
      <label class="check">
        <input
          v-model="settings.autoNext"
          type="checkbox"
        />
        答对后自动下一题
      </label>
      <label class="check">
        <input
          v-model="settings.showNames"
          type="checkbox"
        />
        谱面显示音名
      </label>
      <label class="check">
        <input
          v-model="settings.referenceTone"
          type="checkbox"
        />
        听题前先播放 C4
      </label>
    </fieldset>
    <label class="check">
      <input
        v-model="settings.monitor"
        type="checkbox"
      />
      MIDI 键盘也由本应用发声
    </label>
    <p
      v-if="locked"
      class="hint"
    >
      结束练习后可修改设置。
    </p>
  </aside>
</template>

<style scoped>
.settings {
  display: grid;
  gap: 14px;
}
h2 {
  margin: 0;
  font-size: 15px;
}
fieldset {
  display: grid;
  gap: 14px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.field {
  display: grid;
  gap: 6px;
}
.field label {
  color: var(--muted);
  font-size: 13px;
}
.row {
  display: flex;
  justify-content: space-between;
}
.value {
  color: var(--text);
}
.check {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text);
}
fieldset:disabled {
  opacity: 0.55;
}
.hint {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}
</style>
