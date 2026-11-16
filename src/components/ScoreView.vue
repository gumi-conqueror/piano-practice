<script setup lang="ts">
import { onMounted, onScopeDispose, useTemplateRef, watch, type DeepReadonly } from 'vue';
import { Beam, Formatter, Renderer, Stave, StaveNote, Voice } from 'vexflow/bravura';
import { noteName, type Question } from '../practice/music.ts';

const props = defineProps<{
  question: DeepReadonly<Question>;
  cursor: number;
  showNames: boolean;
}>();
const host = useTemplateRef<HTMLDivElement>('staff');
const viewport = useTemplateRef<HTMLDivElement>('viewport');
let observer: ResizeObserver | null = null;
let ready = false;
let disposed = false;

function draw() {
  const element = host.value;
  if (!element || !ready || disposed) return;
  element.replaceChildren();
  const width = Math.max(
    props.question.notes.length > 4 ? 450 : 280,
    viewport.value?.clientWidth ?? 340,
  );
  const renderer = new Renderer(element, Renderer.Backends.SVG);
  renderer.resize(width, 175);
  const context = renderer.getContext();
  const stave = new Stave(8, 20, width - 16).addClef('treble').addTimeSignature('4/4');
  stave.setContext(context).draw();
  const notes = props.question.notes.map((note, index) => {
    const rendered = new StaveNote({ keys: [note.key], duration: note.duration });
    const color = index < props.cursor ? '#42836a' : '#283e35';
    rendered.setStyle({ fillStyle: color, strokeStyle: color });
    return rendered;
  });
  const voice = new Voice({ numBeats: 4, beatValue: 4 }).addTickables(notes);
  const beams = Beam.generateBeams(notes);
  new Formatter().joinVoices([voice]).formatToStave([voice], stave);
  voice.draw(context, stave);
  for (const beam of beams) beam.setContext(context).draw();
}

onMounted(async () => {
  await document.fonts.ready;
  if (disposed) return;
  ready = true;
  draw();
  observer = new ResizeObserver(draw);
  if (viewport.value) observer.observe(viewport.value);
});
watch(() => [props.question, props.cursor], draw);
onScopeDispose(() => {
  disposed = true;
  observer?.disconnect();
});
</script>
<template>
  <div
    ref="viewport"
    class="score-view"
    role="img"
    :aria-label="`乐谱：${question.notes.map((note) => noteName(note.midi)).join('、')}`"
  >
    <div
      ref="staff"
      class="staff-canvas"
    />
    <div
      v-if="showNames"
      class="note-names"
      aria-hidden="true"
    >
      <span
        v-for="(note, index) in question.notes"
        :key="index"
        :class="{ matched: index < cursor }"
        >{{ noteName(note.midi) }}</span
      >
    </div>
  </div>
</template>
<style scoped>
.score-view {
  min-width: 0;
  overflow-x: auto;
}
.staff-canvas {
  height: 175px;
}
.note-names {
  display: flex;
  justify-content: space-around;
  margin: -24px 22px 16px 100px;
  font-size: 12px;
  color: var(--muted);
}
.matched {
  color: var(--green);
}
</style>
