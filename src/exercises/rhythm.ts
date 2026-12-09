import type { Random } from './random.ts';
import { choice, clamp01, type Engine } from './shared.ts';
import type { Answer, RhythmEvent } from './types.ts';

/** Durations in quarter notes. `8t` is a triplet eighth. */
export const durations: Record<string, number> = {
  w: 4,
  h: 2,
  q: 1,
  '8': 0.5,
  '16': 0.25,
  'w.': 6,
  'h.': 3,
  'q.': 1.5,
  '8.': 0.75,
  '8t': 1 / 3,
};
const durationNames = Object.keys(durations);
const featureNames = ['rests', 'ties', 'dots', 'syncopation', 'triplets', 'swing'] as const;

export interface Meter {
  text: string;
  /** Bar length in quarter notes. */
  bar: number;
  /** Beat length in quarter notes: a dotted quarter in compound meters. */
  beat: number;
  compound: boolean;
}

export function parseMeter(text: string): Meter {
  const match = /^(\d+)\/(\d+)$/.exec(text);
  if (!match) throw new Error(`Invalid meter: ${text}`);
  const top = Number(match[1]);
  const bottom = Number(match[2]);
  if (![1, 2, 4, 8, 16].includes(bottom) || top < 1) throw new Error(`Invalid meter: ${text}`);
  const compound = bottom >= 8 && top > 3 && top % 3 === 0;
  const unit = 4 / bottom;
  return { text, bar: top * unit, beat: compound ? 3 * unit : unit, compound };
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const isMultiple = (value: number, unit: number) => near(value / unit, Math.round(value / unit));

/**
 * The features a rhythm shows. A tie is a note held across a barline, or held from off the
 * beat across the next beat (which is also a syncopation).
 */
function shownFeatures(events: readonly RhythmEvent[], meter: Meter): Set<string> {
  const shown = new Set<string>();
  for (const event of events) {
    if (event.rest) {
      shown.add('rests');
      continue;
    }
    const end = event.start + event.duration - 1e-6;
    const crosses = (unit: number) =>
      Math.floor(event.start / unit + 1e-6) !== Math.floor(end / unit);
    const syncopated = !isMultiple(event.start, meter.beat) && crosses(meter.beat);
    if (syncopated) shown.add('syncopation');
    if (syncopated || crosses(meter.bar)) shown.add('ties');
    if ([0.75, 1.5, 3, 6].some((value) => near(event.duration, value))) shown.add('dots');
    if (near(event.duration, 1 / 3)) shown.add('triplets');
    if (near(event.start % 1, 0.5)) shown.add('swing');
  }
  return shown;
}

/**
 * Fills bars left to right. A note may cross a beat only when it starts on a beat and lasts
 * whole beats, unless ties or syncopation are allowed. Triplets fill one whole beat. Every
 * requested feature appears at least once.
 */
export function generateRhythm(
  meter: Meter,
  bars: number,
  allowed: readonly string[],
  features: ReadonlySet<string>,
  random: Random,
): RhythmEvent[] {
  const values = allowed
    .flatMap((name) =>
      features.has('dots') && !name.includes('.') && name !== '8t' ? [name, `${name}.`] : [name],
    )
    .filter((name) => name !== '8t' && durations[name] !== undefined)
    .map((name) => durations[name]);
  const free = features.has('ties') || features.has('syncopation');
  // Triplets divide a quarter-note beat; other meters simply have none.
  const tripletBeat = !meter.compound && near(meter.beat, 1);
  const required = [...features].filter((feature) => feature !== 'triplets' || tripletBeat);
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const events: RhythmEvent[] = [];
    let position = 0;
    let failed = false;
    const end = meter.bar * bars;
    while (position < end - 1e-6 && !failed) {
      const beatStart = isMultiple(position, meter.beat);
      if (features.has('triplets') && beatStart && tripletBeat && random.next() < 0.3) {
        for (let i = 0; i < 3; i += 1)
          events.push({ start: position + i / 3, duration: 1 / 3, rest: false });
        position += 1;
        continue;
      }
      const nextBeat = (Math.floor(position / meter.beat + 1e-6) + 1) * meter.beat;
      const fits = values.filter((value) => {
        if (position + value > end + 1e-6) return false;
        const barEnd = (Math.floor(position / meter.bar + 1e-6) + 1) * meter.bar;
        if (position + value > barEnd + 1e-6 && !features.has('ties')) return false;
        if (position + value <= nextBeat + 1e-6) return true;
        return free || (beatStart && isMultiple(value, meter.beat));
      });
      if (fits.length === 0) {
        failed = true;
        break;
      }
      const value = random.pick(fits);
      events.push({ start: position, duration: value, rest: false });
      position += value;
    }
    if (failed) continue;
    if (features.has('rests'))
      for (const event of events.slice(1)) if (random.next() < 0.2) event.rest = true;
    const shown = shownFeatures(events, meter);
    if (required.every((feature) => shown.has(feature))) return events;
  }
  throw new Error('Cannot fill the meter with the allowed durations and features');
}

