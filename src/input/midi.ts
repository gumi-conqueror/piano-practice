import type { NoteEvent } from '../practice/attempt.ts';

export interface MidiPort {
  id: string;
  name: string;
}

/**
 * Decodes a MIDI 1.0 Note On/Off message. Note On with velocity 0 is a release.
 * Every other message, including sustain and other controllers, returns null.
 */
export function decodeMidi(data: ArrayLike<number>, at: number): NoteEvent | null {
  if (data.length !== 3) return null;
  const status = data[0];
  const midi = data[1];
  const velocity = data[2];
  const command = status & 0xf0;
  if ((command !== 0x80 && command !== 0x90) || midi > 127 || velocity > 127) return null;
  return {
    key: `midi:${status & 0x0f}:${midi}`,
    midi,
    on: command === 0x90 && velocity > 0,
    at,
  };
}
