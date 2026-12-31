import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Flame,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  X,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import type {
  DifficultyLevel,
  QuizQuestion,
  WordEntry,
} from '../types';
import { formatPos } from '../lib/levels';
import {
  applyTelexInput,
  computeAnswerDiff,
  isOnlyDiacriticsWrong,
  isVietnameseAnswerCorrect,
  speakVietnamese,
  triggerHaptic,
} from '../lib/vietnamese';
import { DiacriticPad } from './DiacriticPad';

interface QuizViewProps {
  questions: QuizQuestion[];
  sessionStreak: number;
  soundEnabled: boolean;
  telexAssist: boolean;
  hapticsEnabled: boolean;
  onToggleTelex: () => void;
  onAnswer: (question: QuizQuestion, correct: boolean, xpEarned: number) => void;
  onComplete: () => void;
  onExit: () => void;
  onPlayAgain: () => void;
  onInspectWord: (word: WordEntry) => void;
}

const KIND_BADGE: Record<string, { label: string; className: string }> = {
  meaning: {
    label: 'Meaning',
    className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  },
  spelling: {
    label: 'Spelling & Tones',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  },
  sentence: {
    label: 'In Context',
    className: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-200',
  },
};

const DIFF_LABEL: Record<DifficultyLevel, string> = {
  1: 'Level 1 · Pick',
  2: 'Level 2 · Build',
  3: 'Level 3 · Write',
};

