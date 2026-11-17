import type { NoteInput } from '../../practice/attempt.ts';
import { isRecord } from '../../practice/music.ts';

export interface MidiPort {
  id: string;
  name: string;
}

export function parsePorts(value: unknown): MidiPort[] {
  if (!Array.isArray(value)) throw new Error('Invalid MIDI device response');
  return value.map((port: unknown) => {
    if (!isRecord(port) || typeof port.id !== 'string' || typeof port.name !== 'string')
      throw new Error('Invalid MIDI device');
    return { id: port.id, name: port.name };
  });
}

// MIDI 1.0 channel voice messages; a zero-velocity Note On is a Note Off.
export function decodeMidi(data: ArrayLike<number>, source: string, at: number): NoteInput | null {
  const status = data[0];
  const midi = data[1];
  const velocity = data[2];
  if (
    data.length !== 3 ||
    status === undefined ||
    midi === undefined ||
    velocity === undefined ||
    !Number.isInteger(status) ||
    !Number.isInteger(midi) ||
    !Number.isInteger(velocity) ||
    status < 0x80 ||
    status > 0xef ||
    midi < 0 ||
    midi > 127 ||
    velocity < 0 ||
    velocity > 127 ||
    !Number.isFinite(at)
  )
    return null;
  const command = status & 0xf0;
  if (command !== 0x80 && command !== 0x90) return null;
  return {
    key: `${source}:${status & 0x0f}:${midi}`,
    midi,
    velocity,
    at,
    kind: command === 0x80 || velocity === 0 ? 'off' : 'on',
  };
}

export function parseNativeMidi(
  payload: unknown,
): { port: string; connection: string; data: number[] } | null {
  if (
    !isRecord(payload) ||
    typeof payload.port !== 'string' ||
    typeof payload.connection !== 'string' ||
    !Array.isArray(payload.data)
  )
    return null;
  const data: number[] = [];
  for (const value of payload.data) {
    if (typeof value !== 'number') return null;
    data.push(value);
  }
  return data.length === 3 ? { port: payload.port, connection: payload.connection, data } : null;
}
