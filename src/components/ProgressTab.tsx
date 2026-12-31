import { Award, Flame, Sparkles, Target } from 'lucide-react';
import type { DailyLog, UserMeta, WordEntry, WordProgress } from '../types';
import { computeRank, getLastNDays, shortDayLabel, TIER_INFO } from '../lib/levels';

interface ProgressTabProps {
  words: WordEntry[];
  meta: UserMeta;
  progressMap: Map<number, WordProgress>;
  dailyMap: Map<string, DailyLog>;
}

export function ProgressTab({ words, meta, progressMap, dailyMap }: ProgressTabProps) {
  const rank = computeRank(meta.xp);
  const last7 = getLastNDays(7);
  const maxDayReviewed = Math.max(
    meta.dailyGoal,
    ...last7.map((d) => dailyMap.get(d)?.reviewed ?? 0),
  );

  let mastered = 0;
  let familiar = 0;
  let learning = 0;
  progressMap.forEach((wp) => {
    if (wp.level >= 5) mastered++;
    else if (wp.level >= 3) familiar++;
    else learning++;
  });
  const unseen = Math.max(0, words.length - progressMap.size);

  const accuracy =
    meta.totalAnswered > 0
      ? Math.round((meta.totalCorrect / meta.totalAnswered) * 100)
      : 0;

  const tierStats = ([1, 2, 3, 4] as const).map((tier) => {
    const total = TIER_INFO[tier].total;
    let seen = 0;
    let mast = 0;
    for (const w of words) {
      if (w.t !== tier) continue;
      const p = progressMap.get(w.i);
      if (p) {
        seen++;
        if (p.level >= 5) mast++;
      }
    }
    return { tier, total, seen, mast };
  });

  return (
    <div className="space-y-2.5 pb-nav">
      <div>
        <h1 className="text-xl font-extrabold leading-tight tracking-tight text-ink dark:text-white">
          Progress
        </h1>
        <p className="text-[11px] font-medium text-muted dark:text-zinc-400">
          Stored offline on this device via IndexedDB
        </p>
      </div>

      {/* Rank Card */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-lacquer-500 to-amber-500 text-lg font-extrabold text-white shadow-sm">
              {rank.level}
            </div>
            <div>
              <div className="text-base font-extrabold leading-tight text-ink dark:text-white">
                {rank.title}
              </div>
              <div className="text-[11px] font-semibold text-lacquer-600 dark:text-lacquer-200">
                {rank.titleVi} · {meta.xp.toLocaleString()} XP total
              </div>
            </div>
          </div>
          <Sparkles className="h-4.5 w-4.5 text-amber-500" />
        </div>
        <div className="mt-2.5">
          <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-lacquer-500 to-amber-500 transition-all duration-500"
              style={{ width: `${Math.max(3, Math.round(rank.progress * 100))}%` }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[10px] font-medium text-muted dark:text-zinc-400">
            <span>Level {rank.level}</span>
            <span className="tabular-nums">
              {rank.currentXp} / {rank.nextLevelXp} XP to Lv.{rank.level + 1}
            </span>
          </div>
        </div>
      </div>

      {/* Stat Grid */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-2.5 text-center shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
          <Flame className="mx-auto mb-0.5 h-4 w-4 text-amber-500" />
          <div className="text-lg font-extrabold leading-tight tabular-nums text-ink dark:text-white">
            {meta.streakDays}
          </div>
          <div className="text-[10px] font-medium text-muted dark:text-zinc-400">Day Streak</div>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-2.5 text-center shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
          <Award className="mx-auto mb-0.5 h-4 w-4 text-lacquer-500" />
          <div className="text-lg font-extrabold leading-tight tabular-nums text-ink dark:text-white">
            {meta.longestStreak}
          </div>
          <div className="text-[10px] font-medium text-muted dark:text-zinc-400">Best Streak</div>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-2.5 text-center shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
          <Target className="mx-auto mb-0.5 h-4 w-4 text-jade-600 dark:text-jade-500" />
          <div className="text-lg font-extrabold leading-tight tabular-nums text-ink dark:text-white">
            {accuracy}%
          </div>
          <div className="text-[10px] font-medium text-muted dark:text-zinc-400">Accuracy</div>
        </div>
      </div>

      {/* 7-Day Activity */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
            Last 7 Days
          </h2>
          <span className="text-[10px] font-semibold text-muted dark:text-zinc-400">
            Goal: {meta.dailyGoal}/day
          </span>
        </div>
        <div className="flex h-22 items-end justify-between gap-2">
          {last7.map((dateKey) => {
            const count = dailyMap.get(dateKey)?.reviewed ?? 0;
            const pct = Math.min(100, Math.round((count / Math.max(1, maxDayReviewed)) * 100));
            const hit = count >= meta.dailyGoal;
            return (
              <div key={dateKey} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] font-bold leading-none tabular-nums text-muted dark:text-zinc-400">
                  {count || ''}
                </span>
                <div className="flex h-15 w-full items-end overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className={`w-full rounded-lg transition-all duration-500 ${
                      hit
                        ? 'bg-gradient-to-t from-jade-600 to-jade-500'
                        : count > 0
                          ? 'bg-gradient-to-t from-lacquer-600 to-amber-500'
                          : 'bg-transparent'
                    }`}
                    style={{ height: `${count > 0 ? Math.max(12, pct) : 0}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold leading-none text-muted dark:text-zinc-400">
                  {shortDayLabel(dateKey)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mastery Breakdown */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
        <h2 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
          5,000 Words Breakdown
        </h2>
        <div className="mb-2.5 flex h-2.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div
            className="bg-jade-500 transition-all"
            style={{ width: `${(mastered / words.length) * 100}%` }}
          />
          <div
            className="bg-sky-500 transition-all"
            style={{ width: `${(familiar / words.length) * 100}%` }}
          />
          <div
            className="bg-amber-400 transition-all"
            style={{ width: `${(learning / words.length) * 100}%` }}
          />
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[11px] font-semibold">
          <div className="flex items-center justify-between rounded-lg bg-jade-50 px-2.5 py-1.5 dark:bg-jade-900/25">
            <span className="text-jade-800 dark:text-jade-200">Mastered</span>
            <span className="tabular-nums text-jade-700 dark:text-jade-300">{mastered}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-sky-50 px-2.5 py-1.5 dark:bg-sky-900/25">
            <span className="text-sky-800 dark:text-sky-200">Familiar</span>
            <span className="tabular-nums text-sky-700 dark:text-sky-300">{familiar}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-amber-50 px-2.5 py-1.5 dark:bg-amber-900/25">
            <span className="text-amber-800 dark:text-amber-200">Learning</span>
            <span className="tabular-nums text-amber-700 dark:text-amber-300">{learning}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-zinc-100 px-2.5 py-1.5 dark:bg-zinc-800">
            <span className="text-zinc-600 dark:text-zinc-300">Unseen</span>
            <span className="tabular-nums text-zinc-700 dark:text-zinc-200">{unseen}</span>
          </div>
        </div>
      </div>

      {/* Tier Mastery */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
        <h2 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
          By Frequency Band
        </h2>
        <div className="space-y-2">
          {tierStats.map(({ tier, total, seen, mast }) => {
            const info = TIER_INFO[tier];
            const mastPct = Math.round((mast / total) * 100);
            const seenPct = Math.round((seen / total) * 100);
            return (
              <div key={tier}>
                <div className="mb-0.5 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-ink dark:text-white">
                    {info.label}{' '}
                    <span className="font-medium text-muted dark:text-zinc-400">
                      ({info.range})
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums text-muted dark:text-zinc-400">
                    {seen}/{total} · {mastPct}%
                  </span>
                </div>
                <div className="relative h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-amber-300/80 dark:bg-amber-500/45"
                    style={{ width: `${seenPct}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-jade-500"
                    style={{ width: `${mastPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
