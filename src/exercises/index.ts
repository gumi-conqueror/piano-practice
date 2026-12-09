import { counterpointEngine } from './counterpoint.ts';
import { closestToTarget, difficultyScore } from './difficulty.ts';
import { readParams } from './params.ts';
import { pcSetEngine, twelveToneEngine } from './post-tonal.ts';
import { createRandom } from './random.ts';
import { rhythmEngine } from './rhythm.ts';
import { fillPrompt, type Engine } from './shared.ts';
import {
  chordEngine,
  degreesEngine,
  intervalEngine,
  keyEngine,
  melodyEngine,
  noteEngine,
  progressionEngine,
  romanEngine,
  scaleEngine,
} from './tonal.ts';
import type { Blueprint, EngineName, Exercise } from './types.ts';

export { grade } from './grade.ts';
export { difficultyLevel, nextTarget, type Staircase } from './difficulty.ts';

const engines: Record<EngineName, Engine> = {
  note: noteEngine,
  interval: intervalEngine,
  scale: scaleEngine,
  key: keyEngine,
  chord: chordEngine,
  roman: romanEngine,
  progression: progressionEngine,
  degrees: degreesEngine,
  melody: melodyEngine,
  rhythm: rhythmEngine,
  'pc-set': pcSetEngine,
  'twelve-tone': twelveToneEngine,
  counterpoint: counterpointEngine,
};

export const engineNames = Object.keys(engines);

/** Generates one exercise from a blueprint. The same blueprint and seed give the same item. */
export function generateExercise(blueprint: Blueprint, seed: number): Exercise {
  const engine = blueprint.engine;
  if (!engine) throw new Error(`${blueprint.id} has no engine`);
  const generated = engines[engine](
    readParams(blueprint.params, engine),
    blueprint,
    createRandom(seed),
  );
  return {
    blueprint: blueprint.id,
    engine,
    seed,
    promptZh: fillPrompt(blueprint.promptZh, generated.values),
    display: generated.display,
    answer: generated.answer,
    features: generated.features,
    difficulty: difficultyScore(generated.features, blueprint.difficulty),
  };
}

/**
 * Generates `tries` candidates and returns the one nearest the target difficulty (0–1), with the
 * range of difficulty the blueprint's constraints produced.
 */
export function generateNear(
  blueprint: Blueprint,
  target: number,
  seed: number,
  tries = 32,
): { exercise: Exercise; range: [number, number] } {
  const candidates = Array.from({ length: tries }, (_, i) =>
    generateExercise(blueprint, (seed + i * 0x9e3779b1) >>> 0),
  );
  const { item, range } = closestToTarget(candidates, target);
  return { exercise: item, range };
}
