import { midi, mod, spellAt, staffStep, type Pitch } from '../theory/pitch.ts';
import {
  degreePitch,
  keyFromSignature,
  keyNameZh,
  pitchNameZh,
  type Key,
} from '../theory/scale.ts';
import type { Random } from './random.ts';
import { clamp01, name, type Engine } from './shared.ts';
import type { Answer, Mistake } from './types.ts';

type CounterpointMode = 'major' | 'minor' | 'dorian' | 'phrygian' | 'mixolydian' | 'aeolian';
const modalFinals: Record<string, number> = { dorian: 1, phrygian: 2, mixolydian: 4, aeolian: 5 };
const modeNamesZh: Record<CounterpointMode, string> = {
  major: '大调',
  minor: '小调',
  dorian: '多利亚调式',
  phrygian: '弗里几亚调式',
  mixolydian: '混合利底亚调式',
  aeolian: '爱奥利亚调式',
};

/** Diatonic line positions (0 = final) to pitches, in a key or on a white-key mode. */
function positionPitch(mode: CounterpointMode, key: Key, position: number, octave: number): Pitch {
  if (mode === 'major' || mode === 'minor') {
    const degree = mod(position, 7) + 1;
    const pitch = degreePitch(key, String(degree), octave);
    return { ...pitch, octave: pitch.octave + Math.floor(position / 7) };
  }
  const final = { letter: modalFinals[mode], alter: 0, octave };
  const step = staffStep(final) + position;
  const letter = mod(step, 7);
  const natural = spellAt(step, midi({ letter, alter: 0, octave: Math.floor(step / 7) }));
  return natural ?? final;
}

function isTritoneOrSeventh(from: Pitch, to: Pitch) {
  const semitones = Math.abs(midi(to) - midi(from)) % 12;
  const steps = Math.abs(staffStep(to) - staffStep(from));
  return semitones === 6 || steps === 6;
}

/**
 * A cantus firmus by rejection sampling: starts and ends on the final, ends 2–1, no repeated
 * notes, leaps of at most a fifth, a step back after a fourth or fifth, no two leaps in a row
 * in one direction and never three in a row, no tritone or seventh leaps, a single climax and
 * a range within an octave.
 */
export function generateCantus(
  mode: CounterpointMode,
  key: Key,
  length: number,
  octave: number,
  random: Random,
): Pitch[] {
  const moves = [-1, -1, -1, 1, 1, 1, -2, 2, -3, 3, -4, 4];
  for (let attempt = 0; attempt < 2000; attempt += 1) {
    const positions = [0];
    for (let i = 1; i < length - 2; i += 1) {
      const previous = positions[i - 1];
      const lastMove = i > 1 ? previous - positions[i - 2] : 0;
      const options = Math.abs(lastMove) >= 3 ? [-Math.sign(lastMove)] : moves;
      positions.push(previous + random.pick(options));
    }
    positions.push(1, 0);
    const pitches = positions.map((position) => positionPitch(mode, key, position, octave));
    const high = Math.max(...positions);
    const motion = positions.slice(1).map((position, i) => position - positions[i]);
    const isLeap = (move: number) => Math.abs(move) >= 2;
    const valid =
      Math.max(...positions) - Math.min(...positions) <= 7 &&
      positions.filter((position) => position === high).length === 1 &&
      positions
        .slice(1)
        .every(
          (position, i) => position !== positions[i] && Math.abs(position - positions[i]) <= 4,
        ) &&
      pitches.slice(1).every((pitch, i) => !isTritoneOrSeventh(pitches[i], pitch)) &&
      motion.every((move, i) => {
        const next = motion[i + 1] ?? 0;
        if (Math.abs(move) >= 3 && i < motion.length - 1 && next !== -Math.sign(move)) return false;
        if (isLeap(move) && isLeap(next) && Math.sign(move) === Math.sign(next)) return false;
        return !(isLeap(move) && isLeap(next) && isLeap(motion[i + 2] ?? 0));
      });
    if (valid) return pitches;
  }
  throw new Error('Cannot generate a cantus firmus');
}

