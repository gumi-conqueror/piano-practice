import { chordNameZh, identifyChord } from '../theory/chord.ts';
import { midi, mod, pitchClass, spellMidi, type Pitch } from '../theory/pitch.ts';
import {
  formatPcs,
  intervalClassVector,
  parsePcs,
  pcSet,
  primeForm,
} from '../theory/post-tonal.ts';
import { checkFirstSpecies } from './counterpoint.ts';
import { onsetBeats } from './rhythm.ts';
import { name } from './shared.ts';
import type {
  Answer,
  Evaluation,
  Exercise,
  LearnerResponse,
  Mistake,
  PlayedNote,
} from './types.ts';

/** Notes pressed within this many ms of the first one form one chord. */
export const chordWindowMs = 150;
/** Allowed tap deviation for rhythm answers. */
export const tapToleranceMs = 120;

const pcName = (pc: number) => name(spellMidi(60 + pc)).replace(/\d+$/, '');

function result(mistakes: Mistake[], score: number): Evaluation {
  const errors = mistakes.filter((mistake) => mistake.severity !== 'warning');
  return { correct: errors.length === 0, score: Math.max(0, Math.min(1, score)), mistakes };
}

function onsets(notes: readonly PlayedNote[]): PlayedNote[] {
  return [...notes].sort((a, b) => a.start - b.start);
}

function gradeSet(answer: Extract<Answer, { kind: 'notes' }>, played: PlayedNote[]): Evaluation {
  const project = (value: number) => (answer.octave === 'exact' ? value : mod(value, 12));
  const label = (value: number) =>
    answer.octave === 'exact' ? name(spellMidi(value)) : pcName(value);
  const expected = new Set(answer.pitches.map((pitch) => project(midi(pitch))));
  const keys = played.map((note) => note.midi);
  const got = new Set(keys.map(project));
  const mistakes: Mistake[] = [];
  if (answer.match === 'any') {
    const hit = [...got].some((value) => expected.has(value));
    const wrong = [...got].filter((value) => !expected.has(value));
    if (!hit)
      mistakes.push({
        kind: 'missing',
        detailZh: `应弹 ${[...expected].map(label).join(' 或 ')}。`,
      });
    for (const value of wrong) mistakes.push({ kind: 'extra', detailZh: `多了 ${label(value)}。` });
    return result(mistakes, hit ? 1 - 0.25 * wrong.length : 0);
  }
  const missing = [...expected].filter((value) => !got.has(value));
  const extra = [...got].filter((value) => !expected.has(value));
  if (answer.octave === 'exact') {
    // A right pitch class in the wrong octave is one octave mistake, not a miss plus an extra.
    for (const value of [...missing]) {
      const wrong = extra.find((other) => mod(other - value, 12) === 0);
      if (wrong === undefined) continue;
      mistakes.push({
        kind: 'octave',
        detailZh: `${label(value)} 弹成了 ${label(wrong)}，八度不对。`,
      });
      missing.splice(missing.indexOf(value), 1);
      extra.splice(extra.indexOf(wrong), 1);
    }
  }
  if (
    expected.size === 1 &&
    missing.length === 1 &&
    extra.length === 1 &&
    Math.abs(missing[0] - extra[0]) === 1
  )
    mistakes.push({
      kind: 'quality',
      detailZh: `差了半音：应为 ${label(missing[0])}，弹了 ${label(extra[0])}。`,
    });
  else {
    for (const value of missing)
      mistakes.push({ kind: 'missing', detailZh: `缺少 ${label(value)}。` });
    for (const value of extra) mistakes.push({ kind: 'extra', detailZh: `多了 ${label(value)}。` });
  }
  if (answer.bass !== undefined && keys.length > 0) {
    const bass = mod(Math.min(...keys), 12);
    if (bass !== answer.bass)
      mistakes.push({
        kind: 'bass',
        detailZh: `最低音应为 ${pcName(answer.bass)}，弹的是 ${pcName(bass)}。`,
      });
  }
  if (mistakes.length && expected.size >= 3) {
    const chord = identifyChord(keys);
    if (chord)
      mistakes.push({
        kind: 'chord',
        detailZh: `你弹的是 ${chordNameZh(spellMidi(chord.rootPc + 60), chord.quality, chord.inversion)}。`,
        severity: 'warning',
      });
  }
  const matched =
    expected.size -
    missing.length -
    mistakes.filter((m) => m.kind === 'octave' || m.kind === 'quality').length;
  const penalty = 0.25 * extra.length + (mistakes.some((m) => m.kind === 'bass') ? 0.25 : 0);
  return result(mistakes, matched / expected.size - penalty);
}

