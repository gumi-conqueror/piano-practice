import {
  defaultSettings,
  isRecord,
  parseSettings,
  type PracticeMode,
  type Settings,
} from './music.ts';
import type { Attempt } from './attempt.ts';

const settingsKey = 'piano-practice.settings.v1';
const historyKey = 'piano-practice.history.v1';
const lastSessionKey = 'piano-practice.session.v1';

export const sessionHistoryLimit = 20;
export const recentAttemptLimit = 100;

export interface SessionSummary {
  id: string;
  date: string;
  mode: PracticeMode;
  completed: number;
  firstTry: number;
  skipped: number;
  wrong: number;
  seconds: number;
}

export interface SessionRecord {
  version: 1;
  summary: SessionSummary;
  settings: Settings;
  attempts: Attempt[];
}

export function parseHistory(value: unknown): SessionSummary[] {
  if (!Array.isArray(value)) return [];
  const history: SessionSummary[] = [];
  for (const entry of value.slice(0, sessionHistoryLimit)) {
    if (!isRecord(entry)) continue;
    const { id, date, mode, completed, firstTry, skipped, wrong, seconds } = entry;
    if (
      typeof id !== 'string' ||
      typeof date !== 'string' ||
      !Number.isFinite(Date.parse(date)) ||
      (mode !== 'read' && mode !== 'listen') ||
      typeof completed !== 'number' ||
      typeof firstTry !== 'number' ||
      typeof skipped !== 'number' ||
      typeof wrong !== 'number' ||
      typeof seconds !== 'number' ||
      ![completed, firstTry, skipped, wrong, seconds].every(
        (number) => Number.isInteger(number) && number >= 0,
      ) ||
      firstTry > completed
    )
      continue;
    history.push({ id, date, mode, completed, firstTry, skipped, wrong, seconds });
  }
  return history;
}

export function loadLocal(storage: Storage): { settings: Settings; history: SessionSummary[] } {
  const rawSettings = storage.getItem(settingsKey);
  const rawHistory = storage.getItem(historyKey);
  return {
    settings: rawSettings
      ? (parseSettings(JSON.parse(rawSettings)) ?? { ...defaultSettings })
      : { ...defaultSettings },
    history: rawHistory ? parseHistory(JSON.parse(rawHistory)) : [],
  };
}

export function saveSettings(storage: Storage, settings: Settings) {
  storage.setItem(settingsKey, JSON.stringify(settings));
}

export function saveSession(
  storage: Storage,
  record: SessionRecord,
  history: SessionSummary[],
): SessionSummary[] {
  const next = [record.summary, ...history.filter((item) => item.id !== record.summary.id)].slice(
    0,
    sessionHistoryLimit,
  );
  // Write the event snapshot first; never report a saved summary for a failed snapshot.
  storage.setItem(lastSessionKey, JSON.stringify(record));
  storage.setItem(historyKey, JSON.stringify(next));
  return next;
}
