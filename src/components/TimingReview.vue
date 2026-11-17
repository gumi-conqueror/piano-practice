<script setup lang="ts">
import { computed } from 'vue';
import { noteName } from '../practice/music.ts';
import type { NoteTiming, TimingCheck, TimingSettings } from '../practice/timing.ts';

const props = defineProps<{ notes: readonly NoteTiming[]; settings: TimingSettings }>();
function count(dimension: 'onset' | 'duration') {
  const measured = props.notes
    .map((note) => note[dimension])
    .filter((check) => check.kind === 'measured');
  return {
    checked: measured.length,
    within: measured.filter((check) => check.withinTolerance).length,
  };
}
const summary = computed(() => ({ onset: count('onset'), duration: count('duration') }));
function describe(check: TimingCheck, dimension: 'onset' | 'duration') {
  if (check.kind === 'unassessed')
    return {
      disabled: '未检查',
      anchor: '对齐音，不评早晚',
      unplayed: '未匹配',
      unreleased: '未收到松键',
      'no-anchor': '无对齐音',
    }[check.reason];
  const delta = Math.round(check.deltaMs);
  if (check.withinTolerance) return `范围内（${delta > 0 ? '+' : ''}${delta} ms）`;
  const direction = dimension === 'onset' ? (delta < 0 ? '早' : '晚') : delta < 0 ? '短' : '长';
  return `${direction} ${Math.abs(delta)} ms`;
}
</script>

<template>
  <section
    class="timing-review"
    aria-label="时值分析"
  >
    <h4>时值分析 <span>容差 ±{{ settings.timingToleranceMs }} ms</span></h4>
    <p v-if="settings.checkOnsets">
      <template v-if="summary.onset.checked"
        >起音：范围内 {{ summary.onset.within }} / {{ summary.onset.checked }}</template
      >
      <template v-else>起音：暂无可检查音符，首个正确音仅用于对齐。</template>
    </p>
    <p v-if="settings.checkDurations">
      <template v-if="summary.duration.checked"
        >按键时长：范围内 {{ summary.duration.within }} / {{ summary.duration.checked }}</template
      >
      <template v-else>按键时长：暂无完整按下与松开记录。</template>
    </p>
    <details>
      <summary>逐音偏差</summary>
      <table>
        <caption class="sr-only">
          时值分析明细
        </caption>
        <thead>
          <tr>
            <th scope="col">音符</th>
            <th scope="col">起音</th>
            <th scope="col">按键时长</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="note in notes"
            :key="note.targetIndex"
          >
            <th scope="row">{{ note.targetIndex + 1 }} · {{ noteName(note.midi) }}</th>
            <td :class="{ outside: note.onset.kind === 'measured' && !note.onset.withinTolerance }">
              {{ describe(note.onset, 'onset') }}
            </td>
            <td
              :class="{
                outside: note.duration.kind === 'measured' && !note.duration.withinTolerance,
              }"
            >
              {{ describe(note.duration, 'duration') }}
            </td>
          </tr>
        </tbody>
      </table>
    </details>
    <p class="timing-note">负偏差表示偏早或偏短；本分析不改变音高完成结果。</p>
  </section>
</template>

<style scoped>
.timing-review {
  border-top: 1px solid var(--border);
  margin-top: 18px;
  padding-top: 14px;
  font-size: 12px;
}
h4 {
  margin: 0 0 10px;
}
h4 span {
  font-weight: 400;
  color: var(--muted);
  margin-left: 10px;
  font-size: 11px;
}
p {
  margin: 8px 0;
}
summary {
  cursor: pointer;
  padding: 8px 0;
}
table {
  border-collapse: collapse;
  width: 100%;
  font-size: 11px;
  text-align: left;
}
th,
td {
  padding: 9px 5px;
  border-bottom: 1px solid var(--border);
  font-weight: 400;
}
th {
  color: var(--muted);
}
.outside {
  color: #87501f;
  background: #fff3e7;
}
.timing-note {
  color: var(--muted);
  font-size: 10px;
  line-height: 1.6;
}
</style>
