import { mod } from './pitch.ts';

/** Distinct pitch classes in ascending order. */
export function pcSet(values: readonly number[]): number[] {
  return [...new Set(values.map((value) => mod(value, 12)))].sort((a, b) => a - b);
}

export function transposePcs(pcs: readonly number[], n: number): number[] {
  return pcs.map((pc) => mod(pc + n, 12));
}

/** TnI: invert around 0, then transpose by n. */
export function invertPcs(pcs: readonly number[], n = 0): number[] {
  return pcs.map((pc) => mod(n - pc, 12));
}

function offsets(ordering: readonly number[]): number[] {
  return ordering.map((pc) => mod(pc - ordering[0], 12));
}

/**
 * Orders candidates by compactness. Both conventions first compare the span (first to last).
 * Rahn then compares first to second-to-last, third-to-last…; Forte compares first to second,
 * third…. Open Music Theory's set-class table follows Rahn on all 208 classes; Forte's packing
 * differs on 5-20, 6-Z29, 6-31, 7-Z18, 7-20 and 8-26.
 */
export type Packing = 'rahn' | 'forte';

function comparePacking(a: readonly number[], b: readonly number[], packing: Packing): number {
  const x = offsets(a);
  const y = offsets(b);
  const last = x.length - 1;
  const order =
    packing === 'rahn'
      ? Array.from({ length: last }, (_, i) => last - i)
      : [last, ...Array.from({ length: last - 1 }, (_, i) => i + 1)];
  for (const index of order) if (x[index] !== y[index]) return x[index] - y[index];
  return 0;
}

/** Normal order: the most compact rotation; a full tie keeps the one starting lowest. */
export function normalOrder(values: readonly number[], packing: Packing = 'rahn'): number[] {
  const sorted = pcSet(values);
  let best = sorted;
  for (let i = 1; i < sorted.length; i += 1) {
    const rotation = [...sorted.slice(i), ...sorted.slice(0, i)];
    const order = comparePacking(rotation, best, packing);
    if (order < 0 || (order === 0 && rotation[0] < best[0])) best = rotation;
  }
  return best;
}

/** Prime form: the normal order of the set or its inversion, transposed to 0, most compact. */
export function primeForm(values: readonly number[], packing: Packing = 'rahn'): number[] {
  const original = offsets(normalOrder(values, packing));
  const inverted = offsets(normalOrder(invertPcs(values), packing));
  return comparePacking(inverted, original, packing) < 0 ? inverted : original;
}

/** Interval-class vector: how many of each interval class 1–6 the set contains. */
export function intervalClassVector(values: readonly number[]): number[] {
  const pcs = pcSet(values);
  const vector = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < pcs.length; i += 1)
    for (let j = i + 1; j < pcs.length; j += 1) {
      const interval = mod(pcs[j] - pcs[i], 12);
      vector[Math.min(interval, 12 - interval) - 1] += 1;
    }
  return vector;
}

/** Number of n (0–11) with Tn(set) = set, and with TnI(set) = set. */
export function symmetry(values: readonly number[]): {
  transpositional: number;
  inversional: number;
} {
  const pcs = pcSet(values);
  const same = (other: number[]) => pcSet(other).join() === pcs.join();
  let transpositional = 0;
  let inversional = 0;
  for (let n = 0; n < 12; n += 1) {
    if (same(transposePcs(pcs, n))) transpositional += 1;
    if (same(invertPcs(pcs, n))) inversional += 1;
  }
  return { transpositional, inversional };
}

/** Writes pcs with T = 10 and E = 11 as the book does, e.g. `[T,0,4]` or `(014)`. */
export function formatPcs(pcs: readonly number[], brackets: '[]' | '()' | '{}' = '[]'): string {
  const digits = pcs.map((pc) => (pc === 10 ? 'T' : pc === 11 ? 'E' : String(pc)));
  return brackets === '()'
    ? `(${digits.join('')})`
    : `${brackets[0]}${digits.join(',')}${brackets[1]}`;
}

/** Reads `[T,0,4]`, `(014)`, `{10, 0, 4}` (t/e and A/B also work); null if it is not a list of pitch classes. */
export function parsePcs(text: string): number[] | null {
  const body = text.trim().replace(/^[[({<]|[\])}>]$/g, '');
  const tokens = body.includes(',') || /\s/.test(body.trim()) ? body.split(/[\s,]+/) : [...body];
  const pcs: number[] = [];
  for (const token of tokens.filter(Boolean)) {
    const value =
      token === 't' || token === 'T' || token === 'A'
        ? 10
        : token === 'e' || token === 'E' || token === 'B'
          ? 11
          : Number(token);
    if (!Number.isInteger(value) || value < 0 || value > 11) return null;
    pcs.push(value);
  }
  return pcs;
}

// Twelve-tone rows

export type RowForm = 'P' | 'I' | 'R' | 'RI';

/**
 * `fixed`: P0 starts on C (pc 0), the book's most common convention. `first-pc`: P0 is the row
 * as given (moveable zero). In both, I0 starts on P0's first pc, R and RI are retrogrades of
 * P and I with the same index.
 */
export type RowLabeling = 'fixed' | 'first-pc';

export function isRow(row: readonly number[]): boolean {
  return row.length === 12 && pcSet(row).length === 12;
}

export function rowForm(
  row: readonly number[],
  form: RowForm,
  n: number,
  labeling: RowLabeling = 'fixed',
): number[] {
  const p0 = labeling === 'fixed' ? transposePcs(row, -row[0]) : [...row];
  const base = form === 'P' || form === 'R' ? p0 : invertPcs(p0, 2 * p0[0]);
  const transposed = transposePcs(base, n);
  return form === 'R' || form === 'RI' ? transposed.reverse() : transposed;
}

/** All 48 forms that produce `ordered`, as labels like `RI5`. */
export function rowLabels(
  row: readonly number[],
  ordered: readonly number[],
  labeling: RowLabeling = 'fixed',
): string[] {
  const labels: string[] = [];
  for (const form of ['P', 'I', 'R', 'RI'] as const)
    for (let n = 0; n < 12; n += 1)
      if (rowForm(row, form, n, labeling).join() === ordered.join()) labels.push(`${form}${n}`);
  return labels;
}

/** The 12×12 matrix: row i is P with the index of I0's i-th pc. */
export function rowMatrix(row: readonly number[], labeling: RowLabeling = 'fixed'): number[][] {
  const p0 = rowForm(row, 'P', 0, labeling);
  const i0 = rowForm(row, 'I', 0, labeling);
  return i0.map((pc) => transposePcs(p0, pc - p0[0]));
}
