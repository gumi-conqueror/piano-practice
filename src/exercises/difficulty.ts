/**
 * Item difficulty is the mean of the blueprint's difficulty factors, each 0–1, as computed by
 * the engine for the generated item. Factors the engine does not report are ignored; with no
 * listed factors, all reported features count. The scale is ordinal, not calibrated.
 */
export function difficultyScore(
  features: Record<string, number>,
  factors: readonly string[],
): number {
  const listed = factors.filter((factor) => factor in features);
  const used = listed.length ? listed : Object.keys(features);
  if (used.length === 0) return 0;
  return used.reduce((sum, factor) => sum + (features[factor] ?? 0), 0) / used.length;
}

/** 1–5 band for display; 0–0.2 is level 1. */
export function difficultyLevel(score: number): number {
  return Math.min(5, Math.floor(score * 5) + 1);
}

/**
 * Picks, among `count` candidates, the one closest to `target`, and reports the difficulty range
 * the hard constraints (blueprint params) allow. If the target lies outside that range, the
 * closest reachable item is returned rather than breaking a constraint.
 */
export function closestToTarget<T extends { difficulty: number }>(
  candidates: readonly T[],
  target: number,
): { item: T; range: [number, number] } {
  if (candidates.length === 0) throw new Error('No candidates');
  let item = candidates[0];
  for (const candidate of candidates)
    if (Math.abs(candidate.difficulty - target) < Math.abs(item.difficulty - target))
      item = candidate;
  const scores = candidates.map((candidate) => candidate.difficulty);
  return { item, range: [Math.min(...scores), Math.max(...scores)] };
}

export interface Staircase {
  target: number;
  streak: number;
}

/**
 * Two-down/one-up staircase: two correct answers in a row raise the target, one mistake lowers
 * it. It settles where the learner succeeds about 71% of the time.
 */
export function nextTarget(state: Staircase, correct: boolean, step = 0.1): Staircase {
  if (!correct) return { target: Math.max(0, state.target - step), streak: 0 };
  if (state.streak + 1 >= 2) return { target: Math.min(1, state.target + step), streak: 0 };
  return { target: state.target, streak: state.streak + 1 };
}
