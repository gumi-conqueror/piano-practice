<script setup lang="ts">
import { onMounted, onScopeDispose } from 'vue';
import type { NoteInput } from '../practice/attempt.ts';
import { noteName } from '../practice/music.ts';

defineProps<{ pressed: readonly number[] }>();
const emit = defineEmits<{ note: [note: NoteInput] }>();
const keys = [
  { midi: 60, code: 'KeyA', label: 'A', black: false, position: 0 },
  { midi: 61, code: 'KeyW', label: 'W', black: true, position: 0.68 },
  { midi: 62, code: 'KeyS', label: 'S', black: false, position: 1 },
  { midi: 63, code: 'KeyE', label: 'E', black: true, position: 1.68 },
  { midi: 64, code: 'KeyD', label: 'D', black: false, position: 2 },
  { midi: 65, code: 'KeyF', label: 'F', black: false, position: 3 },
  { midi: 66, code: 'KeyT', label: 'T', black: true, position: 3.68 },
  { midi: 67, code: 'KeyG', label: 'G', black: false, position: 4 },
  { midi: 68, code: 'KeyY', label: 'Y', black: true, position: 4.68 },
  { midi: 69, code: 'KeyH', label: 'H', black: false, position: 5 },
  { midi: 70, code: 'KeyU', label: 'U', black: true, position: 5.68 },
  { midi: 71, code: 'KeyJ', label: 'J', black: false, position: 6 },
  { midi: 72, code: 'KeyK', label: 'K', black: false, position: 7 },
];
const active = new Map<string, number>();
function down(source: string, midi: number) {
  if (active.has(source)) return;
  active.set(source, midi);
  emit('note', { key: source, midi, velocity: 90, at: performance.now(), kind: 'on' });
}
function up(source: string) {
  const midi = active.get(source);
  if (midi === undefined) return;
  active.delete(source);
  emit('note', { key: source, midi, velocity: 0, at: performance.now(), kind: 'off' });
}
function pointerDown(event: PointerEvent, midi: number) {
  if (event.button !== 0) return;
  if (event.currentTarget instanceof HTMLElement)
    event.currentTarget.setPointerCapture(event.pointerId);
  down(`screen:${event.pointerId}`, midi);
}
function keydown(event: KeyboardEvent) {
  const target = event.target;
  if (
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    (target instanceof HTMLElement &&
      (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)))
  )
    return;
  const key = keys.find((item) => item.code === event.code);
  if (!key) return;
  event.preventDefault();
  down(`keyboard:${event.code}`, key.midi);
}
function keyup(event: KeyboardEvent) {
  up(`keyboard:${event.code}`);
}
function release() {
  for (const source of [...active.keys()]) up(source);
}
onMounted(() => {
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', release);
});
onScopeDispose(() => {
  release();
  window.removeEventListener('keydown', keydown);
  window.removeEventListener('keyup', keyup);
  window.removeEventListener('blur', release);
});
</script>
<template>
  <div
    class="piano"
    role="group"
    aria-label="屏幕钢琴，C4 到 C5"
  >
    <button
      v-for="key in keys"
      :key="key.midi"
      class="piano-key"
      :class="{ black: key.black, down: pressed.includes(key.midi) }"
      :style="{ left: `${key.position * 12.5}%`, width: key.black ? '8%' : '12.5%' }"
      :aria-label="`琴键 ${noteName(key.midi)}`"
      :aria-pressed="pressed.includes(key.midi)"
      @pointerdown.prevent="pointerDown($event, key.midi)"
      @pointerup="up(`screen:${$event.pointerId}`)"
      @pointercancel="up(`screen:${$event.pointerId}`)"
      @lostpointercapture="up(`screen:${$event.pointerId}`)"
      @keydown.space.prevent="down(`button:${key.midi}`, key.midi)"
      @keyup.space.prevent="up(`button:${key.midi}`)"
      @keydown.enter.prevent="down(`button:${key.midi}`, key.midi)"
      @keyup.enter.prevent="up(`button:${key.midi}`)"
      @blur="up(`button:${key.midi}`)"
    >
      <span class="key-note">{{ noteName(key.midi) }}</span
      ><span class="key-letter">{{ key.label }}</span>
    </button>
  </div>
</template>
<style scoped>
.piano {
  height: 166px;
  position: relative;
  border: 1px solid #c6cec7;
  border-radius: 0 0 9px 9px;
  background: #ddd;
  overflow: hidden;
  touch-action: none;
}
.piano-key {
  position: absolute;
  top: 0;
  height: 100%;
  padding: 0 0 12px;
  background: linear-gradient(#f5f5ef 0%, #fff 80%);
  border: 0;
  border-right: 1px solid #c9cec7;
  border-radius: 0 0 5px 5px;
  box-shadow: inset 0 -4px 0 #e4e7df;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 7px;
  color: #56635c;
  user-select: none;
  touch-action: none;
}
.piano-key.black {
  height: 62%;
  z-index: 1;
  background: linear-gradient(#303d35, #182b23);
  color: #d7ded7;
  border: 1px solid #15281f;
  box-shadow:
    inset 0 -5px 0 #3b4941,
    0 3px 4px #13271b25;
}
.key-note {
  font-size: 11px;
}
.key-letter {
  font:
    11px ui-monospace,
    monospace;
  opacity: 0.55;
}
.piano-key:hover {
  background: #f0f4e8;
}
.piano-key.black:hover {
  background: #45574b;
}
.piano-key.down {
  background: #cadcc0;
  box-shadow: inset 0 -2px 0 #97b69d;
  color: #174d37;
}
.piano-key.black.down {
  background: #6b9775;
}
.piano-key:focus-visible {
  outline: 3px solid #a9bb83;
  outline-offset: -4px;
}
</style>
