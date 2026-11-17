import { onMounted, onScopeDispose } from 'vue';
import type { DispatchPractice } from '../../practice/commands.ts';

export const pianoKeys = [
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

export function usePianoInput(dispatch: DispatchPractice) {
  const active = new Map<string, number>();
  function down(source: string, midi: number) {
    if (active.has(source)) return;
    active.set(source, midi);
    dispatch({
      kind: 'note',
      playback: 'audition',
      note: { key: source, midi, velocity: 90, at: performance.now(), kind: 'on' },
    });
  }
  function up(source: string) {
    const midi = active.get(source);
    if (midi === undefined) return;
    active.delete(source);
    dispatch({
      kind: 'note',
      playback: 'audition',
      note: { key: source, midi, velocity: 0, at: performance.now(), kind: 'off' },
    });
  }
  function pointerDown(event: PointerEvent, midi: number) {
    if (event.button !== 0) return;
    if (event.currentTarget instanceof HTMLElement)
      event.currentTarget.setPointerCapture(event.pointerId);
    down(`screen:${event.pointerId}`, midi);
  }
  function pointerUp(event: PointerEvent) {
    up(`screen:${event.pointerId}`);
  }
  function buttonDown(event: KeyboardEvent, midi: number) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    down(`button:${event.code}:${midi}`, midi);
  }
  function releaseButton(midi: number) {
    up(`button:Space:${midi}`);
    up(`button:Enter:${midi}`);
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
    const key = pianoKeys.find((item) => item.code === event.code);
    if (!key) return;
    event.preventDefault();
    down(`keyboard:${event.code}`, key.midi);
  }
  function keyup(event: KeyboardEvent) {
    up(`keyboard:${event.code}`);
    for (const [source, midi] of active) {
      if (source === `button:${event.code}:${midi}`) up(source);
    }
  }
  function release() {
    for (const source of [...active.keys()]) up(source);
  }
  const hidden = () => {
    if (document.hidden) release();
  };
  onMounted(() => {
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', hidden);
  });
  onScopeDispose(() => {
    release();
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', release);
    document.removeEventListener('visibilitychange', hidden);
  });
  return { pointerDown, pointerUp, buttonDown, releaseButton };
}
