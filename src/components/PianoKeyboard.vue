<script setup lang="ts">
import { onScopeDispose } from 'vue';
import type { NoteEvent } from '../practice/attempt.ts';
import { noteName } from '../practice/music.ts';
import { pianoKeys } from '../input/useComputerKeys.ts';

defineProps<{ pressed: readonly number[] }>();
const emit = defineEmits<{ note: [note: NoteEvent] }>();

const whiteWidth = 100 / pianoKeys.filter((key) => !isBlack(key.midi)).length;
const keys = pianoKeys.map((key) => {
  const black = isBlack(key.midi);
  const whitesBefore = pianoKeys.filter((other) => other.midi < key.midi && !isBlack(other.midi));
  const left = whitesBefore.length * whiteWidth - (black ? whiteWidth * 0.3 : 0);
  return { ...key, black, left, label: key.code.slice(3) };
});

function isBlack(midi: number) {
  return [1, 3, 6, 8, 10].includes(midi % 12);
}

const pointers = new Map<number, number>();

function press(event: PointerEvent, midi: number) {
  if (event.button !== 0 || pointers.has(event.pointerId)) return;
  if (event.currentTarget instanceof HTMLElement)
    event.currentTarget.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, midi);
  emit('note', { key: `pointer:${event.pointerId}`, midi, on: true, at: performance.now() });
}

function release(pointerId: number) {
  const midi = pointers.get(pointerId);
  if (midi === undefined) return;
  pointers.delete(pointerId);
  emit('note', { key: `pointer:${pointerId}`, midi, on: false, at: performance.now() });
}

onScopeDispose(() => [...pointers.keys()].forEach(release));
</script>

<template>
  <div
    class="piano"
    role="group"
    aria-label="屏幕琴键 C4–C5"
  >
    <button
      v-for="key in keys"
      :key="key.midi"
      type="button"
      tabindex="-1"
      :class="['key', { black: key.black, down: pressed.includes(key.midi) }]"
      :style="{ left: `${key.left}%`, width: `${key.black ? whiteWidth * 0.6 : whiteWidth}%` }"
      :aria-label="noteName(key.midi)"
      @pointerdown.prevent="press($event, key.midi)"
      @pointerup="release($event.pointerId)"
      @pointercancel="release($event.pointerId)"
      @lostpointercapture="release($event.pointerId)"
    >
      <span v-if="!key.black">{{ noteName(key.midi) }}</span>
      <kbd>{{ key.label }}</kbd>
    </button>
  </div>
</template>

<style scoped>
.piano {
  position: relative;
  height: 150px;
  touch-action: none;
  user-select: none;
}
.key {
  position: absolute;
  top: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 4px;
  padding: 0 0 10px;
  border: 1px solid var(--border-strong);
  border-radius: 0 0 6px 6px;
  background: var(--surface);
  color: var(--muted);
  font-size: 12px;
  cursor: pointer;
}
.key:not(.black, :first-child) {
  border-left-width: 0;
}
.key.black {
  bottom: 38%;
  z-index: 1;
  border-color: var(--key-black);
  background: var(--key-black);
  color: #c8ced6;
}
.key.down {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
kbd {
  font: inherit;
  font-size: 11px;
  opacity: 0.7;
}
</style>
