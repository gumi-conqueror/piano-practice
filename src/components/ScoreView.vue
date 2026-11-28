<script setup lang="ts">
import { onMounted, onScopeDispose, useTemplateRef, watch } from 'vue';
import { Annotation, Beam, Formatter, Renderer, Stave, StaveNote, Voice } from 'vexflow/bravura';
import { noteName, type Question } from '../practice/music.ts';

const props = defineProps<{ question: Question; cursor: number; showNames: boolean }>();
const host = useTemplateRef<HTMLDivElement>('host');
const durations: Record<number, string> = { 4: 'w', 2: 'h', 1: 'q', 0.5: '8' };
// VexFlow paints SVG with literal colors; these match --text, --ok and --accent in style.css.
const colors = { pending: '#1f2933', played: '#1a7f4b', current: '#2f5fd0' };
let observer: ResizeObserver | null = null;

function draw() {
  const element = host.value;
  if (!element) return;
  element.replaceChildren();
  const width = Math.max(300, element.clientWidth);
  const renderer = new Renderer(element, Renderer.Backends.SVG);
  renderer.resize(width, 150);
  const context = renderer.getContext();
  const stave = new Stave(0, 15, width - 1).addClef('treble').addTimeSignature('4/4');
  stave.setContext(context).draw();
  const notes = props.question.notes.map((note, index) => {
    const name = noteName(note.midi);
    const key = `${name.slice(0, -1).toLowerCase()}/${name.slice(-1)}`;
    const staveNote = new StaveNote({ keys: [key], duration: durations[note.beats] });
    const color =
      index < props.cursor
        ? colors.played
        : index === props.cursor
          ? colors.current
          : colors.pending;
    staveNote.setStyle({ fillStyle: color, strokeStyle: color });
    if (props.showNames) {
      const label = new Annotation(name)
        .setFont('system-ui, sans-serif', '12px')
        .setVerticalJustification('bottom');
      staveNote.addModifier(label, 0);
    }
    return staveNote;
  });
  const voice = new Voice({ numBeats: 4, beatValue: 4 }).addTickables(notes);
  const beams = Beam.generateBeams(notes);
  new Formatter().joinVoices([voice]).formatToStave([voice], stave);
  voice.draw(context, stave);
  for (const beam of beams) beam.setContext(context).draw();
}

// VexFlow measures glyphs, so draw after the bundled music font has loaded.
onMounted(async () => {
  await document.fonts.ready;
  if (!host.value) return;
  draw();
  observer = new ResizeObserver(draw);
  observer.observe(host.value);
});
watch(() => [props.question, props.cursor, props.showNames], draw);
onScopeDispose(() => observer?.disconnect());
</script>

<template>
  <div
    ref="host"
    class="score"
    role="img"
    :aria-label="`乐谱：${question.notes.map((note) => noteName(note.midi)).join('、')}`"
  />
</template>

<style scoped>
.score {
  height: 150px;
  overflow: hidden;
}
</style>
