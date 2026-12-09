import { midi, mod, spellAt, staffStep, type Pitch } from './pitch.ts';

export type Quality = 'dd' | 'd' | 'm' | 'M' | 'P' | 'A' | 'AA';

/** `size` is the generic interval counted inclusively: 1 = unison, 8 = octave, 10 = tenth. */
export interface Interval {
  quality: Quality;
  size: number;
}

const majorOrPerfect = [0, 2, 4, 5, 7, 9, 11];
const perfectOffsets: Partial<Record<Quality, number>> = { dd: -2, d: -1, P: 0, A: 1, AA: 2 };
const imperfectOffsets: Partial<Record<Quality, number>> = {
  dd: -3,
  d: -2,
  m: -1,
  M: 0,
  A: 1,
  AA: 2,
};

export function simpleSize(size: number): number {
  return mod(size - 1, 7) + 1;
}

/** Unisons, fourths, fifths and octaves (and their compounds) take perfect qualities. */
export function isPerfectSize(size: number): boolean {
  return [1, 4, 5].includes(simpleSize(size));
}

function offsets(size: number) {
  return isPerfectSize(size) ? perfectOffsets : imperfectOffsets;
}

export function isValidInterval(interval: Interval): boolean {
  return (
    Number.isInteger(interval.size) &&
    interval.size >= 1 &&
    offsets(interval.size)[interval.quality] !== undefined
  );
}

export function semitones(interval: Interval): number {
  const offset = offsets(interval.size)[interval.quality];
  if (offset === undefined || interval.size < 1)
    throw new Error(`Invalid interval ${formatInterval(interval)}`);
  const octaves = Math.floor((interval.size - 1) / 7);
  return majorOrPerfect[simpleSize(interval.size) - 1] + 12 * octaves + offset;
}

const qualities: Quality[] = ['dd', 'd', 'm', 'M', 'P', 'A', 'AA'];

export function parseInterval(text: string): Interval {
  const match = /^(dd|d|m|M|P|AA|A)(\d+)$/.exec(text);
  if (!match) throw new Error(`Invalid interval: ${text}`);
  const quality = qualities.find((q) => q === match[1]);
  const interval = { quality: quality ?? 'P', size: Number(match[2]) };
  if (!isValidInterval(interval)) throw new Error(`Invalid interval: ${text}`);
  return interval;
}

export function formatInterval(interval: Interval): string {
  return `${interval.quality}${interval.size}`;
}

const qualityZh: Record<Quality, string> = {
  dd: '倍减',
  d: '减',
  m: '小',
  M: '大',
  P: '纯',
  A: '增',
  AA: '倍增',
};
const digitsZh = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function numberZh(value: number): string {
  if (value < 10) return digitsZh[value];
  return `十${digitsZh[value - 10]}`;
}

/** Chinese name such as 大三度, 纯五度, 增四度, 小十度. */
export function intervalNameZh(interval: Interval): string {
  return `${qualityZh[interval.quality]}${numberZh(interval.size)}度`;
}

/**
 * The interval from `from` to `to`, measured from the lower note, with the direction of travel.
 * Returns null when the spelling implies more than a doubly augmented or diminished quality.
 */
export function intervalBetween(
  from: Pitch,
  to: Pitch,
): { interval: Interval; direction: -1 | 0 | 1 } | null {
  const steps = staffStep(to) - staffStep(from);
  const distance = midi(to) - midi(from);
  const direction = steps !== 0 ? Math.sign(steps) : Math.sign(distance);
  const size = Math.abs(steps) + 1;
  const span = direction < 0 ? -distance : distance;
  const octaves = Math.floor((size - 1) / 7);
  const offset = span - majorOrPerfect[simpleSize(size) - 1] - 12 * octaves;
  const table = offsets(size);
  const quality = qualities.find((q) => table[q] === offset);
  if (!quality) return null;
  return { interval: { quality, size }, direction: direction < 0 ? -1 : direction > 0 ? 1 : 0 };
}

/** Moves `pitch` by `interval` up (1) or down (-1), keeping correct spelling. */
export function transpose(pitch: Pitch, interval: Interval, direction: 1 | -1 = 1): Pitch | null {
  return spellAt(
    staffStep(pitch) + direction * (interval.size - 1),
    midi(pitch) + direction * semitones(interval),
  );
}

const inverted: Record<Quality, Quality> = {
  dd: 'AA',
  d: 'A',
  m: 'M',
  M: 'm',
  P: 'P',
  A: 'd',
  AA: 'dd',
};

/** Inversion of the simple interval: sizes sum to 9; major ↔ minor, augmented ↔ diminished. */
export function invertInterval(interval: Interval): Interval {
  // An octave inverts to a unison, so octaves count as size 8 rather than 1.
  const simple =
    interval.size > 1 && simpleSize(interval.size) === 1 ? 8 : simpleSize(interval.size);
  return { quality: inverted[interval.quality], size: 9 - simple };
}
