import {
  BookOpen,
  Download,
  Flame,
  Layers,
  MessageSquareQuote,
  Play,
  Shuffle,
  Sparkles,
  SpellCheck,
} from 'lucide-react';
import type {
  DailyLog,
  DifficultyLevel,
  TestMode,
  TierFilter,
  UserMeta,
  WordProgress,
} from '../types';
import { computeRank, TIER_INFO } from '../lib/levels';

interface HomeTabProps {
  meta: UserMeta;
  todayLog: DailyLog;
  progressMap: Map<number, WordProgress>;
  dueCount: number;
  showInstallBanner: boolean;
  isIosHint: boolean;
  onInstall: () => void;
  onDismissInstall: () => void;
  onUpdateMeta: (patch: Partial<UserMeta>) => void;
  onStartQuiz: (mode: TestMode, difficulty: DifficultyLevel, tier: TierFilter) => void;
}

const MODES: Array<{
  id: TestMode;
  title: string;
  desc: string;
  icon: typeof Shuffle;
}> = [
  { id: 'mixed', title: 'Mixed', desc: 'All 3 skills', icon: Shuffle },
  { id: 'meaning', title: 'Meaning', desc: 'Definitions', icon: BookOpen },
  { id: 'spelling', title: 'Spelling', desc: 'Diacritics', icon: SpellCheck },
  { id: 'sentence', title: 'Sentences', desc: 'In context', icon: MessageSquareQuote },
];

const DIFFS: Array<{
  id: DifficultyLevel;
  title: string;
  subtitle: string;
}> = [
  { id: 1, title: 'Level 1', subtitle: 'Pick' },
  { id: 2, title: 'Level 2', subtitle: 'Build' },
  { id: 3, title: 'Level 3', subtitle: 'Write' },
];

