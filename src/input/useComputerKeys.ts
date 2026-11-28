import { onScopeDispose } from 'vue';
import type { NoteEvent } from '../practice/attempt.ts';

/** The on-screen piano range. Computer keys follow a piano layout: A–K white, W E T Y U black. */
export const pianoKeys = [
  { midi: 60, code: 'KeyA' },
  { midi: 61, code: 'KeyW' },
  { midi: 62, code: 'KeyS' },
  { midi: 63, code: 'KeyE' },
  { midi: 64, code: 'KeyD' },
  { midi: 65, code: 'KeyF' },
  { midi: 66, code: 'KeyT' },
  { midi: 67, code: 'KeyG' },
  { midi: 68, code: 'KeyY' },
  { midi: 69, code: 'KeyH' },
  { midi: 70, code: 'KeyU' },
  { midi: 71, code: 'KeyJ' },
  { midi: 72, code: 'KeyK' },
];
const byCode = new Map(pianoKeys.map((key) => [key.code, key.midi]));

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))
  );
}

/** Turns computer key presses into notes. Losing focus releases every held key. */
export function useComputerKeys(onNote: (note: NoteEvent) => void) {
  const held = new Map<string, number>();

  function keydown(event: KeyboardEvent) {
    const midi = byCode.get(event.code);
    if (midi === undefined || event.repeat || event.ctrlKey || event.metaKey || event.altKey)
      return;
    if (isTyping(event.target) || held.has(event.code)) return;
    event.preventDefault();
    held.set(event.code, midi);
    onNote({ key: `key:${event.code}`, midi, on: true, at: performance.now() });
  }

  function release(code: string) {
    const midi = held.get(code);
    if (midi === undefined) return;
    held.delete(code);
    onNote({ key: `key:${code}`, midi, on: false, at: performance.now() });
  }

  const keyup = (event: KeyboardEvent) => release(event.code);
  const releaseAll = () => [...held.keys()].forEach(release);

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', releaseAll);
  onScopeDispose(() => {
    releaseAll();
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', releaseAll);
  });
}