/** Expected tap times in beats, shifting swung off-beat eighths to two thirds of the beat. */
export function onsetBeats(events: readonly RhythmEvent[], swing: boolean): number[] {
  return events
    .filter((event) => !event.rest)
    .map((event) => {
      const offset = event.start % 1;
      return swing && near(offset, 0.5) ? event.start - offset + 2 / 3 : event.start;
    });
}

/**
 * A fixed rhythm such as a hemiola: duration tokens with `r` for rests (`rq`). It must fill
 * whole bars; a note may run across a barline, which counts as one tied note when tapping.
 */
export function patternEvents(tokens: readonly string[], meter: Meter): RhythmEvent[] {
  let position = 0;
  const events = tokens.map((token) => {
    const rest = token.startsWith('r');
    const duration = durations[rest ? token.slice(1) : token];
    if (duration === undefined) throw new Error(`Invalid rhythm token: ${token}`);
    const event = { start: position, duration, rest };
    position += duration;
    return event;
  });
  if (!isMultiple(position, meter.bar))
    throw new Error(`Pattern does not fill whole ${meter.text} bars`);
  return events;
}

/** Beat grouping of a meter's top number: 6 → 3+3, 5 → 2+3, 7 → 2+2+3. */
export function grouping(text: string): string {
  const top = Number(text.split('/')[0]);
  const groups = (count: number, size: number) => Array.from({ length: count }, () => size);
  if (top > 3 && top % 3 === 0) return groups(top / 3, 3).join('+');
  if (top % 2 === 0) return groups(top / 2, 2).join('+');
  return top < 5 ? String(top) : [...groups((top - 3) / 2, 2), 3].join('+');
}

export const rhythmEngine: Engine = (params, blueprint, random) => {
  const meters = params.strings('meters', ['4/4'], (text) => {
    try {
      parseMeter(text);
      return true;
    } catch {
      return false;
    }
  });
  const allowed = params.list('values', durationNames, ['h', 'q', '8']);
  const features = new Set(params.list('features', featureNames, []));
  const bars = params.int('bars', 1, 8, 1);
  const ask = params.one('ask', ['tap', 'meter'] as const, 'tap');
  const patterns = params.stringLists('patterns', [], (token) =>
    /^r?(w|h|q|8|16)\.?$|^r?8t$/.test(token),
  );
  params.finish();
  const meter = parseMeter(random.pick(meters));
  // A pattern only applies to meters whose bars it fills.
  const fitting = patterns.filter((pattern) => {
    try {
      patternEvents(pattern, meter);
      return true;
    } catch {
      return false;
    }
  });
  if (patterns.length && !fitting.length) throw new Error(`No rhythm pattern fits ${meter.text}`);
  const events = fitting.length
    ? patternEvents(random.pick(fitting), meter)
    : generateRhythm(meter, bars, allowed, features, random);
  const barCount = Math.round(
    events.reduce((end, e) => Math.max(end, e.start + e.duration), 0) / meter.bar,
  );
  const swing = features.has('swing');
  const notes = events.filter((event) => !event.rest);
  const shortest = Math.min(...notes.map((event) => event.duration));
  const shown = shownFeatures(events, meter);
  const meterChoices = [...new Set([...meters, '2/4', '3/4', '4/4', '6/8', '9/8', '12/8'])];
  const answer: Answer =
    ask === 'meter'
      ? blueprint.response === 'choice'
        ? choice(meter.text, meterChoices, random)
        : { kind: 'label', accepted: [meter.text], format: 'text' }
      : blueprint.response.startsWith('keyboard')
        ? { kind: 'rhythm', events, tempo: 80, swing }
        : { kind: 'ungraded', reasonZh: '节奏题需要用键盘拍出。' };
  return {
    values: {
      meter: meter.text,
      bars: String(barCount),
      tempo: '80',
      grouping: grouping(meter.text),
    },
    display: { groups: [], rhythm: { meter: meter.text, events } },
    answer,
    features: {
      subdivision: clamp01(shortest >= 1 ? 0 : shortest >= 0.5 ? 0.4 : shortest > 0.3 ? 0.8 : 0.9),
      syncopation: shown.has('syncopation') ? 1 : 0,
      'compound-meter': meter.compound ? 1 : 0,
      ties: shown.has('ties') ? 1 : 0,
      tuplets: shown.has('triplets') ? 1 : 0,
    },
  };
};
