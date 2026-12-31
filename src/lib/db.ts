import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DailyLog, DifficultyLevel, QuestionKind, UserMeta, WordProgress } from '../types';
import { daysBetween, todayKey } from './levels';

const DB_NAME = 'vn-core-db';
const DB_VERSION = 1;

interface VnCoreSchema extends DBSchema {
  words: {
    key: number;
    value: WordProgress;
    indexes: {
      'by-next-review': number;
      'by-level': number;
    };
  };
  daily: {
    key: string;
    value: DailyLog;
  };
  meta: {
    key: 'profile';
    value: UserMeta;
  };
}

export const DEFAULT_META: UserMeta = {
  key: 'profile',
  xp: 0,
  streakDays: 0,
  longestStreak: 0,
  lastActiveDate: null,
  dailyGoal: 20,
  selectedTier: 1,
  defaultDifficulty: 1,
  defaultMode: 'mixed',
  sessionLength: 10,
  soundEnabled: true,
  telexAssist: true,
  hapticsEnabled: true,
  theme: 'system',
  totalAnswered: 0,
  totalCorrect: 0,
  bestQuizStreak: 0,
  updatedAt: Date.now(),
};

let dbPromise: Promise<IDBPDatabase<VnCoreSchema>> | null = null;

export function getDb(): Promise<IDBPDatabase<VnCoreSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<VnCoreSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('words')) {
          const wordStore = db.createObjectStore('words', { keyPath: 'id' });
          wordStore.createIndex('by-next-review', 'nextReview');
          wordStore.createIndex('by-level', 'level');
        }
        if (!db.objectStoreNames.contains('daily')) {
          db.createObjectStore('daily', { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

/** Ask the browser to persist offline IndexedDB storage against eviction on mobile. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      const already = await navigator.storage.persisted();
      if (already) return true;
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export async function loadAllState(): Promise<{
  meta: UserMeta;
  progressMap: Map<number, WordProgress>;
  dailyMap: Map<string, DailyLog>;
}> {
  const db = await getDb();
  const [rawMeta, allWords, allDaily] = await Promise.all([
    db.get('meta', 'profile'),
    db.getAll('words'),
    db.getAll('daily'),
  ]);

  const meta: UserMeta = rawMeta ? { ...DEFAULT_META, ...rawMeta } : { ...DEFAULT_META };
  // Normalize streak if user missed more than 1 day since lastActiveDate
  const today = todayKey();
  if (meta.lastActiveDate && daysBetween(meta.lastActiveDate, today) > 1 && meta.streakDays > 0) {
    meta.streakDays = 0;
    await db.put('meta', { ...meta, updatedAt: Date.now() });
  }

  const progressMap = new Map<number, WordProgress>();
  for (const w of allWords) progressMap.set(w.id, w);

  const dailyMap = new Map<string, DailyLog>();
  for (const d of allDaily) dailyMap.set(d.date, d);

  return { meta, progressMap, dailyMap };
}

export async function saveMeta(patch: Partial<UserMeta>): Promise<UserMeta> {
  const db = await getDb();
  const existing = (await db.get('meta', 'profile')) ?? { ...DEFAULT_META };
  const next: UserMeta = {
    ...DEFAULT_META,
    ...existing,
    ...patch,
    key: 'profile',
    updatedAt: Date.now(),
  };
  await db.put('meta', next);
  return next;
}

// SM-2 inspired intervals in ms for mastery levels 0..5
const INTERVALS_MS = [
  10 * 60 * 1000, // 0 -> 10 min (review again soon)
  4 * 60 * 60 * 1000, // 1 -> 4 hours
  24 * 60 * 60 * 1000, // 2 -> 1 day
  3 * 24 * 60 * 60 * 1000, // 3 -> 3 days
  7 * 24 * 60 * 60 * 1000, // 4 -> 7 days
  21 * 24 * 60 * 60 * 1000, // 5 -> 21 days (mastered)
];

export interface RecordAnswerInput {
  wordId: number;
  kind: QuestionKind;
  difficulty: DifficultyLevel;
  correct: boolean;
  sessionStreak: number;
  xpEarned: number;
}

export async function recordAnswer(input: RecordAnswerInput): Promise<{
  wordProgress: WordProgress;
  meta: UserMeta;
  daily: DailyLog;
}> {
  const db = await getDb();
  const now = Date.now();
  const today = todayKey();

  const tx = db.transaction(['words', 'daily', 'meta'], 'readwrite');

  // 1. Update word SRS record
  const prevWord = await tx.objectStore('words').get(input.wordId);
  const wp: WordProgress = prevWord ?? {
    id: input.wordId,
    level: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    lastSeen: now,
    nextReview: now,
    meaningOk: 0,
    spellingOk: 0,
    sentenceOk: 0,
    bestDifficulty: 0,
  };

  wp.lastSeen = now;
  if (input.correct) {
    wp.correct += 1;
    wp.streak += 1;
    const boost = input.difficulty === 3 && wp.level < 4 ? 1 : 1;
    wp.level = Math.min(5, wp.level + (wp.streak >= 2 || input.difficulty >= 2 ? boost : wp.level === 0 ? 1 : 0));
    wp.nextReview = now + INTERVALS_MS[wp.level];
    wp.bestDifficulty = Math.max(wp.bestDifficulty, input.difficulty);
    if (input.kind === 'meaning') wp.meaningOk += 1;
    else if (input.kind === 'spelling') wp.spellingOk += 1;
    else wp.sentenceOk += 1;
  } else {
    wp.wrong += 1;
    wp.streak = 0;
    wp.level = Math.max(0, wp.level - 1);
    wp.nextReview = now + INTERVALS_MS[0];
  }
  await tx.objectStore('words').put(wp);

  // 2. Update daily log
  const prevDaily = await tx.objectStore('daily').get(today);
  const daily: DailyLog = prevDaily ?? {
    date: today,
    xp: 0,
    reviewed: 0,
    correct: 0,
    sessions: 0,
  };
  daily.reviewed += 1;
  daily.xp += input.xpEarned;
  if (input.correct) daily.correct += 1;
  await tx.objectStore('daily').put(daily);

  // 3. Update user meta (XP + daily streak)
  const rawMeta = await tx.objectStore('meta').get('profile');
  const meta: UserMeta = rawMeta ? { ...DEFAULT_META, ...rawMeta } : { ...DEFAULT_META };
  meta.xp += input.xpEarned;
  meta.totalAnswered += 1;
  if (input.correct) meta.totalCorrect += 1;
  if (input.sessionStreak > meta.bestQuizStreak) meta.bestQuizStreak = input.sessionStreak;

  // Update daily streak as soon as the user practices today (friendly habit reward!)
  if (meta.lastActiveDate !== today) {
    if (meta.lastActiveDate && daysBetween(meta.lastActiveDate, today) === 1) {
      meta.streakDays += 1;
    } else {
      meta.streakDays = 1;
    }
    meta.lastActiveDate = today;
    if (meta.streakDays > meta.longestStreak) {
      meta.longestStreak = meta.streakDays;
    }
  }
  meta.updatedAt = now;
  await tx.objectStore('meta').put(meta);

  await tx.done;
  return { wordProgress: wp, meta, daily };
}

export async function recordSessionComplete(): Promise<DailyLog> {
  const db = await getDb();
  const today = todayKey();
  const prev = (await db.get('daily', today)) ?? {
    date: today,
    xp: 0,
    reviewed: 0,
    correct: 0,
    sessions: 0,
  };
  prev.sessions += 1;
  await db.put('daily', prev);
  return prev;
}

export interface BackupPayload {
  app: 'vn-core';
  version: number;
  exportedAt: string;
  meta: UserMeta;
  words: WordProgress[];
  daily: DailyLog[];
}

export async function exportProgressBackup(): Promise<BackupPayload> {
  const db = await getDb();
  const [meta, words, daily] = await Promise.all([
    db.get('meta', 'profile'),
    db.getAll('words'),
    db.getAll('daily'),
  ]);
  return {
    app: 'vn-core',
    version: 1,
    exportedAt: new Date().toISOString(),
    meta: meta ? { ...DEFAULT_META, ...meta } : { ...DEFAULT_META },
    words,
    daily,
  };
}

export async function importProgressBackup(payload: BackupPayload): Promise<void> {
  if (!payload || payload.app !== 'vn-core' || !Array.isArray(payload.words) || !Array.isArray(payload.daily)) {
    throw new Error('Invalid vn-core backup file.');
  }
  const db = await getDb();
  const tx = db.transaction(['words', 'daily', 'meta'], 'readwrite');
  await tx.objectStore('words').clear();
  await tx.objectStore('daily').clear();
  for (const w of payload.words) {
    if (typeof w.id === 'number') await tx.objectStore('words').put(w);
  }
  for (const d of payload.daily) {
    if (typeof d.date === 'string') await tx.objectStore('daily').put(d);
  }
  if (payload.meta) {
    await tx.objectStore('meta').put({ ...DEFAULT_META, ...payload.meta, key: 'profile', updatedAt: Date.now() });
  }
  await tx.done;
}

export async function resetAllProgress(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['words', 'daily', 'meta'], 'readwrite');
  await tx.objectStore('words').clear();
  await tx.objectStore('daily').clear();
  await tx.objectStore('meta').put({ ...DEFAULT_META, updatedAt: Date.now() });
  await tx.done;
}