export function HomeTab({
  meta,
  todayLog,
  progressMap,
  dueCount,
  showInstallBanner,
  isIosHint,
  onInstall,
  onDismissInstall,
  onUpdateMeta,
  onStartQuiz,
}: HomeTabProps) {
  const rank = computeRank(meta.xp);
  const dailyPct = Math.min(100, Math.round((todayLog.reviewed / Math.max(1, meta.dailyGoal)) * 100));
  const dailyDone = todayLog.reviewed >= meta.dailyGoal;

  let masteredCount = 0;
  progressMap.forEach((wp) => {
    if (wp.level >= 5) masteredCount++;
  });

  return (
    <div className="space-y-4 pb-nav">
      {/* Top Header: Brand + Level + Streak */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink dark:text-white">
            vn<span className="text-lacquer-600 dark:text-lacquer-500">-core</span>
          </h1>
          <p className="text-xs font-medium text-muted dark:text-zinc-400">
            Vietnamese 5,000 · Offline Ready
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1.5 text-sm font-extrabold text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-900/30 dark:text-amber-300 dark:ring-amber-700/40">
            <Flame className="h-4 w-4 fill-amber-500 text-amber-500" />
            <span>{meta.streakDays}</span>
          </div>
          <div className="flex items-center gap-1 rounded-full bg-lacquer-50 px-3 py-1.5 text-sm font-extrabold text-lacquer-700 ring-1 ring-lacquer-200/80 dark:bg-lacquer-700/30 dark:text-lacquer-200 dark:ring-lacquer-700/40">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Lv.{rank.level}</span>
          </div>
        </div>
      </div>

      {/* Install PWA Banner */}
      {showInstallBanner && (
        <div className="animate-pop-in flex items-center justify-between gap-3 rounded-2xl border border-lacquer-200 bg-lacquer-50 p-3.5 dark:border-lacquer-700/40 dark:bg-lacquer-700/20">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lacquer-600 text-white">
              <Download className="h-5 w-5" />
            </div>
            <div className="text-xs leading-snug">
              <div className="font-bold text-ink dark:text-white">Install for offline use</div>
              <div className="text-muted dark:text-zinc-300">
                {isIosHint
                  ? 'Tap Share → Add to Home Screen'
                  : 'Keep all 5,000 words & progress on your phone'}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {!isIosHint && (
              <button
                type="button"
                onClick={onInstall}
                className="rounded-xl bg-lacquer-600 px-3 py-1.5 text-xs font-bold text-white active:scale-95"
              >
                Install
              </button>
            )}
            <button
              type="button"
              onClick={onDismissInstall}
              className="rounded-xl px-2 py-1.5 text-xs font-semibold text-muted active:opacity-70 dark:text-zinc-400"
            >
              Hide
            </button>
          </div>
        </div>
      )}

      {/* Daily Progress & Rank Hero Card */}
      <div className="rounded-3xl bg-gradient-to-br from-lacquer-600 to-[#9B2318] p-5 text-white shadow-lg shadow-lacquer-600/20">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-lacquer-100">
              {rank.title} · {rank.titleVi}
            </div>
            <div className="mt-1 text-3xl font-extrabold tabular-nums">
              {todayLog.reviewed}
              <span className="text-base font-semibold text-lacquer-100/90">
                {' '}
                / {meta.dailyGoal} today
              </span>
            </div>
          </div>
          <div className="rounded-2xl bg-white/15 px-3 py-2 text-right backdrop-blur-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-lacquer-100">
              Due
            </div>
            <div className="text-xl font-extrabold tabular-nums leading-none">{dueCount}</div>
          </div>
        </div>

        {/* Daily goal progress bar */}
        <div className="mt-4">
          <div className="h-2.5 overflow-hidden rounded-full bg-black/20">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 to-yellow-200 transition-all duration-500"
              style={{ width: `${Math.max(dailyDone ? 100 : 4, dailyPct)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs font-medium text-lacquer-100">
            <span>
              {dailyDone ? 'Daily goal hit! Streak protected' : `${Math.max(0, meta.dailyGoal - todayLog.reviewed)} more to hit daily goal`}
            </span>
            <span className="tabular-nums">{masteredCount}/5,000 mastered</span>
          </div>
        </div>

        {/* Compact XP to next level */}
        <div className="mt-3 flex items-center gap-2 border-t border-white/15 pt-3 text-[11px] text-lacquer-100">
          <span className="font-bold text-white">Lv.{rank.level}</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/20">
            <div
              className="h-full rounded-full bg-white/90 transition-all duration-500"
              style={{ width: `${Math.max(3, Math.round(rank.progress * 100))}%` }}
            />
          </div>
          <span className="tabular-nums">
            {rank.currentXp}/{rank.nextLevelXp} XP
          </span>
        </div>
      </div>

      {/* Frequency Tier Selector */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
          <Layers className="h-3.5 w-3.5" />
          <span>Vocabulary Band</span>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
          {([1, 2, 3, 4, 0] as TierFilter[]).map((t) => {
            const info = TIER_INFO[t];
            const active = meta.selectedTier === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => onUpdateMeta({ selectedTier: t })}
                className={`shrink-0 rounded-2xl border px-3.5 py-2 text-left transition active:scale-95 ${
                  active
                    ? 'border-lacquer-600 bg-lacquer-600 text-white shadow-sm'
                    : 'border-zinc-200/90 bg-white text-ink dark:border-zinc-800 dark:bg-obsidian-card dark:text-zinc-200'
                }`}
              >
                <div className="text-xs font-extrabold">{info.short}</div>
                <div
                  className={`text-[10px] font-medium ${
                    active ? 'text-lacquer-100' : 'text-muted dark:text-zinc-400'
                  }`}
                >
                  {info.range}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Test Mode Selector */}
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
          Training Mode
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = meta.defaultMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdateMeta({ defaultMode: m.id })}
                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                  active
                    ? 'border-lacquer-500 bg-lacquer-50 ring-1 ring-lacquer-500 dark:border-lacquer-500 dark:bg-lacquer-700/20'
                    : 'border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-obsidian-card'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    active
                      ? 'bg-lacquer-600 text-white'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-ink dark:text-white">{m.title}</div>
                  <div className="truncate text-[11px] font-medium text-muted dark:text-zinc-400">
                    {m.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Difficulty Selector (3 Levels) */}
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
          Difficulty Level
        </div>
        <div className="grid grid-cols-3 gap-2">
          {DIFFS.map((d) => {
            const active = meta.defaultDifficulty === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onUpdateMeta({ defaultDifficulty: d.id })}
                className={`rounded-2xl border px-2 py-2.5 text-center transition active:scale-95 ${
                  active
                    ? 'border-ink bg-ink text-white shadow-sm dark:border-white dark:bg-white dark:text-obsidian'
                    : 'border-zinc-200/90 bg-white text-ink dark:border-zinc-800 dark:bg-obsidian-card dark:text-zinc-200'
                }`}
              >
                <div className="text-xs font-extrabold">{d.title}</div>
                <div
                  className={`text-[11px] font-medium ${
                    active
                      ? 'text-zinc-300 dark:text-zinc-600'
                      : 'text-muted dark:text-zinc-400'
                  }`}
                >
                  {d.subtitle}
                </div>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] leading-snug text-muted dark:text-zinc-400">
          {meta.defaultDifficulty === 1 && 'Multiple choice & picking — ideal for fast recognition.'}
          {meta.defaultDifficulty === 2 && 'Reverse prompts, diacritic syllable builder & tone minimal pairs.'}
          {meta.defaultDifficulty === 3 && 'Type the exact Vietnamese word with diacritics (quick bar included).'}
        </p>
      </div>

      {/* Primary CTA */}
      <button
        type="button"
        onClick={() => onStartQuiz(meta.defaultMode, meta.defaultDifficulty, meta.selectedTier)}
        className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-lacquer-600 text-base font-extrabold text-white shadow-lg shadow-lacquer-600/25 transition active:scale-[0.99]"
      >
        <Play className="h-5 w-5 fill-white" />
        Start Training ({meta.sessionLength} words)
      </button>
    </div>
  );
}
