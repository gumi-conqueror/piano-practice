import { parsePitch, type Pitch } from '../theory/pitch.ts';

/**
 * Reads a blueprint's `params` once, applying defaults. Invalid values and unknown names throw,
 * so the curriculum test catches data errors before an exercise is generated.
 */
export function readParams(raw: Record<string, unknown> | undefined, engine: string) {
  const params = raw ?? {};
  const used = new Set<string>();
  const fail = (name: string, expected: string): never => {
    throw new Error(
      `${engine} param "${name}" must be ${expected}: ${JSON.stringify(params[name])}`,
    );
  };
  const get = (name: string) => {
    used.add(name);
    return params[name];
  };
  return {
    list<T extends string>(name: string, allowed: readonly T[], fallback: NoInfer<T>[]): T[] {
      const value = get(name);
      if (value === undefined) return fallback;
      if (!Array.isArray(value) || value.length === 0)
        return fail(name, `a list of ${allowed.join('/')}`);
      return value.map(
        (item) => allowed.find((option) => option === item) ?? fail(name, allowed.join('/')),
      );
    },
    one<T extends string>(name: string, allowed: readonly T[], fallback: NoInfer<T>): T {
      const value = get(name);
      if (value === undefined) return fallback;
      return allowed.find((option) => option === value) ?? fail(name, allowed.join('/'));
    },
    ints(name: string, low: number, high: number, fallback: number[]): number[] {
      const value = get(name);
      if (value === undefined) return fallback;
      if (
        !Array.isArray(value) ||
        value.length === 0 ||
        !value.every((item) => Number.isInteger(item) && item >= low && item <= high)
      )
        return fail(name, `integers ${low}–${high}`);
      return value.map(Number);
    },
    int(name: string, low: number, high: number, fallback: number): number {
      const value = get(name);
      if (value === undefined) return fallback;
      if (typeof value !== 'number' || !Number.isInteger(value) || value < low || value > high)
        return fail(name, `an integer ${low}–${high}`);
      return value;
    },
    bool(name: string, fallback: boolean): boolean {
      const value = get(name);
      if (value === undefined) return fallback;
      return typeof value === 'boolean' ? value : fail(name, 'true or false');
    },
    range(name: string, fallback: [string, string]): [Pitch, Pitch] {
      const value = get(name) ?? fallback;
      if (!Array.isArray(value) || value.length !== 2 || !value.every((v) => typeof v === 'string'))
        return fail(name, 'a [low, high] pair of pitches');
      try {
        return [parsePitch(String(value[0])), parsePitch(String(value[1]))];
      } catch {
        return fail(name, 'a [low, high] pair of pitches');
      }
    },
    strings(name: string, fallback: string[], valid: (item: string) => boolean): string[] {
      const value = get(name);
      if (value === undefined) return fallback;
      if (
        !Array.isArray(value) ||
        value.length === 0 ||
        !value.every((v) => typeof v === 'string' && valid(v))
      )
        return fail(name, 'a list of valid strings');
      return value.map(String);
    },
    stringLists(name: string, fallback: string[][], valid: (item: string) => boolean): string[][] {
      const value = get(name);
      if (value === undefined) return fallback;
      if (
        !Array.isArray(value) ||
        value.length === 0 ||
        !value.every(
          (list) =>
            Array.isArray(list) &&
            list.length > 0 &&
            list.every((item) => typeof item === 'string' && valid(item)),
        )
      )
        return fail(name, 'a list of non-empty string lists');
      return value.map((list: unknown[]) => list.map(String));
    },
    raw(name: string): unknown {
      return get(name);
    },
    /** Throws if the blueprint used a parameter the engine does not read. */
    finish() {
      const unknown = Object.keys(params).filter((name) => !used.has(name));
      if (unknown.length) throw new Error(`Unknown ${engine} params: ${unknown.join(', ')}`);
    },
  };
}

export type Params = ReturnType<typeof readParams>;
