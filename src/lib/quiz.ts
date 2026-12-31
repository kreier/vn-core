import type {
  DifficultyLevel,
  QuestionKind,
  QuizQuestion,
  TestMode,
  TierFilter,
  WordEntry,
  WordProgress,
} from '../types';
import {
  generateSyllableVariants,
  maskWordInSentence,
  stripDiacritics,
} from './vietnamese';

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Compute XP reward for answering a question correctly. */
export function computeXpReward(difficulty: DifficultyLevel, streak: number): number {
  const base = difficulty === 1 ? 10 : difficulty === 2 ? 15 : 25;
  const streakBonus = Math.min(10, Math.floor(streak / 2) * 2);
  return base + streakBonus;
}

/** Filter pool by tier. */
export function getTierPool(words: WordEntry[], tier: TierFilter): WordEntry[] {
  if (tier === 0) return words;
  return words.filter((w) => w.t === tier);
}

/** Select the next batch of words prioritizing due reviews, then weak words, then new words by frequency. */
export function selectSessionWords(
  words: WordEntry[],
  progressMap: Map<number, WordProgress>,
  tier: TierFilter,
  mode: TestMode,
  count: number,
): WordEntry[] {
  const now = Date.now();
  let pool = getTierPool(words, tier);
  if (mode === 'sentence') {
    const withEx = pool.filter((w) => w.e && maskWordInSentence(w.e, w.w));
    if (withEx.length >= count) pool = withEx;
    else pool = words.filter((w) => w.e && maskWordInSentence(w.e, w.w));
  }

  const due: WordEntry[] = [];
  const learning: WordEntry[] = [];
  const unseen: WordEntry[] = [];
  const mastered: WordEntry[] = [];

  for (const w of pool) {
    const p = progressMap.get(w.i);
    if (!p) {
      unseen.push(w);
    } else if (p.nextReview <= now && p.level < 5) {
      due.push(w);
    } else if (p.level < 4) {
      learning.push(w);
    } else {
      mastered.push(w);
    }
  }

  due.sort((a, b) => (progressMap.get(a.i)?.nextReview ?? 0) - (progressMap.get(b.i)?.nextReview ?? 0));
  learning.sort((a, b) => {
    const pa = progressMap.get(a.i)!;
    const pb = progressMap.get(b.i)!;
    return pa.level - pb.level || pa.lastSeen - pb.lastSeen;
  });

  const picked: WordEntry[] = [];
  const pushUnique = (list: WordEntry[], limit: number) => {
    for (const w of list) {
      if (picked.length >= count || limit <= 0) break;
      if (!picked.some((p) => p.i === w.i)) {
        picked.push(w);
        limit--;
      }
    }
  };

  // Blend: up to 50% due reviews, some new words, then weak/learning, then mastered refresher
  pushUnique(due, Math.ceil(count * 0.5));
  // Pull new words from front window with slight randomness so sessions feel fresh
  const unseenWindow = shuffle(unseen.slice(0, Math.min(unseen.length, Math.max(count * 3, 25))));
  pushUnique(unseenWindow, Math.max(3, count - picked.length));
  pushUnique(due, count - picked.length);
  pushUnique(shuffle(learning), count - picked.length);
  pushUnique(shuffle(mastered), count - picked.length);

  return shuffle(picked.slice(0, count));
}

function pickMeaningDistractors(target: WordEntry, allWords: WordEntry[], count = 3): WordEntry[] {
  const samePos = allWords.filter(
    (w) =>
      w.i !== target.i &&
      w.p === target.p &&
      w.t === target.t &&
      w.m.toLowerCase() !== target.m.toLowerCase(),
  );
  const sameTier = allWords.filter(
    (w) =>
      w.i !== target.i &&
      w.t === target.t &&
      w.m.toLowerCase() !== target.m.toLowerCase(),
  );
  const fallback = allWords.filter(
    (w) => w.i !== target.i && w.m.toLowerCase() !== target.m.toLowerCase(),
  );

  const chosen: WordEntry[] = [];
  const seenMeanings = new Set<string>([target.m.toLowerCase()]);
  for (const source of [samePos, sameTier, fallback]) {
    for (const cand of shuffle(source.slice(0, Math.min(source.length, 160)))) {
      const key = cand.m.toLowerCase();
      if (seenMeanings.has(key)) continue;
      seenMeanings.add(key);
      chosen.push(cand);
      if (chosen.length >= count) return chosen;
    }
  }
  return chosen;
}

function buildQuestionKind(word: WordEntry, mode: TestMode, index: number): QuestionKind {
  const hasSentence = Boolean(word.e && maskWordInSentence(word.e, word.w));
  if (mode === 'meaning') return 'meaning';
  if (mode === 'spelling') return 'spelling';
  if (mode === 'sentence') return hasSentence ? 'sentence' : 'meaning';

  // Mixed rotation
  const pattern: QuestionKind[] = ['meaning', 'spelling', 'sentence'];
  const preferred = pattern[index % 3];
  if (preferred === 'sentence' && !hasSentence) {
    return index % 2 === 0 ? 'meaning' : 'spelling';
  }
  return preferred;
}