/** Levenshtein alignment of expected against played values, reporting each edit. */
function align(expected: readonly number[], played: readonly number[]) {
  const rows = expected.length + 1;
  const cols = played.length + 1;
  const cost = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i += 1)
    for (let j = 1; j < cols; j += 1)
      cost[i][j] = Math.min(
        cost[i - 1][j] + 1,
        cost[i][j - 1] + 1,
        cost[i - 1][j - 1] + (expected[i - 1] === played[j - 1] ? 0 : 1),
      );
  const edits: { type: 'substitute' | 'missing' | 'extra'; i: number; j: number }[] = [];
  let i = expected.length;
  let j = played.length;
  while (i > 0 || j > 0) {
    if (
      i > 0 &&
      j > 0 &&
      cost[i][j] === cost[i - 1][j - 1] + (expected[i - 1] === played[j - 1] ? 0 : 1)
    ) {
      if (expected[i - 1] !== played[j - 1]) edits.push({ type: 'substitute', i: i - 1, j: j - 1 });
      i -= 1;
      j -= 1;
    } else if (i > 0 && cost[i][j] === cost[i - 1][j] + 1) {
      edits.push({ type: 'missing', i: i - 1, j });
      i -= 1;
    } else {
      edits.push({ type: 'extra', i, j: j - 1 });
      j -= 1;
    }
  }
  return { distance: cost[expected.length][played.length], edits: edits.reverse() };
}

function gradeSequence(
  answer: Extract<Answer, { kind: 'notes' }>,
  played: PlayedNote[],
): Evaluation {
  const exact = answer.octave === 'exact';
  const expectedKeys = answer.pitches.map(midi);
  const playedKeys = played.map((note) => note.midi);
  const project = (value: number) => (exact ? value : mod(value, 12));
  const label = (value: number) => (exact ? name(spellMidi(value)) : pcName(value));
  const { distance, edits } = align(expectedKeys.map(project), playedKeys.map(project));
  const mistakes: Mistake[] = edits.map((edit) => {
    if (edit.type === 'missing')
      return {
        kind: 'missing',
        index: edit.i,
        detailZh: `第 ${edit.i + 1} 个音 ${label(expectedKeys[edit.i])} 没有弹。`,
      };
    if (edit.type === 'extra')
      return { kind: 'extra', index: edit.j, detailZh: `多弹了 ${label(playedKeys[edit.j])}。` };
    const wanted = expectedKeys[edit.i];
    const got = playedKeys[edit.j];
    const kind =
      exact && mod(wanted - got, 12) === 0
        ? 'octave'
        : Math.abs(wanted - got) === 1
          ? 'quality'
          : 'order';
    return {
      kind,
      index: edit.i,
      detailZh: `第 ${edit.i + 1} 个音应为 ${label(wanted)}，弹了 ${label(got)}。`,
    };
  });
  return result(mistakes, 1 - distance / Math.max(expectedKeys.length, 1));
}

/** Splits played notes into chords: a new chord starts when a press comes after the window. */
export function groupChords(
  notes: readonly PlayedNote[],
  windowMs = chordWindowMs,
): PlayedNote[][] {
  const groups: PlayedNote[][] = [];
  for (const note of onsets(notes)) {
    const current = groups.at(-1);
    if (current && note.start - current[0].start <= windowMs) current.push(note);
    else groups.push([note]);
  }
  return groups;
}

function parallelPerfects(previous: PlayedNote[], next: PlayedNote[]): string[] {
  if (previous.length !== next.length || previous.length < 2) return [];
  const a = [...previous].map((n) => n.midi).sort((x, y) => x - y);
  const b = [...next].map((n) => n.midi).sort((x, y) => x - y);
  const found: string[] = [];
  for (let low = 0; low < a.length; low += 1)
    for (let high = low + 1; high < a.length; high += 1) {
      const before = mod(a[high] - a[low], 12);
      const after = mod(b[high] - b[low], 12);
      const moved = a[low] !== b[low] && a[high] !== b[high];
      if (moved && before === after && (before === 7 || before === 0))
        found.push(before === 7 ? '平行五度' : '平行八度');
    }
  return found;
}