export const counterpointEngine: Engine = (params, blueprint, random) => {
  const species = random.pick(params.ints('species', 1, 5, [1]));
  const voice = random.pick(params.list('voice', ['above', 'below'] as const, ['above']));
  const mode = random.pick(
    params.list(
      'modes',
      ['major', 'minor', 'dorian', 'phrygian', 'mixolydian', 'aeolian'] as const,
      ['major'],
    ),
  );
  params.finish();
  const key: Key =
    mode === 'major' || mode === 'minor'
      ? keyFromSignature(random.int(-2, 2), mode)
      : { tonic: { letter: modalFinals[mode], alter: 0 }, mode: 'minor' };
  const length = random.int(8, 11);
  const cantus = generateCantus(mode, key, length, voice === 'above' ? 3 : 4, random);
  const answer: Answer =
    species === 1 && blueprint.response.startsWith('keyboard')
      ? { kind: 'counterpoint', cantus, voice }
      : { kind: 'ungraded', reasonZh: '目前只能自动评判第一类对位（键盘作答）。' };
  return {
    values: {
      cantus: cantus.map(name).join(' '),
      key:
        mode === 'major' || mode === 'minor'
          ? keyNameZh(key)
          : `${pitchNameZh(key.tonic)} ${modeNamesZh[mode]}`,
      mode: modeNamesZh[mode],
      voice: voice === 'above' ? '上方' : '下方',
      species: String(species),
      length: String(length),
    },
    display: { groups: cantus.map((pitch) => [pitch]) },
    answer,
    features: { species: (species - 1) / 4, length: clamp01((length - 8) / 6) },
  };
};

const consonant = new Set([0, 3, 4, 7, 8, 9]);
const perfect = new Set([0, 7]);
const intervalNames: Record<number, string> = {
  0: '纯八度/同度',
  1: '小二度',
  2: '大二度',
  3: '小三度',
  4: '大三度',
  5: '纯四度',
  6: '三全音',
  7: '纯五度',
  8: '小六度',
  9: '大六度',
  10: '小七度',
  11: '大七度',
};

/**
 * Checks a first-species line against Open Music Theory's rules. Rules the book states as
 * forbidden are errors; rules it says to avoid are warnings.
 */
