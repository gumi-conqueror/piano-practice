<script setup lang="ts">
import { computed } from 'vue';
import { analyzeTiming, type Attempt } from '../practice/attempt.ts';
import { noteName } from '../practice/music.ts';

/** `toleranceMs` is null when timing is not checked; the bars still show what was played. */
const props = defineProps<{ attempt: Attempt; toleranceMs: number | null }>();

const view = computed(() => {
  const { attempt, toleranceMs } = props;
  const beatMs = 60000 / attempt.question.tempo;
  const timing = analyzeTiming(attempt, toleranceMs ?? Number.POSITIVE_INFINITY);
  const anchor = timing.anchor ?? attempt.notes.at(0)?.start ?? 0;
  const targets = attempt.question.notes.map((note) => ({
    label: noteName(note.midi),
    start: note.start * beatMs,
    length: note.beats * beatMs,
    state: 'target',
  }));
  const played = attempt.notes.map((note) => ({
    label: noteName(note.midi),
    start: note.start - anchor,
    length: (note.end ?? note.start + 150) - note.start,
    state: note.target === null ? 'wrong' : timing.notes[note.target]?.ok === false ? 'off' : 'ok',
  }));
  const bars = [...targets, ...played];
  const from = Math.min(0, ...bars.map((bar) => bar.start));
  const to = Math.max(...bars.map((bar) => bar.start + bar.length));
  const place = (bar: { start: number; length: number }) => ({
    left: `${((bar.start - from) / (to - from)) * 100}%`,
    width: `${Math.max(1.5, (bar.length / (to - from)) * 100)}%`,
  });
  const issues =
    toleranceMs === null
      ? []
      : timing.notes.flatMap((note, index) => {
          if (!note || note.ok) return [];
          const parts: string[] = [];
          if (Math.abs(note.onset) > toleranceMs)
            parts.push(`${note.onset < 0 ? '早' : '晚'} ${Math.round(Math.abs(note.onset))} ms`);
          if (note.duration !== null && Math.abs(note.duration) > toleranceMs)
            parts.push(
              `${note.duration < 0 ? '短' : '长'} ${Math.round(Math.abs(note.duration))} ms`,
            );
          return [`第 ${index + 1} 个音${parts.join('、')}`];
        });
  const within = timing.notes.filter((note) => note?.ok).length;
  return { targets, played, place, issues, within };
});
</script>

<template>
  <section
    class="timeline"
    aria-label="演奏回看"
  >
    <div class="row">
      <span class="label">谱面</span>
      <div class="track">
        <span
          v-for="(bar, index) in view.targets"
          :key="index"
          class="bar target"
          :style="view.place(bar)"
          >{{ bar.label }}</span
        >
      </div>
    </div>
    <div class="row">
      <span class="label">演奏</span>
      <div class="track">
        <span
          v-for="(bar, index) in view.played"
          :key="index"
          :class="['bar', bar.state]"
          :style="view.place(bar)"
          >{{ bar.label }}</span
        >
      </div>
    </div>
    <p class="legend">
      <span class="swatch ok" />音高正确
      <template v-if="toleranceMs !== null"><span class="swatch off" />节奏偏差</template>
      <span class="swatch wrong" />错音
      <span class="summary">
        <template v-if="toleranceMs === null">条形长度为按键时长，未检查节奏。</template>
        <template v-else>
          节奏 {{ view.within }} / {{ attempt.question.notes.length }} 在 ±{{ toleranceMs }} ms
          内<template v-if="view.issues.length">：{{ view.issues.join('；') }}</template>
        </template>
      </span>
    </p>
  </section>
</template>

<style scoped>
.timeline {
  display: grid;
  gap: 6px;
}
.row {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}
.label {
  color: var(--muted);
  font-size: 12px;
}
.track {
  position: relative;
  height: 26px;
  border-radius: 6px;
  background: var(--surface-2);
}
.bar {
  position: absolute;
  top: 2px;
  bottom: 2px;
  overflow: hidden;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 11px;
  line-height: 22px;
  white-space: nowrap;
  color: #fff;
}
.target {
  background: var(--border);
  color: var(--muted);
}
.ok,
.swatch.ok {
  background: var(--ok);
}
.off,
.swatch.off {
  background: var(--warn);
}
.wrong,
.swatch.wrong {
  background: var(--bad);
}
.legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin: 4px 0 0 44px;
  color: var(--muted);
  font-size: 12px;
}
.swatch {
  width: 10px;
  height: 10px;
  margin-left: 6px;
  border-radius: 2px;
}
.swatch:first-child {
  margin-left: 0;
}
.summary {
  flex-basis: 100%;
}
</style>
