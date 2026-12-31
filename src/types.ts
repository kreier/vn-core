export type PosCode =
  | 'n'
  | 'v'
  | 'adj'
  | 'adv'
  | 'pron'
  | 'prep'
  | 'conj'
  | 'det'
  | 'part'
  | 'num'
  | 'intj'
  | 'clf'
  | 'prov'
  | 'phr'
  | string;

export interface WordEntry {
  /** Frequency rank ID (1..5000) */
  i: number;
  /** Vietnamese word or compound phrase (NFC normalized) */
  w: string;
  /** Short part-of-speech tag */
  p: PosCode;
  /** Concise English meaning */
  m: string;
  /** Frequency tier: 1 (1-500), 2 (501-1500), 3 (1501-3000), 4 (3001-5000) */
  t: 1 | 2 | 3 | 4;
  /** Fuller English definition / usage note */
  d?: string;
  /** IPA pronunciation (Hà Nội preferred) */
  a?: string;
  /** Vietnamese example sentence */
  e?: string;
  /** English translation of the example sentence */
  ee?: string;
  /** Up to 3 minimal-pair diacritic distractors for spelling tests */
  s?: string[];
}

export type TestMode = 'mixed' | 'meaning' | 'spelling' | 'sentence';
export type QuestionKind = 'meaning' | 'spelling' | 'sentence';
export type DifficultyLevel = 1 | 2 | 3;

export type TierFilter = 0 | 1 | 2 | 3 | 4; // 0 = all 5000

export interface WordProgress {
  id: number;
  /** Mastery level 0 (new) .. 5 (mastered) */
  level: number;
  correct: number;
  wrong: number;
  streak: number;
  lastSeen: number;
  nextReview: number;
  meaningOk: number;
  spellingOk: number;
  sentenceOk: number;
  bestDifficulty: number;
}

export interface DailyLog {
  /** Local date key YYYY-MM-DD */
  date: string;
  xp: number;
  reviewed: number;
  correct: number;
  sessions: number;
}

export interface UserMeta {
  key: 'profile';
  xp: number;
  streakDays: number;
  longestStreak: number;
  lastActiveDate: string | null;
  dailyGoal: number;
  selectedTier: TierFilter;
  defaultDifficulty: DifficultyLevel;
  defaultMode: TestMode;
  sessionLength: number;
  soundEnabled: boolean;
  telexAssist: boolean;
  hapticsEnabled: boolean;
  theme: 'system' | 'light' | 'dark';
  totalAnswered: number;
  totalCorrect: number;
  bestQuizStreak: number;
  updatedAt: number;
}

export interface QuizQuestion {
  word: WordEntry;
  kind: QuestionKind;
  difficulty: DifficultyLevel;
  /** Prompt shown to the learner */
  promptLabel: string;
  /** Multiple choice options (for L1/L2) */
  options?: string[];
  /** Index of correct option in options */
  correctOptionIndex?: number;
  /** Exact expected answer string */
  correctAnswer: string;
  /** Optional sentence template split around the blank */
  sentenceParts?: { before: string; after: string; match: string };
  /** Extra clue shown optionally or always */
  clue?: string;
  /** For L2 spelling tile builder: syllables stripped of diacritics or choice tiles */
  hintStripped?: string;
  /** Optional L2 spelling selectable variants per syllable */
  syllableChoices?: string[][];
}

export interface DiffSegment {
  char: string;
  status: 'correct' | 'accent' | 'wrong' | 'missing' | 'extra';
}

export type AppTab = 'train' | 'words' | 'progress' | 'settings';
