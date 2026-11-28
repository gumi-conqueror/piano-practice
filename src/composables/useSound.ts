import { onScopeDispose } from 'vue';
import type { Question } from '../practice/music.ts';

export type Sound = ReturnType<typeof useSound>;

/** Synthesized tones for demonstrations and input monitoring. No samples or network assets. */
export function useSound() {
  let context: AudioContext | null = null;
  let cancel: (() => void) | null = null;
  const scheduled = new Set<OscillatorNode>();
  const held = new Map<string, { oscillator: OscillatorNode; gain: GainNode }>();

  // Browsers start audio only after a user gesture. Every caller runs in or after one.
  function audio(): AudioContext {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => undefined);
    return context;
  }

  function tone(ctx: AudioContext, midi: number, when: number, seconds: number) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(0.18, when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.04, when + Math.max(0.05, seconds * 0.7));
    gain.gain.exponentialRampToValueAtTime(0.0001, when + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      scheduled.delete(oscillator);
    };
    oscillator.start(when);
    oscillator.stop(when + seconds + 0.02);
    return { oscillator, gain };
  }

  /** Plays a question once. Resolves true when it finishes, false when stopped early. */
  function play(question: Question, referenceTone: boolean): Promise<boolean> {
    stop();
    const ctx = audio();
    const beat = 60 / question.tempo;
    const lead = referenceTone ? 1.2 : 0;
    const start = ctx.currentTime + 0.1;
    if (referenceTone) scheduled.add(tone(ctx, 60, start, 0.7).oscillator);
    let end = 0;
    for (const note of question.notes) {
      scheduled.add(
        tone(ctx, note.midi, start + lead + note.start * beat, note.beats * beat * 0.9).oscillator,
      );
      end = Math.max(end, note.start + note.beats);
    }
    return new Promise((resolve) => {
      const timer = window.setTimeout(
        () => {
          cancel = null;
          resolve(true);
        },
        (0.1 + lead + end * beat) * 1000,
      );
      cancel = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
    });
  }

  function stop() {
    cancel?.();
    cancel = null;
    for (const oscillator of scheduled) oscillator.stop();
    scheduled.clear();
  }

  function noteOn(key: string, midi: number) {
    if (held.has(key)) return;
    const ctx = audio();
    held.set(key, tone(ctx, midi, ctx.currentTime, 4));
  }

  function noteOff(key: string) {
    const voice = held.get(key);
    if (!voice || !context) return;
    held.delete(key);
    // A short release avoids an audible click.
    const now = context.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0, now, 0.02);
    voice.oscillator.stop(now + 0.15);
  }

  onScopeDispose(() => {
    stop();
    context?.close().catch(() => undefined);
  });
  return { play, stop, noteOn, noteOff };
}
