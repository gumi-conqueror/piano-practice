<script setup lang="ts">
import type { PracticeCommand } from '../practice/commands.ts';
import { noteName } from '../practice/music.ts';
import { pianoKeys as keys, usePianoInput } from '../platform/input/usePianoInput.ts';

defineProps<{ pressed: readonly number[] }>();
const emit = defineEmits<{ command: [command: PracticeCommand] }>();
const { pointerDown, pointerUp, buttonDown, releaseButton } = usePianoInput((command) =>
  emit('command', command),
);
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
      @pointerup="pointerUp"
      @pointercancel="pointerUp"
      @lostpointercapture="pointerUp"
      @keydown.space.prevent="buttonDown($event, key.midi)"
      @keyup.space.prevent
      @keydown.enter.prevent="buttonDown($event, key.midi)"
      @keyup.enter.prevent
      @blur="releaseButton(key.midi)"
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