function gradeChords(answer: Extract<Answer, { kind: 'chords' }>, notes: PlayedNote[]): Evaluation {
  const groups = groupChords(notes);
  const mistakes: Mistake[] = [];
  let total = 0;
  answer.chords.forEach((chord, index) => {
    const group = groups[index];
    if (!group) {
      mistakes.push({
        kind: 'missing',
        index,
        detailZh: `第 ${index + 1} 个和弦（${chord.label}）没有弹。`,
      });
      return;
    }
    const pcs = new Set(group.map((note) => mod(note.midi, 12)));
    const missing = chord.pcs.filter((pc) => !pcs.has(pc) && !chord.optional.includes(pc));
    const extra = [...pcs].filter((pc) => !chord.pcs.includes(pc));
    const bass = mod(Math.min(...group.map((note) => note.midi)), 12);
    const required = chord.pcs.length - chord.optional.filter((pc) => !pcs.has(pc)).length;
    let score = (required - missing.length) / required - 0.25 * extra.length;
    if (missing.length || extra.length) {
      const parts = [
        missing.length ? `缺 ${missing.map(pcName).join(' ')}` : '',
        extra.length ? `多 ${extra.map(pcName).join(' ')}` : '',
      ].filter(Boolean);
      mistakes.push({
        kind: 'chord',
        index,
        detailZh: `第 ${index + 1} 个和弦（${chord.label}）${parts.join('，')}。`,
      });
    }
    const top = mod(Math.max(...group.map((note) => note.midi)), 12);
    if (chord.top !== undefined && top !== chord.top) {
      score -= 0.25;
      mistakes.push({
        kind: 'chord',
        index,
        detailZh: `第 ${index + 1} 个和弦（${chord.label}）最高音应为 ${pcName(chord.top)}，弹的是 ${pcName(top)}。`,
      });
    }
    if (bass !== chord.bass) {
      score -= 0.25;
      mistakes.push({
        kind: 'bass',
        index,
        detailZh: `第 ${index + 1} 个和弦（${chord.label}）低音应为 ${pcName(chord.bass)}，弹的是 ${pcName(bass)}。`,
      });
    }
    total += Math.max(0, score);
  });
  for (let index = answer.chords.length; index < groups.length; index += 1)
    mistakes.push({ kind: 'extra', index, detailZh: `多弹了第 ${index + 1} 个和弦。` });
  if (answer.checkVoiceLeading)
    for (let index = 1; index < Math.min(groups.length, answer.chords.length); index += 1)
      for (const problem of parallelPerfects(groups[index - 1], groups[index]))
        mistakes.push({
          kind: 'voice-leading',
          index,
          detailZh: `第 ${index} 到第 ${index + 1} 个和弦之间出现${problem}。`,
        });
  const voiceLeading = mistakes.filter((m) => m.kind === 'voice-leading').length;
  const extraChords = Math.max(0, groups.length - answer.chords.length);
  return result(mistakes, total / answer.chords.length - 0.1 * voiceLeading - 0.1 * extraChords);
}

function gradeRhythm(answer: Extract<Answer, { kind: 'rhythm' }>, notes: PlayedNote[]): Evaluation {
  const beatMs = 60000 / answer.tempo;
  const expected = onsetBeats(answer.events, answer.swing).map((beat) => beat * beatMs);
  const taps = onsets(notes).map((note) => note.start);
  const mistakes: Mistake[] = [];
  if (taps.length === 0) return result([{ kind: 'missing', detailZh: '没有拍出任何音。' }], 0);
  // Align the first tap with the first expected onset.
  const shift = taps[0] - expected[0];
  const used = new Set<number>();
  let matched = 0;
  expected.forEach((time, index) => {
    let best = -1;
    for (let t = 0; t < taps.length; t += 1)
      if (
        !used.has(t) &&
        (best < 0 || Math.abs(taps[t] - shift - time) < Math.abs(taps[best] - shift - time))
      )
        best = t;
    const deviation = best < 0 ? Infinity : taps[best] - shift - time;
    if (Math.abs(deviation) <= tapToleranceMs) {
      used.add(best);
      matched += 1;
    } else if (Math.abs(deviation) <= beatMs / 2) {
      used.add(best);
      mistakes.push({
        kind: 'timing',
        index,
        detailZh: `第 ${index + 1} 个音${deviation < 0 ? '早' : '晚'}了 ${Math.round(Math.abs(deviation))} ms。`,
      });
    } else mistakes.push({ kind: 'missing', index, detailZh: `第 ${index + 1} 个音没有拍到。` });
  });
  const extra = taps.length - used.size;
  if (extra > 0) mistakes.push({ kind: 'extra', detailZh: `多拍了 ${extra} 下。` });
  return result(mistakes, (matched - 0.5 * extra) / expected.length);
}

function normalizeLabel(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/[\s–—\-_,，、]+/g, '')
    .replace(/[（）()]/g, '');
}