export function QuizView({
  questions,
  sessionStreak,
  soundEnabled,
  telexAssist,
  hapticsEnabled,
  onToggleTelex,
  onAnswer,
  onComplete,
  onExit,
  onPlayAgain,
  onInspectWord,
}: QuizViewProps) {
  const [idx, setIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [typedValue, setTypedValue] = useState('');
  const [selectedSyllables, setSelectedSyllables] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [lastXp, setLastXp] = useState<number | null>(null);
  const [xpTick, setXpTick] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [bestStreakLocal, setBestStreakLocal] = useState(0);
  const [missedWords, setMissedWords] = useState<WordEntry[]>([]);
  const [finished, setFinished] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const question = questions[idx];

  // Reset per-question UI state
  useEffect(() => {
    setSelectedOption(null);
    setTypedValue('');
    setSelectedSyllables(
      question?.syllableChoices ? question.syllableChoices.map(() => '') : [],
    );
    setSubmitted(false);
    setIsCorrect(false);
    setShowHint(false);
    setLastXp(null);

    if (question?.difficulty === 3 && inputRef.current) {
      // Soft focus delay for smooth mobile transition
      const timer = setTimeout(() => inputRef.current?.focus(), 180);
      return () => clearTimeout(timer);
    }
  }, [idx, question]);

  // Auto-pronounce Vietnamese prompt on Level 1 meaning questions if enabled
  useEffect(() => {
    if (!question || !soundEnabled || finished) return;
    if (question.kind === 'meaning' && question.difficulty === 1) {
      const timer = setTimeout(() => speakVietnamese(question.word.w), 260);
      return () => clearTimeout(timer);
    }
  }, [question, soundEnabled, finished]);

  const finishQuestion = (correct: boolean) => {
    if (submitted || !question) return;
    const nextStreak = correct ? sessionStreak + 1 : 0;
    const baseXp = question.difficulty === 1 ? 10 : question.difficulty === 2 ? 15 : 25;
    const bonus = correct ? Math.min(10, Math.floor(nextStreak / 2) * 2) : 0;
    const hintPenalty = correct && showHint ? 3 : 0;
    const xpEarned = correct ? Math.max(5, baseXp + bonus - hintPenalty) : 2;

    setSubmitted(true);
    setIsCorrect(correct);
    setLastXp(xpEarned);
    setXpTick((t) => t + 1);
    setSessionXp((x) => x + xpEarned);
    if (correct) {
      setCorrectCount((c) => c + 1);
      setBestStreakLocal((b) => Math.max(b, nextStreak));
      triggerHaptic('ok', hapticsEnabled);
      if (soundEnabled) speakVietnamese(question.word.w);
    } else {
      setMissedWords((prev) =>
        prev.some((w) => w.i === question.word.i) ? prev : [...prev, question.word],
      );
      triggerHaptic('bad', hapticsEnabled);
      if (soundEnabled) speakVietnamese(question.word.w);
    }
    onAnswer(question, correct, xpEarned);
  };

  const handleOptionClick = (optIdx: number) => {
    if (submitted || !question) return;
    setSelectedOption(optIdx);
    finishQuestion(optIdx === question.correctOptionIndex);
  };

  const handleSyllablePick = (sylIdx: number, value: string) => {
    if (submitted || !question?.syllableChoices) return;
    triggerHaptic('tap', hapticsEnabled);
    const next = [...selectedSyllables];
    next[sylIdx] = value;
    setSelectedSyllables(next);
    // Auto-submit once every syllable has a choice
    if (next.every((s) => s.length > 0)) {
      const assembled = next.join(' ');
      finishQuestion(isVietnameseAnswerCorrect(assembled, question.correctAnswer));
    }
  };

  const handleTypedSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitted || !question || !typedValue.trim()) return;
    finishQuestion(isVietnameseAnswerCorrect(typedValue, question.correctAnswer));
  };

  const handleNext = () => {
    if (idx + 1 >= questions.length) {
      setFinished(true);
      onComplete();
    } else {
      setIdx((i) => i + 1);
    }
  };

  const handleInsertChar = (ch: string) => {
    if (submitted) return;
    const el = inputRef.current;
    if (!el) {
      setTypedValue((v) => v + ch);
      return;
    }
    const start = el.selectionStart ?? typedValue.length;
    const end = el.selectionEnd ?? typedValue.length;
    const next = typedValue.slice(0, start) + ch + typedValue.slice(end);
    setTypedValue(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + ch.length, start + ch.length);
    });
  };

  // Summary screen
  if (finished) {
    const accuracy = Math.round((correctCount / Math.max(1, questions.length)) * 100);
    return (
      <div className="animate-pop-in mx-auto flex h-[100dvh] max-w-md flex-col px-4 pb-3 pt-3 safe-top safe-bottom">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
          <div className="pt-2 text-center">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-lacquer-600 text-white shadow-lg">
              <Trophy className="h-8 w-8" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              {accuracy >= 90 ? 'Xuất sắc!' : accuracy >= 70 ? 'Làm tốt lắm!' : 'Cố lên!'}
            </h1>
            <p className="mt-0.5 text-xs text-muted dark:text-zinc-400">
              {accuracy >= 90
                ? 'Outstanding Vietnamese recall!'
                : accuracy >= 70
                  ? 'Strong session — your tones are clicking.'
                  : 'Every mistake locks the word in deeper.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-3 text-center shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
              <div className="text-xl font-extrabold text-jade-600 dark:text-jade-500">
                {accuracy}%
              </div>
              <div className="text-[11px] font-medium text-muted dark:text-zinc-400">
                Accuracy
              </div>
            </div>
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-3 text-center shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
              <div className="text-xl font-extrabold text-lacquer-600 dark:text-lacquer-500">
                +{sessionXp}
              </div>
              <div className="text-[11px] font-medium text-muted dark:text-zinc-400">
                XP Earned
              </div>
            </div>
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-3 text-center shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
              <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400">
                {bestStreakLocal}
              </div>
              <div className="text-[11px] font-medium text-muted dark:text-zinc-400">
                Best Streak
              </div>
            </div>
          </div>

          {missedWords.length > 0 && (
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
              <h2 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted dark:text-zinc-400">
                Review Missed Words ({missedWords.length})
              </h2>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {missedWords.map((w) => (
                  <button
                    key={w.i}
                    type="button"
                    onClick={() => onInspectWord(w)}
                    className="flex w-full items-center justify-between py-2 text-left active:opacity-70"
                  >
                    <div>
                      <div className="text-sm font-bold text-ink dark:text-zinc-100">{w.w}</div>
                      <div className="text-[11px] text-muted dark:text-zinc-400">{w.m}</div>
                    </div>
                    <Volume2 className="h-4 w-4 text-lacquer-600 dark:text-lacquer-200" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 space-y-2 pt-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-lacquer-600 text-[15px] font-bold text-white shadow-md shadow-lacquer-600/20 active:scale-[0.99]"
          >
            <RotateCcw className="h-4.5 w-4.5" />
            Train Another Set
          </button>
          <button
            type="button"
            onClick={onExit}
            className="flex h-11 w-full items-center justify-center rounded-2xl border border-zinc-200 bg-white text-sm font-semibold text-ink active:scale-[0.99] dark:border-zinc-800 dark:bg-obsidian-card dark:text-zinc-200"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (!question) return null;

  const badge = KIND_BADGE[question.kind];
  const progressPct = ((idx + (submitted ? 1 : 0)) / questions.length) * 100;
  const almostDiacritics =
    submitted &&
    !isCorrect &&
    question.difficulty === 3 &&
    isOnlyDiacriticsWrong(typedValue, question.correctAnswer);
  const diffSegments =
    submitted && !isCorrect && question.difficulty === 3
      ? computeAnswerDiff(typedValue, question.correctAnswer)
      : null;

  return (
    <div className="mx-auto flex h-[100dvh] max-w-md flex-col px-3.5 pb-3 pt-2 safe-top safe-bottom">
      {/* Top Bar */}
      <div className="mb-2 flex shrink-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit session"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-muted shadow-xs ring-1 ring-zinc-200/80 active:scale-95 dark:bg-obsidian-card dark:text-zinc-300 dark:ring-zinc-800"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        <div className="flex-1">
          <div className="h-2 overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-lacquer-500 to-amber-500 transition-all duration-300"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
        </div>

        <div className="relative flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-900/30 dark:text-amber-300 dark:ring-amber-700/40">
          <Flame className="h-3.5 w-3.5" />
          <span>{sessionStreak}</span>
          {lastXp !== null && (
            <span
              key={xpTick}
              className="animate-xp pointer-events-none absolute -top-4 right-0 rounded-full bg-jade-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
            >
              +{lastXp}
            </span>
          )}
        </div>
      </div>

      {/* Mode & Difficulty Badges */}
      <div className="mb-2 flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
            {badge.label}
          </span>
          <span className="rounded-full bg-zinc-200/70 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {DIFF_LABEL[question.difficulty]}
          </span>
        </div>
        <span className="text-[11px] font-semibold tabular-nums text-muted dark:text-zinc-400">
          {idx + 1}/{questions.length}
        </span>
      </div>

      {/* Question Card & Answers (scrollable safety valve for small viewports / soft keyboard) */}
      <div
        key={idx}
        className={`animate-pop-in min-h-0 flex-1 space-y-2.5 overflow-y-auto pb-1 ${
          submitted && !isCorrect ? 'animate-shake' : ''
        }`}
      >
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-obsidian-card">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-muted dark:text-zinc-400">
              {question.promptLabel}
            </span>
            <span className="shrink-0 rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              {formatPos(question.word.p)} · #{question.word.i}
            </span>
          </div>

          {/* Prompt Body */}
          {question.kind === 'meaning' && question.difficulty === 1 && (
            <div className="py-1.5 text-center">
              <div className="text-3xl font-extrabold tracking-tight text-ink dark:text-white">
                {question.word.w}
              </div>
              {question.word.a && (
                <div className="mt-0.5 text-xs font-medium text-muted dark:text-zinc-400">
                  {question.word.a}
                </div>
              )}
              <button
                type="button"
                onClick={() => speakVietnamese(question.word.w)}
                className="mx-auto mt-2 inline-flex items-center gap-1 rounded-full bg-lacquer-50 px-3 py-1 text-[11px] font-bold text-lacquer-700 active:scale-95 dark:bg-lacquer-700/25 dark:text-lacquer-200"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Listen
              </button>
            </div>
          )}

          {((question.kind === 'meaning' && question.difficulty >= 2) ||
            question.kind === 'spelling') && (
            <div className="py-1 text-center">
              <div className="text-xl font-extrabold leading-snug text-ink dark:text-white">
                {question.word.m}
              </div>
              {question.clue && (
                <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted dark:text-zinc-400">
                  {question.clue}
                </p>
              )}
              {question.kind === 'spelling' && question.hintStripped && (
                <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                  {question.hintStripped}
                </div>
              )}
              <div className="mt-2 flex items-center justify-center gap-1.5">
                {(question.kind === 'spelling' || submitted) && (
                  <button
                    type="button"
                    onClick={() => speakVietnamese(question.word.w)}
                    className="inline-flex items-center gap-1 rounded-full bg-lacquer-50 px-2.5 py-1 text-[11px] font-bold text-lacquer-700 active:scale-95 dark:bg-lacquer-700/25 dark:text-lacquer-200"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Hear Word
                  </button>
                )}
                {question.kind === 'meaning' && question.difficulty === 3 && !submitted && !showHint && (
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 active:scale-95 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Letter Hint
                  </button>
                )}
              </div>
              {showHint && question.hintStripped && !submitted && (
                <div className="mt-1.5 font-mono text-xs font-bold tracking-widest text-amber-700 dark:text-amber-300">
                  Hint: {question.hintStripped}
                </div>
              )}
            </div>
          )}

          {question.kind === 'sentence' && question.sentenceParts && (
            <div className="space-y-2 py-1">
              <p className="text-center text-lg font-bold leading-snug text-ink dark:text-white">
                {question.sentenceParts.before}
                <span
                  className={`mx-1 inline-block min-w-16 rounded-lg border-b-2 px-1.5 py-0.5 text-center font-extrabold ${
                    submitted
                      ? isCorrect
                        ? 'border-jade-600 bg-jade-50 text-jade-700 dark:bg-jade-900/30 dark:text-jade-300'
                        : 'border-lacquer-600 bg-lacquer-50 text-lacquer-700 dark:bg-lacquer-700/30 dark:text-lacquer-200'
                      : 'border-lacquer-500 bg-lacquer-50/70 text-lacquer-600 dark:bg-lacquer-700/20 dark:text-lacquer-200'
                  }`}
                >
                  {submitted ? question.sentenceParts.match : typedValue || '_____'}
                </span>
                {question.sentenceParts.after}
              </p>
              {question.clue && (
                <p className="rounded-xl bg-zinc-50 px-2.5 py-1.5 text-center text-xs italic text-muted dark:bg-obsidian-elev dark:text-zinc-300">
                  “{question.clue}”
                </p>
              )}
              <div className="flex items-center justify-center gap-1.5">
                {question.difficulty === 3 && !submitted && !showHint && question.hintStripped && (
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 active:scale-95 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Base Hint
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    speakVietnamese(
                      submitted && question.word.e ? question.word.e : question.word.w,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-lacquer-50 px-2.5 py-1 text-[11px] font-bold text-lacquer-700 active:scale-95 dark:bg-lacquer-700/25 dark:text-lacquer-200"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  {submitted ? 'Hear Sentence' : 'Hear Word'}
                </button>
              </div>
              {showHint && question.hintStripped && !submitted && (
                <div className="text-center font-mono text-xs font-bold tracking-widest text-amber-700 dark:text-amber-300">
                  Hint: {question.hintStripped} ({question.word.m})
                </div>
              )}
            </div>
          )}
        </div>

        {/* ANSWER INPUT AREA */}

        {/* Multiple choice (L1 all modes, L2 meaning & sentence) */}
        {question.options && (
          <div className="grid grid-cols-1 gap-2">
            {question.options.map((opt, optIdx) => {
              const isRight = optIdx === question.correctOptionIndex;
              const isPicked = selectedOption === optIdx;
              let style =
                'border-zinc-200/90 bg-white text-ink hover:border-lacquer-200 active:scale-[0.99] dark:border-zinc-800 dark:bg-obsidian-card dark:text-zinc-100';
              if (submitted) {
                if (isRight) {
                  style =
                    'border-jade-500 bg-jade-50 text-jade-800 ring-1 ring-jade-500 dark:bg-jade-900/30 dark:text-jade-200';
                } else if (isPicked) {
                  style =
                    'border-lacquer-500 bg-lacquer-50 text-lacquer-700 ring-1 ring-lacquer-500 dark:bg-lacquer-700/30 dark:text-lacquer-200';
                } else {
                  style =
                    'border-zinc-200/50 bg-white/60 text-muted opacity-60 dark:border-zinc-800/50 dark:bg-obsidian-card/60 dark:text-zinc-500';
                }
              }
              return (
                <button
                  key={`${idx}-${optIdx}`}
                  type="button"
                  disabled={submitted}
                  onClick={() => handleOptionClick(optIdx)}
                  className={`flex min-h-11.5 w-full items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2 text-left font-semibold shadow-xs transition ${style}`}
                >
                  <span
                    className={
                      question.kind === 'spelling' || question.difficulty === 2 || question.kind === 'sentence'
                        ? 'text-base font-bold'
                        : 'text-sm leading-snug'
                    }
                  >
                    {opt}
                  </span>
                  {submitted && isRight && (
                    <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-jade-600 dark:text-jade-400" />
                  )}
                  {submitted && isPicked && !isRight && (
                    <XCircle className="h-4.5 w-4.5 shrink-0 text-lacquer-600 dark:text-lacquer-400" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Level 2 Spelling: Syllable diacritic picker */}
        {question.syllableChoices && (
          <div className="space-y-2">
            {question.syllableChoices.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-2.5 py-1.5 dark:bg-obsidian-elev">
                {selectedSyllables.map((s, si) => (
                  <span
                    key={si}
                    className={`min-w-12 rounded-lg px-2 py-0.5 text-center text-base font-bold ${
                      s
                        ? 'bg-white text-ink shadow-xs dark:bg-obsidian-card dark:text-white'
                        : 'border border-dashed border-zinc-400/70 text-zinc-400'
                    }`}
                  >
                    {s || `…`}
                  </span>
                ))}
              </div>
            )}
            {question.syllableChoices.map((choices, si) => (
              <div key={si} className="space-y-1">
                {question.syllableChoices!.length > 1 && (
                  <div className="text-[11px] font-semibold text-muted dark:text-zinc-400">
                    Syllable {si + 1}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  {choices.map((ch) => {
                    const picked = selectedSyllables[si] === ch;
                    const expectedSyl = question.correctAnswer.split(' ')[si]?.toLowerCase();
                    const rightSyl = ch.toLowerCase() === expectedSyl;
                    let cls =
                      'border-zinc-200 bg-white text-ink dark:border-zinc-800 dark:bg-obsidian-card dark:text-zinc-100';
                    if (submitted) {
                      if (rightSyl) {
                        cls =
                          'border-jade-500 bg-jade-50 text-jade-800 dark:bg-jade-900/30 dark:text-jade-200';
                      } else if (picked) {
                        cls =
                          'border-lacquer-500 bg-lacquer-50 text-lacquer-700 dark:bg-lacquer-700/30 dark:text-lacquer-200';
                      } else {
                        cls += ' opacity-55';
                      }
                    } else if (picked) {
                      cls =
                        'border-lacquer-600 bg-lacquer-600 text-white shadow-sm';
                    }
                    return (
                      <button
                        key={ch}
                        type="button"
                        disabled={submitted}
                        onClick={() => handleSyllablePick(si, ch)}
                        className={`flex h-11 items-center justify-center rounded-xl border text-base font-bold transition active:scale-95 ${cls}`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Level 3: Type full Vietnamese word with diacritics */}
        {question.difficulty === 3 && (
          <form id="vn-typed-form" onSubmit={handleTypedSubmit} className="space-y-2">
            <input
              ref={inputRef}
              type="text"
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              disabled={submitted}
              value={typedValue}
              onChange={(e) => {
                const raw = e.target.value;
                setTypedValue(telexAssist ? applyTelexInput(typedValue, raw) : raw);
              }}
              placeholder="Type Vietnamese word…"
              className={`h-12 w-full rounded-2xl border-2 bg-white px-4 text-center text-lg font-bold tracking-wide text-ink shadow-xs outline-none transition placeholder:font-normal placeholder:text-zinc-400 dark:bg-obsidian-card dark:text-white ${
                submitted
                  ? isCorrect
                    ? 'border-jade-500 bg-jade-50/60 dark:bg-jade-900/20'
                    : 'border-lacquer-500 bg-lacquer-50/60 dark:bg-lacquer-700/20'
                  : 'border-zinc-200 focus:border-lacquer-500 dark:border-zinc-700 dark:focus:border-lacquer-500'
              }`}
            />

            {!submitted && (
              <DiacriticPad
                onInsert={handleInsertChar}
                telexAssist={telexAssist}
                onToggleTelex={onToggleTelex}
                disabled={submitted}
              />
            )}
          </form>
        )}

        {/* Compact Feedback Card */}
        {submitted && (
          <div
            className={`animate-pop-in space-y-1.5 rounded-2xl border p-3 ${
              isCorrect
                ? 'border-jade-200 bg-jade-50 dark:border-jade-700/40 dark:bg-jade-900/25'
                : 'border-lacquer-200 bg-lacquer-50 dark:border-lacquer-700/40 dark:bg-lacquer-700/20'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {isCorrect ? (
                  <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-jade-600 dark:text-jade-400" />
                ) : (
                  <XCircle className="h-4.5 w-4.5 shrink-0 text-lacquer-600 dark:text-lacquer-400" />
                )}
                <span
                  className={`text-sm font-extrabold ${
                    isCorrect
                      ? 'text-jade-800 dark:text-jade-200'
                      : 'text-lacquer-700 dark:text-lacquer-200'
                  }`}
                >
                  {isCorrect
                    ? sessionStreak >= 3
                      ? `Chính xác! ${sessionStreak} streak!`
                      : 'Chính xác!'
                    : almostDiacritics
                      ? 'So close — check diacritics!'
                      : 'Not quite'}
                </span>
              </div>
              {lastXp !== null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold text-ink dark:bg-obsidian-card dark:text-zinc-200">
                  <Sparkles className="h-3 w-3 text-amber-500" />+{lastXp} XP
                </span>
              )}
            </div>

            {!isCorrect && (
              <div className="space-y-1 text-xs">
                <div className="text-ink dark:text-zinc-100">
                  Answer:{' '}
                  <span className="text-sm font-extrabold text-jade-700 dark:text-jade-300">
                    {question.correctAnswer}
                  </span>
                </div>
                {diffSegments && (
                  <div className="flex flex-wrap items-center gap-0.5 font-mono text-sm font-bold">
                    <span className="mr-1 font-sans text-[11px] font-medium text-muted dark:text-zinc-400">
                      Yours:
                    </span>
                    {diffSegments.map((seg, i) => (
                      <span
                        key={i}
                        className={
                          seg.status === 'correct'
                            ? 'text-jade-700 dark:text-jade-300'
                            : seg.status === 'accent'
                              ? 'rounded bg-amber-200/80 px-0.5 text-amber-900 dark:bg-amber-600/40 dark:text-amber-100'
                              : seg.status === 'missing'
                                ? 'rounded bg-zinc-200 px-0.5 text-zinc-500 opacity-70 dark:bg-zinc-700'
                                : 'rounded bg-lacquer-200/80 px-0.5 text-lacquer-900 line-through dark:bg-lacquer-700/50 dark:text-lacquer-100'
                        }
                      >
                        {seg.char === ' ' ? '·' : seg.char}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] text-muted dark:text-zinc-300">
              <span className="truncate">
                <strong className="text-ink dark:text-white">{question.word.w}</strong> —{' '}
                {question.word.m}
              </span>
              <button
                type="button"
                onClick={() => onInspectWord(question.word)}
                className="shrink-0 font-bold text-lacquer-700 underline underline-offset-2 dark:text-lacquer-200"
              >
                Details
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pinned Bottom Action Bar — always visible without scrolling */}
      {(submitted || question.difficulty === 3) && (
        <div className="shrink-0 pt-2">
          {submitted ? (
            <button
              type="button"
              onClick={handleNext}
              className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white shadow-md transition active:scale-[0.99] ${
                isCorrect
                  ? 'bg-jade-600 shadow-jade-600/20'
                  : 'bg-lacquer-600 shadow-lacquer-600/20'
              }`}
            >
              {idx + 1 >= questions.length ? 'Finish Session' : 'Continue'}
              <ArrowRight className="h-4.5 w-4.5" />
            </button>
          ) : (
            <button
              type="submit"
              form="vn-typed-form"
              disabled={!typedValue.trim()}
              className="flex h-12 w-full items-center justify-center rounded-2xl bg-lacquer-600 text-[15px] font-bold text-white shadow-md shadow-lacquer-600/20 transition active:scale-[0.99] disabled:bg-zinc-300 disabled:text-zinc-500 disabled:shadow-none dark:disabled:bg-zinc-800 dark:disabled:text-zinc-600"
            >
              Check Answer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