export function createQuestion(
  word: WordEntry,
  allWords: WordEntry[],
  mode: TestMode,
  difficulty: DifficultyLevel,
  index: number,
): QuizQuestion {
  const kind = buildQuestionKind(word, mode, index);

  // 1. MEANING & DEFINITION
  if (kind === 'meaning') {
    if (difficulty === 1) {
      const distractors = pickMeaningDistractors(word, allWords, 3);
      const options = shuffle([word.m, ...distractors.map((d) => d.m)]);
      return {
        word,
        kind,
        difficulty,
        promptLabel: 'What does this word mean?',
        options,
        correctOptionIndex: options.indexOf(word.m),
        correctAnswer: word.m,
        clue: word.d,
      };
    }
    if (difficulty === 2) {
      // Reverse: English meaning + definition -> pick Vietnamese word
      const distractors = pickMeaningDistractors(word, allWords, 3);
      const options = shuffle([word.w, ...distractors.map((d) => d.w)]);
      return {
        word,
        kind,
        difficulty,
        promptLabel: 'Pick the Vietnamese word for:',
        options,
        correctOptionIndex: options.indexOf(word.w),
        correctAnswer: word.w,
        clue: word.d,
      };
    }
    // Difficulty 3: write Vietnamese word with diacritics from English meaning & definition
    return {
      word,
      kind,
      difficulty,
      promptLabel: 'Write the Vietnamese word (with diacritics):',
      correctAnswer: word.w,
      clue: word.d,
      hintStripped: stripDiacritics(word.w),
    };
  }

  // 2. SPELLING & DIACRITICS
  if (kind === 'spelling') {
    if (difficulty === 1) {
      const distractors = (word.s ?? []).slice(0, 3);
      // Guarantee 4 distinct options even if somehow fewer than 3 distractors
      const optSet = new Set<string>([word.w, ...distractors]);
      for (const fallback of pickMeaningDistractors(word, allWords, 5)) {
        if (optSet.size >= 4) break;
        optSet.add(fallback.w);
      }
      const options = shuffle(Array.from(optSet));
      return {
        word,
        kind,
        difficulty,
        promptLabel: 'Pick the correct spelling & tones:',
        options,
        correctOptionIndex: options.indexOf(word.w),
        correctAnswer: word.w,
        clue: word.d,
        hintStripped: stripDiacritics(word.w),
      };
    }
    if (difficulty === 2) {
      // Guided tone-builder: pick the right accented form for each syllable!
      const syllables = word.w.split(' ');
      const syllableChoices = syllables.map((syl) => generateSyllableVariants(syl, 4));
      return {
        word,
        kind,
        difficulty,
        promptLabel: 'Select the correct diacritics for each syllable:',
        correctAnswer: word.w,
        clue: word.d,
        hintStripped: stripDiacritics(word.w),
        syllableChoices,
      };
    }
    // Difficulty 3: type exact Vietnamese word with diacritics (base letters shown as spelling clue)
    return {
      word,
      kind,
      difficulty,
      promptLabel: 'Type with the correct Vietnamese diacritics:',
      correctAnswer: word.w,
      clue: word.d,
      hintStripped: stripDiacritics(word.w),
    };
  }

  // 3. EXAMPLE SENTENCES
  const sentenceParts = word.e ? maskWordInSentence(word.e, word.w) ?? undefined : undefined;
  if (difficulty === 1) {
    const distractors = pickMeaningDistractors(word, allWords, 3);
    const options = shuffle([word.w, ...distractors.map((d) => d.w)]);
    return {
      word,
      kind,
      difficulty,
      promptLabel: 'Complete the sentence:',
      sentenceParts,
      options,
      correctOptionIndex: options.indexOf(word.w),
      correctAnswer: word.w,
      clue: word.ee,
    };
  }
  if (difficulty === 2) {
    // Harder distractors: prefer minimal-pair diacritic siblings in context!
    const diacriticDistractors = (word.s ?? []).slice(0, 3);
    const optSet = new Set<string>([word.w, ...diacriticDistractors]);
    for (const fallback of pickMeaningDistractors(word, allWords, 4)) {
      if (optSet.size >= 4) break;
      optSet.add(fallback.w);
    }
    const options = shuffle(Array.from(optSet));
    return {
      word,
      kind,
      difficulty,
      promptLabel: 'Choose the exact word (mind the tones!):',
      sentenceParts,
      options,
      correctOptionIndex: options.indexOf(word.w),
      correctAnswer: word.w,
      clue: word.ee,
    };
  }
  // Difficulty 3: type the missing word with exact diacritics in context
  return {
    word,
    kind,
    difficulty,
    promptLabel: 'Fill in the blank with exact diacritics:',
    sentenceParts,
    correctAnswer: word.w,
    clue: word.ee,
    hintStripped: stripDiacritics(word.w),
  };
}

export function buildQuizSession(
  words: WordEntry[],
  progressMap: Map<number, WordProgress>,
  tier: TierFilter,
  mode: TestMode,
  difficulty: DifficultyLevel,
  count: number,
): QuizQuestion[] {
  const chosen = selectSessionWords(words, progressMap, tier, mode, count);
  return chosen.map((w, idx) => createQuestion(w, words, mode, difficulty, idx));
}
