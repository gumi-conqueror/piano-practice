// Prints sample exercises for engine-backed blueprints, for reviewing the curriculum data.
// Usage: npm run curriculum:sample -- [id-substring] [count]
import { readFileSync } from 'node:fs';
import { readPart } from '../src/exercises/curriculum.ts';
import { difficultyLevel, generateExercise } from '../src/exercises/index.ts';
import { formatPitch } from '../src/theory/pitch.ts';

const [filter = '', count = '2'] = process.argv.slice(2);
const folder = new URL('../curriculum/omt/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(name, folder), 'utf8'));
const blueprints = load('book.json')
  .parts.flatMap((part) => readPart(load(`${part.id}.json`)).chapters)
  .flatMap((chapter) => chapter.exercises)
  .filter((blueprint) => blueprint.engine && blueprint.id.includes(filter));

const names = (pitches) => pitches.map((pitch) => formatPitch(pitch, true)).join(' ');
function describe(answer) {
  switch (answer.kind) {
    case 'notes':
      return `${answer.order === 'set' ? '同时' : '依次'}弹 ${names(answer.pitches)}${answer.octave === 'class' ? '（八度不限）' : ''}`;
    case 'chords':
      return answer.chords.map((chord) => `${chord.label}[${names(chord.pitches)}]`).join(' → ');
    case 'rhythm':
      return `拍出 ${answer.events.map((e) => `${e.rest ? '休' : ''}${+e.duration.toFixed(2)}`).join(' ')}（单位：四分音符）`;
    case 'choice':
      return answer.options
        .map((option, i) => (i === answer.correct ? `*${option}` : option))
        .join(' / ');
    case 'label':
      return `回答 ${answer.accepted.join(' 或 ')}`;
    case 'counterpoint':
      return `为定旋律 ${names(answer.cantus)} 写${answer.voice === 'above' ? '上方' : '下方'}对位`;
    default:
      return answer.reasonZh;
  }
}

for (const blueprint of blueprints) {
  console.log(`\n${blueprint.id}  [${blueprint.engine}]  ${blueprint.titleZh}`);
  for (let seed = 0; seed < Number(count); seed += 1) {
    const exercise = generateExercise(blueprint, seed);
    console.log(`  #${seed} L${difficultyLevel(exercise.difficulty)} ${exercise.promptZh}`);
    console.log(`      → ${describe(exercise.answer)}`);
  }
}
console.log(`\n${blueprints.length} blueprints`);
