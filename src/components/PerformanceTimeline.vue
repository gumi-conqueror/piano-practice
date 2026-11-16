<script setup lang="ts">
import { computed, type DeepReadonly } from 'vue';
import type { Attempt } from '../practice/attempt.ts';
import { noteName } from '../practice/music.ts';
const props = defineProps<{ attempt: DeepReadonly<Attempt> }>();
const notes = computed(() =>
  props.attempt.notes.filter((note) => note.verdict !== 'ignored').slice(-32),
);
const anchor = computed(() => notes.value[0]?.startedAt ?? props.attempt.startedAt);
const span = computed(() =>
  Math.max(
    (4 * 60000) / props.attempt.question.tempo,
    ...notes.value.map((note) => (note.endedAt ?? note.startedAt + 150) - anchor.value),
  ),
);
const style = (start: number, duration: number) => ({
  left: `${(Math.max(0, start) / span.value) * 100}%`,
  width: `${Math.max(1.8, (duration / span.value) * 100)}%`,
});
</script>
<template>
  <section
    class="timeline"
    aria-label="演奏回看"
  >
    <div class="section-heading">
      <h3>演奏回看</h3>
      <span>首音对齐 · 时值未评分</span>
    </div>
    <div class="timeline-row">
      <span>题目</span>
      <div class="track">
        <div
          v-for="(note, index) in attempt.question.notes"
          :key="index"
          class="note-bar target"
          :style="
            style(
              (note.startBeat * 60000) / attempt.question.tempo,
              ((note.beats * 60000) / attempt.question.tempo) * 0.9,
            )
          "
        >
          {{ noteName(note.midi) }}
        </div>
      </div>
    </div>
    <div class="timeline-row">
      <span>演奏</span>
      <div class="track">
        <div
          v-for="(note, index) in notes"
          :key="index"
          class="note-bar"
          :class="note.verdict"
          :style="
            style(
              note.startedAt - anchor,
              Math.max(70, (note.endedAt ?? note.startedAt + 150) - note.startedAt),
            )
          "
          :title="`${noteName(note.midi)} · ${note.verdict === 'correct' ? '正确' : '错音'} · ${note.endedAt === null ? '未收到松键' : `${Math.round(note.endedAt - note.startedAt)} ms`}`"
        >
          {{ note.verdict === 'wrong' ? '×' : '✓' }} {{ noteName(note.midi) }}
        </div>
      </div>
    </div>
    <p class="timeline-caption">
      绿色 ✓ 音高正确 / 橙色 × 错音 · 条形长度表示按键时长，不代表节奏评分。
    </p>
  </section>
</template>
<style scoped>
.timeline {
  padding: 20px 24px;
  border-top: 1px solid var(--border);
}
.timeline-row {
  display: grid;
  grid-template-columns: 34px 1fr;
  align-items: center;
  gap: 12px;
  font-size: 11px;
  color: var(--muted);
  margin: 12px 0;
}
.track {
  height: 28px;
  position: relative;
  background: repeating-linear-gradient(
    90deg,
    #e8ede5 0,
    #e8ede5 1px,
    transparent 1px,
    transparent 25%
  );
}
.note-bar {
  position: absolute;
  height: 24px;
  border-radius: 4px;
  font:
    10px/24px ui-monospace,
    monospace;
  white-space: nowrap;
  overflow: hidden;
  padding: 0 4px;
  box-sizing: border-box;
}
.target {
  background: #e8ede4;
  color: #7d897a;
}
.correct {
  background: #cce2d0;
  color: #285c40;
}
.wrong {
  background: #f1d7bd;
  color: #87501f;
}
.timeline-caption {
  font-size: 10px;
  color: var(--muted);
  margin-bottom: 0;
}
</style>
