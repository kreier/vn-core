import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, BookA, Flame, Settings, WifiOff } from 'lucide-react';
import type {
  AppTab,
  DailyLog,
  DifficultyLevel,
  QuizQuestion,
  TestMode,
  TierFilter,
  UserMeta,
  WordEntry,
  WordProgress,
} from './types';
import {
  DEFAULT_META,
  loadAllState,
  recordAnswer,
  recordSessionComplete,
  requestPersistentStorage,
  resetAllProgress,
  saveMeta,
} from './lib/db';
import { buildQuizSession } from './lib/quiz';
import { todayKey } from './lib/levels';
import { HomeTab } from './components/HomeTab';
import { WordsTab } from './components/WordsTab';
import { ProgressTab } from './components/ProgressTab';
import { SettingsTab } from './components/SettingsTab';
import { QuizView } from './components/QuizView';
import { WordDrawer } from './components/WordDrawer';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const EMPTY_DAILY = (): DailyLog => ({
  date: todayKey(),
  xp: 0,
  reviewed: 0,
  correct: 0,
  sessions: 0,
});

export function App() {
  const [words, setWords] = useState<WordEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [meta, setMeta] = useState<UserMeta>(DEFAULT_META);
  const [progressMap, setProgressMap] = useState<Map<number, WordProgress>>(() => new Map());
  const [dailyMap, setDailyMap] = useState<Map<string, DailyLog>>(() => new Map());
  const [storagePersisted, setStoragePersisted] = useState(false);

  const [tab, setTab] = useState<AppTab>('train');
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[] | null>(null);
  const [quizConfig, setQuizConfig] = useState<{
    mode: TestMode;
    difficulty: DifficultyLevel;
    tier: TierFilter;
  } | null>(null);
  const [sessionStreak, setSessionStreak] = useState(0);
  const [quizRunId, setQuizRunId] = useState(0);
  const [drawerWord, setDrawerWord] = useState<WordEntry | null>(null);

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  // Sync theme class onto <html>
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark =
        meta.theme === 'dark' || (meta.theme === 'system' && media.matches);
      root.classList.toggle('dark', dark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [meta.theme]);

  // Online/offline & PWA install prompt listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const refreshLocalDb = useCallback(async () => {
    const state = await loadAllState();
    setMeta(state.meta);
    setProgressMap(state.progressMap);
    setDailyMap(state.dailyMap);
  }, []);

  // Load 5,000-word dictionary + offline IndexedDB state
  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const [resp, state, persisted] = await Promise.all([
          fetch(`${import.meta.env.BASE_URL}data/words.json`),
          loadAllState(),
          requestPersistentStorage(),
        ]);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = (await resp.json()) as WordEntry[];
        if (!active) return;
        setWords(data);
        setMeta(state.meta);
        setProgressMap(state.progressMap);
        setDailyMap(state.dailyMap);
        setStoragePersisted(persisted);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load vocabulary.');
      } finally {
        if (active) setLoading(false);
      }
    }
    boot();
    return () => {
      active = false;
    };
  }, []);

  const handleUpdateMeta = useCallback(async (patch: Partial<UserMeta>) => {
    setMeta((prev) => ({ ...prev, ...patch }));
    const saved = await saveMeta(patch);
    setMeta(saved);
  }, []);

  const handleStartQuiz = useCallback(
    (mode: TestMode, difficulty: DifficultyLevel, tier: TierFilter) => {
      if (words.length === 0) return;
      const questions = buildQuizSession(
        words,
        progressMap,
        tier,
        mode,
        difficulty,
        meta.sessionLength,
      );
      setQuizConfig({ mode, difficulty, tier });
      setQuizQuestions(questions);
      setSessionStreak(0);
      setQuizRunId((r) => r + 1);
    },
    [words, progressMap, meta.sessionLength],
  );

  const handleAnswer = useCallback(
    async (question: QuizQuestion, correct: boolean, xpEarned: number) => {
      const nextStreak = correct ? sessionStreak + 1 : 0;
      setSessionStreak(nextStreak);

      const res = await recordAnswer({
        wordId: question.word.i,
        kind: question.kind,
        difficulty: question.difficulty,
        correct,
        sessionStreak: nextStreak,
        xpEarned,
      });

      setMeta(res.meta);
      setProgressMap((prev) => {
        const next = new Map(prev);
        next.set(res.wordProgress.id, res.wordProgress);
        return next;
      });
      setDailyMap((prev) => {
        const next = new Map(prev);
        next.set(res.daily.date, res.daily);
        return next;
      });
    },
    [sessionStreak],
  );

  const handleSessionComplete = useCallback(async () => {
    const daily = await recordSessionComplete();
    setDailyMap((prev) => {
      const next = new Map(prev);
      next.set(daily.date, daily);
      return next;
    });
  }, []);

  const todayLog = dailyMap.get(todayKey()) ?? EMPTY_DAILY();

  const dueCount = useMemo(() => {
    const now = Date.now();
    let count = 0;
    progressMap.forEach((wp) => {
      if (wp.nextReview <= now && wp.level < 5) count++;
    });
    return count;
  }, [progressMap]);

  const isIosHint =
    !installEvent &&
    !isStandalone &&
    typeof navigator !== 'undefined' &&
    /iphone|ipad|ipod/i.test(navigator.userAgent);

  const showInstallBanner =
    !isStandalone && !installDismissed && (Boolean(installEvent) || isIosHint);

  const handleInstall = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const res = await installEvent.userChoice;
    if (res.outcome === 'accepted') setInstallEvent(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-lacquer-500 to-lacquer-700 text-2xl font-extrabold text-white shadow-lg">
          vn
        </div>
        <div className="text-sm font-bold text-ink dark:text-white">
          Loading 5,000 Vietnamese words…
        </div>
        <div className="text-xs text-muted dark:text-zinc-400">
          Preparing offline dictionary
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center">
        <div className="text-lg font-extrabold text-lacquer-600">Could not load dictionary</div>
        <p className="text-sm text-muted dark:text-zinc-400">{loadError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-xl bg-lacquer-600 px-5 py-2.5 text-sm font-bold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  // Active full-screen quiz session
  if (quizQuestions) {
    return (
      <>
        <QuizView
          key={quizRunId}
          questions={quizQuestions}
          sessionStreak={sessionStreak}
          soundEnabled={meta.soundEnabled}
          telexAssist={meta.telexAssist}
          hapticsEnabled={meta.hapticsEnabled}
          onToggleTelex={() => handleUpdateMeta({ telexAssist: !meta.telexAssist })}
          onAnswer={handleAnswer}
          onComplete={handleSessionComplete}
          onExit={() => setQuizQuestions(null)}
          onPlayAgain={() => {
            if (quizConfig) {
              handleStartQuiz(quizConfig.mode, quizConfig.difficulty, quizConfig.tier);
            }
          }}
          onInspectWord={(w) => setDrawerWord(w)}
        />
        <WordDrawer
          word={drawerWord}
          progress={drawerWord ? progressMap.get(drawerWord.i) : undefined}
          onClose={() => setDrawerWord(null)}
        />
      </>
    );
  }

  return (
    <div className="mx-auto min-h-[100dvh] max-w-md px-3.5 pt-2 safe-top">
      {!isOnline && (
        <div className="mb-3 flex items-center justify-center gap-1.5 rounded-full bg-zinc-800 px-3 py-1.5 text-[11px] font-bold text-white dark:bg-zinc-200 dark:text-obsidian">
          <WifiOff className="h-3.5 w-3.5" />
          Offline Mode — Progress saves on device
        </div>
      )}

      {tab === 'train' && (
        <HomeTab
          meta={meta}
          todayLog={todayLog}
          progressMap={progressMap}
          dueCount={dueCount}
          showInstallBanner={showInstallBanner}
          isIosHint={isIosHint}
          onInstall={handleInstall}
          onDismissInstall={() => setInstallDismissed(true)}
          onUpdateMeta={handleUpdateMeta}
          onStartQuiz={handleStartQuiz}
        />
      )}

      {tab === 'words' && (
        <WordsTab
          words={words}
          progressMap={progressMap}
          onSelectWord={(w) => setDrawerWord(w)}
        />
      )}

      {tab === 'progress' && (
        <ProgressTab
          words={words}
          meta={meta}
          progressMap={progressMap}
          dailyMap={dailyMap}
        />
      )}

      {tab === 'settings' && (
        <SettingsTab
          meta={meta}
          wordsCount={words.length}
          trackedCount={progressMap.size}
          storagePersisted={storagePersisted}
          isOnline={isOnline}
          onUpdateMeta={handleUpdateMeta}
          onDataImported={refreshLocalDb}
          onResetProgress={async () => {
            await resetAllProgress();
            await refreshLocalDb();
          }}
        />
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-zinc-200/80 bg-white/92 backdrop-blur-md safe-bottom dark:border-zinc-800 dark:bg-obsidian-card/92"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 pt-1">
          {(
            [
              ['train', 'Train', Flame],
              ['words', 'Words', BookA],
              ['progress', 'Progress', BarChart3],
              ['settings', 'Settings', Settings],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-1 transition active:scale-95 ${
                  active
                    ? 'text-lacquer-600 dark:text-lacquer-500'
                    : 'text-muted dark:text-zinc-500'
                }`}
              >
                <Icon className={`h-4.5 w-4.5 ${active ? 'stroke-[2.5]' : ''}`} />
                <span className="text-[10px] font-bold leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <WordDrawer
        word={drawerWord}
        progress={drawerWord ? progressMap.get(drawerWord.i) : undefined}
        onClose={() => setDrawerWord(null)}
      />
    </div>
  );
}

export default App;
