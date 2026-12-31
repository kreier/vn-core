import { useMemo, useState } from 'react';
import { Search, Volume2, X } from 'lucide-react';
import type { TierFilter, WordEntry, WordProgress } from '../types';
import { formatPos, TIER_INFO } from '../lib/levels';
import { speakVietnamese, stripDiacritics } from '../lib/vietnamese';

interface WordsTabProps {
  words: WordEntry[];
  progressMap: Map<number, WordProgress>;
  onSelectWord: (word: WordEntry) => void;
}

type StatusFilter = 'all' | 'due' | 'learning' | 'mastered' | 'new';

const PAGE_SIZE = 60;

export function WordsTab({ words, progressMap, onSelectWord }: WordsTabProps) {
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState<TierFilter>(0);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qStrip = stripDiacritics(q);
    const now = Date.now();

    return words.filter((w) => {
      if (tier !== 0 && w.t !== tier) return false;
      const p = progressMap.get(w.i);
      if (status === 'new' && p) return false;
      if (status === 'mastered' && (!p || p.level < 5)) return false;
      if (status === 'learning' && (!p || p.level >= 5)) return false;
      if (status === 'due' && (!p || p.nextReview > now || p.level >= 5)) return false;

      if (q) {
        if (
          w.w.toLowerCase().includes(q) ||
          stripDiacritics(w.w).includes(qStrip) ||
          w.m.toLowerCase().includes(q) ||
          (w.d && w.d.toLowerCase().includes(q))
        ) {
          return true;
        }
        return false;
      }
      return true;
    });
  }, [words, progressMap, query, tier, status]);

  const visible = filtered.slice(0, limit);

  return (
    <div className="space-y-2.5 pb-nav">
      <div>
        <h1 className="text-xl font-extrabold leading-tight tracking-tight text-ink dark:text-white">
          Word Bank
        </h1>
        <p className="text-[11px] font-medium text-muted dark:text-zinc-400">
          {filtered.length.toLocaleString()} of 5,000 words · search with or without diacritics
        </p>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted dark:text-zinc-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE_SIZE);
          }}
          placeholder="Search Vietnamese or English…"
          className="h-10 w-full rounded-xl border border-zinc-200/90 bg-white pl-9 pr-9 text-sm font-medium text-ink shadow-xs outline-none focus:border-lacquer-500 dark:border-zinc-800 dark:bg-obsidian-card dark:text-white"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Tier pills */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
        {([0, 1, 2, 3, 4] as TierFilter[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTier(t);
              setLimit(PAGE_SIZE);
            }}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
              tier === t
                ? 'bg-lacquer-600 text-white'
                : 'bg-white text-muted ring-1 ring-zinc-200/90 dark:bg-obsidian-card dark:text-zinc-300 dark:ring-zinc-800'
            }`}
          >
            {TIER_INFO[t].short}
          </button>
        ))}
      </div>

      {/* Status filter pills */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
        {(['all', 'due', 'learning', 'mastered', 'new'] as StatusFilter[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setStatus(s);
              setLimit(PAGE_SIZE);
            }}
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
              status === s
                ? 'bg-ink text-white dark:bg-white dark:text-obsidian'
                : 'bg-zinc-200/60 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* List */}
      {visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-300 py-12 text-center text-sm text-muted dark:border-zinc-700 dark:text-zinc-400">
          No matching words found.
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((w) => {
            const p = progressMap.get(w.i);
            const lvl = p?.level ?? 0;
            return (
              <div
                key={w.i}
                onClick={() => onSelectWord(w)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSelectWord(w);
                }}
                className="flex items-center justify-between gap-2.5 rounded-2xl border border-zinc-200/80 bg-white px-3 py-2.5 shadow-xs transition active:scale-[0.99] dark:border-zinc-800 dark:bg-obsidian-card"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-base font-extrabold text-ink dark:text-white">
                      {w.w}
                    </span>
                    <span className="shrink-0 text-[10px] font-bold uppercase text-muted dark:text-zinc-500">
                      {formatPos(w.p)} · #{w.i}
                    </span>
                  </div>
                  <div className="truncate text-xs font-medium text-muted dark:text-zinc-400">
                    {w.m}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  {/* Tiny 5-dot mastery indicator */}
                  <div className="flex gap-0.5" title={`Mastery ${lvl}/5`}>
                    {[1, 2, 3, 4, 5].map((dot) => (
                      <span
                        key={dot}
                        className={`h-2 w-2 rounded-full ${
                          lvl >= dot
                            ? 'bg-jade-500'
                            : 'bg-zinc-200 dark:bg-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label={`Play ${w.w}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      speakVietnamese(w.w);
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-lacquer-50 text-lacquer-700 active:scale-90 dark:bg-lacquer-700/25 dark:text-lacquer-200"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}

          {filtered.length > visible.length && (
            <button
              type="button"
              onClick={() => setLimit((l) => l + PAGE_SIZE)}
              className="mt-2 flex h-12 w-full items-center justify-center rounded-2xl border border-zinc-200 bg-white text-sm font-bold text-ink active:scale-[0.99] dark:border-zinc-800 dark:bg-obsidian-card dark:text-zinc-200"
            >
              Load More ({filtered.length - visible.length} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
