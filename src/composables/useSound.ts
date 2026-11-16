import { onScopeDispose } from 'vue';
import type { Question } from '../practice/music.ts';

export function useSound() {
  let context: AudioContext | null = null;
  let epoch = 0;
  let cancelPlayback: (() => void) | null = null;
  const voices = new Set<OscillatorNode>();
  const held = new Map<string, OscillatorNode>();

  async function activate() {
    context ??= new AudioContext();
    await context.resume();
    if (context.state !== 'running') throw new Error('声音未能启动，请再次点击开始或重播。');
  }

  function voice(midi: number, when: number, seconds: number) {
    if (!context) return null;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(0.16, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.035, when + Math.max(0.02, seconds * 0.75));
    gain.gain.exponentialRampToValueAtTime(0.0001, when + seconds);
    oscillator.connect(gain).connect(context.destination);
    voices.add(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      voices.delete(oscillator);
    };
    oscillator.start(when);
    oscillator.stop(when + seconds + 0.02);
    return oscillator;
  }

  function stop() {
    epoch += 1;
    cancelPlayback?.();
    cancelPlayback = null;
    for (const oscillator of voices) oscillator.stop();
    voices.clear();
    held.clear();
  }

  async function play(question: Question, reference: boolean): Promise<boolean> {
    stop();
    const ticket = epoch;
    await activate();
    if (ticket !== epoch || !context) return false;
    const beat = 60 / question.tempo;
    const start = context.currentTime + 0.1;
    const lead = reference ? 1.1 : 0;
    if (reference) voice(60, start, 0.65);
    for (const note of question.notes)
      voice(note.midi, start + lead + note.startBeat * beat, note.beats * beat * 0.85);
    return new Promise((resolve) => {
      const timer = window.setTimeout(
        () => {
          cancelPlayback = null;
          resolve(ticket === epoch);
        },
        (lead + 4 * beat + 0.2) * 1000,
      );
      cancelPlayback = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
    });
  }

  function noteOn(key: string, midi: number) {
    if (held.has(key) || !context || context.state !== 'running') return;
    const oscillator = voice(midi, context.currentTime, 4);
    if (oscillator) held.set(key, oscillator);
  }

  function noteOff(key: string) {
    held.get(key)?.stop();
    held.delete(key);
  }

  onScopeDispose(() => {
    stop();
    void context?.close();
  });
  return { activate, play, stop, noteOn, noteOff };
}