function gradeLabel(answer: Extract<Answer, { kind: 'label' }>, text: string): Evaluation {
  let ok: boolean;
  if (answer.format === 'text')
    ok = answer.accepted.some((accepted) => normalizeLabel(accepted) === normalizeLabel(text));
  else {
    const given = parsePcs(text);
    ok =
      given !== null &&
      answer.accepted.some((accepted) => {
        const wanted = parsePcs(accepted);
        if (!wanted) return false;
        return answer.format === 'pcs'
          ? wanted.join() === given.join()
          : [...new Set(wanted)].sort().join() === [...new Set(given)].sort().join();
      });
  }
  return ok
    ? result([], 1)
    : result([{ kind: 'label', detailZh: `正确答案：${answer.accepted[0]}。` }], 0);
}

function gradeSetClass(
  answer: Extract<Answer, { kind: 'set-class' }>,
  notes: PlayedNote[],
): Evaluation {
  const pcs = pcSet(notes.map((note) => note.midi));
  const mistakes: Mistake[] = [];
  if (pcs.length !== answer.size)
    mistakes.push({
      kind: 'chord',
      detailZh: `应有 ${answer.size} 个不同音级，弹了 ${pcs.length} 个。`,
    });
  else if (answer.prime && primeForm(pcs).join() !== answer.prime.join())
    mistakes.push({
      kind: 'chord',
      detailZh: `你弹的集合属于 ${formatPcs(primeForm(pcs), '()')}，应为 ${formatPcs(answer.prime, '()')}。`,
    });
  else if (answer.icv && intervalClassVector(pcs).join('') !== answer.icv.join(''))
    mistakes.push({
      kind: 'chord',
      detailZh: `你弹的集合音程级向量为 <${intervalClassVector(pcs).join('')}>，应为 <${answer.icv.join('')}>。`,
    });
  if (answer.bass !== undefined && notes.length > 0) {
    const bass = mod(Math.min(...notes.map((note) => note.midi)), 12);
    if (bass !== answer.bass)
      mistakes.push({
        kind: 'bass',
        detailZh: `最低音应为 ${pcName(answer.bass)}，弹的是 ${pcName(bass)}。`,
      });
  }
  return result(mistakes, 1 - 0.5 * mistakes.length);
}

function keyboardNotes(response: LearnerResponse): PlayedNote[] {
  if (!('notes' in response)) throw new Error('This exercise expects keyboard notes');
  return onsets(response.notes);
}

/** Grades a learner's response against an exercise's expected answer. */
export function grade(exercise: Exercise, response: LearnerResponse): Evaluation {
  const { answer } = exercise;
  switch (answer.kind) {
    case 'choice':
      if (!('choice' in response)) throw new Error('This exercise expects a choice');
      return response.choice === answer.correct
        ? result([], 1)
        : result(
            [{ kind: 'choice', detailZh: `正确答案：${answer.options[answer.correct]}。` }],
            0,
          );
    case 'label':
      if (!('label' in response)) throw new Error('This exercise expects a label');
      return gradeLabel(answer, response.label);
    case 'ungraded':
      return {
        correct: false,
        score: 0,
        mistakes: [{ kind: 'rule', detailZh: answer.reasonZh, severity: 'warning' }],
      };
    case 'notes': {
      // Ignored keys (such as the given note) never hide a key the answer needs.
      const expected = new Set(answer.pitches.map(midi));
      const ignore = new Set((answer.ignore ?? []).filter((key) => !expected.has(key)));
      const relevant = keyboardNotes(response).filter((note) => !ignore.has(note.midi));
      return answer.order === 'set' ? gradeSet(answer, relevant) : gradeSequence(answer, relevant);
    }
    case 'chords':
      return gradeChords(answer, keyboardNotes(response));
    case 'set-class':
      return gradeSetClass(answer, keyboardNotes(response));
    case 'rhythm':
      return gradeRhythm(answer, keyboardNotes(response));
    case 'counterpoint': {
      const line = keyboardNotes(response).map((note) => note.midi);
      const mistakes = checkFirstSpecies(answer.cantus, line, answer.voice);
      const errors = mistakes.filter((mistake) => mistake.severity !== 'warning').length;
      const warnings = mistakes.length - errors;
      return result(mistakes, 1 - errors / answer.cantus.length - 0.05 * warnings);
    }
  }
}

/** Pitch helpers for callers that show expected answers. */
export function expectedNames(pitches: readonly Pitch[], exact: boolean): string[] {
  return pitches.map((pitch) => (exact ? name(pitch) : pcName(pitchClass(pitch))));
}