export function checkFirstSpecies(
  cantus: readonly Pitch[],
  line: readonly number[],
  voice: 'above' | 'below',
): Mistake[] {
  const mistakes: Mistake[] = [];
  const error = (index: number | undefined, detailZh: string) =>
    mistakes.push({ kind: 'rule', index, detailZh });
  const warn = (index: number | undefined, detailZh: string) =>
    mistakes.push({ kind: 'rule', index, detailZh, severity: 'warning' });
  if (line.length !== cantus.length) {
    error(undefined, `对位声部应有 ${cantus.length} 个音，实际弹了 ${line.length} 个。`);
    return mistakes;
  }
  const cf = cantus.map(midi);
  const gap = line.map((note, i) => (voice === 'above' ? note - cf[i] : cf[i] - note));
  const simple = gap.map((g) => mod(g, 12));
  const last = line.length - 1;
  gap.forEach((g, i) => {
    if (g < 0) warn(i, `第 ${i + 1} 个音声部交叉。`);
    if (!consonant.has(simple[i]))
      error(i, `第 ${i + 1} 个音形成不协和的${intervalNames[simple[i]]}。`);
    if (Math.abs(g) > 19) error(i, `第 ${i + 1} 个音两声部超过纯十二度。`);
    if (g === 0 && i !== 0 && i !== last) warn(i, `第 ${i + 1} 个音：同度只用于开头和结尾。`);
  });
  if (!perfect.has(simple[0]) || (voice === 'below' && simple[0] !== 0))
    error(
      0,
      voice === 'below'
        ? '下方对位必须以同度或八度开始（终止音）。'
        : '应以纯一度、纯五度或纯八度开始。',
    );
  if (simple[last] !== 0) error(last, '应以同度或八度结束。');
  const cpMove = line[last] - line[last - 1];
  const cfMove = cf[last] - cf[last - 1];
  if (
    !(
      Math.abs(cpMove) <= 2 &&
      Math.abs(cfMove) <= 2 &&
      Math.sign(cpMove) === -Math.sign(cfMove) &&
      cpMove !== 0
    )
  )
    error(last, '结尾应以反向级进进入同度或八度（clausula vera）。');
  // The voice rising to the final uses a leading tone (a half step), except in Phrygian, where
  // the cantus already falls a half step (2–1) and the counterpoint rises a whole step.
  if (cpMove > 0 && cpMove !== 1 && Math.abs(cfMove) !== 1)
    error(last, '上行到终止音的声部应使用导音（升高的第七级，半音进入终止音）。');
  let repeats = 0;
  let imperfectRun = 1;
  for (let i = 1; i < line.length; i += 1) {
    const up = line[i] - line[i - 1];
    const down = cf[i] - cf[i - 1];
    if (up === 0) repeats += 1;
    // Played keys carry no spelling, so a seventh is 10 or 11 semitones.
    const leap = Math.abs(up);
    const next = i < last ? line[i + 1] - line[i] : 0;
    if ([6, 10, 11].includes(leap % 12)) error(i, `第 ${i} 到第 ${i + 1} 个音是三全音或七度跳进。`);
    // Sixths are avoided except the ascending minor sixth; so are leaps beyond an octave.
    else if (leap > 12 || leap === 9 || (leap === 8 && up < 0))
      warn(i, `第 ${i} 到第 ${i + 1} 个音是六度或超过八度的跳进。`);
    if (leap >= 5 && i < last && !(Math.abs(next) <= 2 && Math.sign(next) === -Math.sign(up)))
      warn(i + 1, `第 ${i} 到第 ${i + 1} 个音的跳进之后应反向级进。`);
    if (leap >= 3 && Math.abs(next) >= 3 && Math.sign(next) === Math.sign(up))
      warn(i + 1, `第 ${i} 到第 ${i + 2} 个音连续同向跳进。`);
    const sameSize = simple[i] === simple[i - 1];
    if (perfect.has(simple[i]) && sameSize && (up !== 0 || down !== 0))
      error(i, `第 ${i} 到第 ${i + 1} 个音出现连续${simple[i] === 7 ? '五度' : '八度'}。`);
    else if (perfect.has(simple[i]) && up !== 0 && down !== 0 && Math.sign(up) === Math.sign(down))
      error(i, `第 ${i + 1} 个音以同向进行进入完全协和音程（直接五度/八度）。`);
    if (Math.sign(up) === Math.sign(down) && up !== 0 && (Math.abs(up) > 4 || Math.abs(down) > 4))
      warn(i, `第 ${i + 1} 个音：同向进行同时伴随大跳。`);
    // Thirds (3–4 semitones) and sixths (8–9) count by size, whatever their quality.
    const size = (value: number) => ([3, 4].includes(value) ? 3 : [8, 9].includes(value) ? 6 : 0);
    imperfectRun =
      size(simple[i]) !== 0 && size(simple[i]) === size(simple[i - 1]) ? imperfectRun + 1 : 1;
    if (imperfectRun === 4) error(i, `连续超过三个同类的不完全协和音程（第 ${i + 1} 个音）。`);
    if (voice === 'above' ? line[i] < cf[i - 1] : line[i] > cf[i - 1])
      warn(i, `第 ${i + 1} 个音与前一个定旋律音形成声部重叠。`);
  }
  if (repeats > 1) warn(undefined, `对位声部重复音过多（${repeats} 次，最多 1 次）。`);
  const high = Math.max(...line);
  if (line.filter((note) => note === high).length > 1)
    warn(undefined, '对位声部的最高音应只出现一次。');
  const cfHigh = cf.indexOf(Math.max(...cf));
  if (line.indexOf(high) === cfHigh) warn(cfHigh, '两个声部的高潮音不应同时出现。');
  return mistakes;
}
