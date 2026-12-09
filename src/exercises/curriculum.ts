import type { Blueprint, EngineName, ResponseKind, Stimulus, Task } from './types.ts';

export interface KnowledgePoint {
  id: string;
  title: string;
  titleZh: string;
  type: 'concept' | 'rule' | 'procedure' | 'pattern' | 'term';
  statementZh: string;
  terms?: string[];
  requires?: string[];
  data?: Record<string, unknown>;
}

export interface Chapter {
  id: string;
  title: string;
  titleZh: string;
  url: string;
  summaryZh: string;
  keyboardRelevance: 'core' | 'partial' | 'none';
  knowledge: KnowledgePoint[];
  exercises: Blueprint[];
}

export interface Part {
  id: string;
  title: string;
  titleZh: string;
  url: string;
  chapters: Chapter[];
}

const tasks: Task[] = ['play', 'identify', 'dictate', 'complete', 'analyze', 'tap', 'write'];
const stimuli: Stimulus[] = ['text', 'notation', 'audio', 'keyboard'];
const responses: ResponseKind[] = [
  'keyboard-note',
  'keyboard-sequence',
  'keyboard-chord',
  'keyboard-progression',
  'keyboard-rhythm',
  'choice',
  'label',
  'notation',
];
const engines: EngineName[] = [
  'note',
  'interval',
  'scale',
  'key',
  'chord',
  'roman',
  'progression',
  'degrees',
  'melody',
  'rhythm',
  'pc-set',
  'twelve-tone',
  'counterpoint',
];
const knowledgeTypes = ['concept', 'rule', 'procedure', 'pattern', 'term'] as const;
const relevance = ['core', 'partial', 'none'] as const;

type Fields = Record<string, unknown>;

function fields(value: unknown, at: string): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error(`${at}: expected an object`);
  const result: Fields = {};
  for (const [key, item] of Object.entries(value)) result[key] = item;
  return result;
}

function text(value: unknown, at: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${at}: expected text`);
  return value;
}

function texts(value: unknown, at: string): string[] {
  if (!Array.isArray(value)) throw new Error(`${at}: expected a list of text`);
  return value.map((item, i) => text(item, `${at}[${i}]`));
}

function oneOf<T extends string>(value: unknown, options: readonly T[], at: string): T {
  const found = options.find((option) => option === value);
  if (found === undefined) throw new Error(`${at}: expected one of ${options.join(', ')}`);
  return found;
}

function list(value: unknown, at: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${at}: expected a list`);
  return value;
}

function only(object: Fields, allowed: readonly string[], at: string) {
  const unknown = Object.keys(object).filter((key) => !allowed.includes(key));
  if (unknown.length) throw new Error(`${at}: unknown fields ${unknown.join(', ')}`);
}

function readKnowledge(value: unknown, at: string): KnowledgePoint {
  const k = fields(value, at);
  only(k, ['id', 'title', 'titleZh', 'type', 'statementZh', 'terms', 'requires', 'data'], at);
  return {
    id: text(k.id, `${at}.id`),
    title: text(k.title, `${at}.title`),
    titleZh: text(k.titleZh, `${at}.titleZh`),
    type: oneOf(k.type, knowledgeTypes, `${at}.type`),
    statementZh: text(k.statementZh, `${at}.statementZh`),
    ...(k.terms === undefined ? {} : { terms: texts(k.terms, `${at}.terms`) }),
    ...(k.requires === undefined ? {} : { requires: texts(k.requires, `${at}.requires`) }),
    ...(k.data === undefined ? {} : { data: fields(k.data, `${at}.data`) }),
  };
}

function readBlueprint(value: unknown, at: string): Blueprint {
  const e = fields(value, at);
  only(
    e,
    [
      'id',
      'titleZh',
      'knowledge',
      'task',
      'stimulus',
      'response',
      'engine',
      'params',
      'promptZh',
      'checksZh',
      'commonErrorsZh',
      'difficulty',
      'level',
    ],
    at,
  );
  const level = e.level;
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > 5)
    throw new Error(`${at}.level: expected 1–5`);
  return {
    id: text(e.id, `${at}.id`),
    titleZh: text(e.titleZh, `${at}.titleZh`),
    knowledge: texts(e.knowledge, `${at}.knowledge`),
    task: oneOf(e.task, tasks, `${at}.task`),
    stimulus: list(e.stimulus, `${at}.stimulus`).map((item, i) =>
      oneOf(item, stimuli, `${at}.stimulus[${i}]`),
    ),
    response: oneOf(e.response, responses, `${at}.response`),
    engine: e.engine === null ? null : oneOf(e.engine, engines, `${at}.engine`),
    ...(e.params === undefined ? {} : { params: fields(e.params, `${at}.params`) }),
    promptZh: text(e.promptZh, `${at}.promptZh`),
    checksZh: texts(e.checksZh, `${at}.checksZh`),
    ...(e.commonErrorsZh === undefined
      ? {}
      : { commonErrorsZh: texts(e.commonErrorsZh, `${at}.commonErrorsZh`) }),
    difficulty: texts(e.difficulty, `${at}.difficulty`),
    level,
  };
}

/** Validates one `curriculum/omt/<part>.json` file. */
export function readPart(value: unknown): Part {
  const part = fields(value, 'part');
  only(part, ['id', 'title', 'titleZh', 'url', 'chapters'], 'part');
  const id = text(part.id, 'part.id');
  return {
    id,
    title: text(part.title, `${id}.title`),
    titleZh: text(part.titleZh, `${id}.titleZh`),
    url: text(part.url, `${id}.url`),
    chapters: list(part.chapters, `${id}.chapters`).map((raw, i) => {
      const at = `${id}.chapters[${i}]`;
      const c = fields(raw, at);
      only(
        c,
        [
          'id',
          'title',
          'titleZh',
          'url',
          'summaryZh',
          'keyboardRelevance',
          'knowledge',
          'exercises',
        ],
        at,
      );
      return {
        id: text(c.id, `${at}.id`),
        title: text(c.title, `${at}.title`),
        titleZh: text(c.titleZh, `${at}.titleZh`),
        url: text(c.url, `${at}.url`),
        summaryZh: text(c.summaryZh, `${at}.summaryZh`),
        keyboardRelevance: oneOf(c.keyboardRelevance, relevance, `${at}.keyboardRelevance`),
        knowledge: list(c.knowledge, `${at}.knowledge`).map((k, j) =>
          readKnowledge(k, `${at}.knowledge[${j}]`),
        ),
        exercises: list(c.exercises, `${at}.exercises`).map((e, j) =>
          readBlueprint(e, `${at}.exercises[${j}]`),
        ),
      };
    }),
  };
}
