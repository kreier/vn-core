import { Volume2, X } from 'lucide-react';
import type { WordEntry, WordProgress } from '../types';
import { formatPos, TIER_INFO } from '../lib/levels';
import { speakVietnamese } from '../lib/vietnamese';

interface WordDrawerProps {
  word: WordEntry | null;
  progress?: WordProgress;
  onClose: () => void;
}

const MASTERY_LABELS = ['New', 'Seen', 'Learning', 'Familiar', 'Strong', 'Mastered'];

export function WordDrawer({ word, progress, onClose }: WordDrawerProps) {
  if (!word) return null;
  const level = progress?.level ?? 0;
  const tier = TIER_INFO[word.t];
  const accuracy =
    progress && progress.correct + progress.wrong > 0
      ? Math.round((progress.correct / (progress.correct + progress.wrong)) * 100)
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="animate-slide-up w-full max-w-md rounded-t-3xl bg-white p-5 pb-8 shadow-2xl dark:bg-obsidian-card"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.5rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-lacquer-50 px-2 py-0.5 text-[11px] font-bold text-lacquer-700 dark:bg-lacquer-700/30 dark:text-lacquer-200">
                #{word.i}
              </span>
              <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-bold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {formatPos(word.p)}
              </span>
              <span className="text-[11px] font-medium text-muted dark:text-zinc-400">
                {tier.short}
              </span>
            </div>
            <h2 className="mt-2 text-4xl font-extrabold tracking-tight text-ink dark:text-white">
              {word.w}
            </h2>
            {word.a && (
              <div className="mt-1 text-sm font-medium text-muted dark:text-zinc-400">
                {word.a}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => speakVietnamese(word.w)}
              aria-label="Pronounce word"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-lacquer-50 text-lacquer-700 active:scale-95 dark:bg-lacquer-700/30 dark:text-lacquer-200"
            >
              <Volume2 className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 active:scale-95 dark:bg-zinc-800 dark:text-zinc-300"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
              Meaning
            </div>
            <div className="mt-1 text-xl font-bold text-ink dark:text-white">{word.m}</div>
            {word.d && (
              <p className="mt-1 text-sm leading-relaxed text-muted dark:text-zinc-300">
                {word.d}
              </p>
            )}
          </div>

          {word.e && (
            <div className="rounded-2xl bg-paper p-3.5 dark:bg-obsidian-elev">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
                  Example Sentence
                </span>
                <button
                  type="button"
                  onClick={() => speakVietnamese(word.e!)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-lacquer-700 dark:text-lacquer-200"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Play
                </button>
              </div>
              <p className="text-base font-semibold leading-snug text-ink dark:text-white">
                {word.e}
              </p>
              {word.ee && (
                <p className="mt-1 text-sm italic text-muted dark:text-zinc-400">{word.ee}</p>
              )}
            </div>
          )}

          {word.s && word.s.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
                Watch out for similar tones
              </div>
              <div className="flex flex-wrap gap-2">
                {word.s.map((sim) => (
                  <span
                    key={sim}
                    className="rounded-xl border border-zinc-200 px-3 py-1 text-sm font-semibold text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
                  >
                    {sim}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Offline Mastery Progress */}
          <div className="rounded-2xl border border-zinc-200/80 p-3.5 dark:border-zinc-800">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold">
              <span className="text-muted dark:text-zinc-400">
                Mastery:{' '}
                <strong className="text-ink dark:text-white">{MASTERY_LABELS[level]}</strong>
              </span>
              {accuracy !== null && (
                <span className="text-jade-700 dark:text-jade-400">
                  {accuracy}% ({progress!.correct}/{progress!.correct + progress!.wrong})
                </span>
              )}
            </div>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((step) => (
                <div
                  key={step}
                  className={`h-2 flex-1 rounded-full ${
                    level >= step ? 'bg-jade-500' : 'bg-zinc-200 dark:bg-zinc-800'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
