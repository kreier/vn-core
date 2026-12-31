import { describe, expect, it } from 'vitest';
import {
  applyTelexInput,
  canonicalToneKey,
  computeAnswerDiff,
  isOnlyDiacriticsWrong,
  isVietnameseAnswerCorrect,
  maskWordInSentence,
  stripDiacritics,
} from './vietnamese';
import { computeRank, daysBetween } from './levels';
import { buildQuizSession } from './quiz';
import type { WordEntry } from '../types';

describe('vietnamese utilities', () => {
  it('strips diacritics including đ', () => {
    expect(stripDiacritics('Tiếng Việt đầy đủ')).toBe('tieng viet day du');
    expect(stripDiacritics('Đà Nẵng')).toBe('da nang');
  });

  it('treats old and new tone placement as equivalent', () => {
    expect(canonicalToneKey('hòa')).toBe(canonicalToneKey('hoà'));
    expect(isVietnameseAnswerCorrect('thuỷ', 'thủy')).toBe(true);
    expect(isVietnameseAnswerCorrect('khoẻ', 'khỏe')).toBe(true);
    expect(isVietnameseAnswerCorrect('cảm ơn', 'Cảm ơn')).toBe(true);
    expect(isVietnameseAnswerCorrect('cam on', 'cảm ơn')).toBe(false);
  });

  it('detects diacritic-only mistakes and produces accurate diff segments', () => {
    expect(isOnlyDiacriticsWrong('cam on', 'cảm ơn')).toBe(true);
    expect(isOnlyDiacriticsWrong('xin chao', 'cảm ơn')).toBe(false);
    const diff = computeAnswerDiff('ban', 'bạn');
    expect(diff.map((d) => d.status)).toEqual(['correct', 'accent', 'correct']);
  });

  it('masks target word inside sentence preserving punctuation', () => {
    const res = maskWordInSentence('Tôi bán cà phê.', 'cà phê');
    expect(res).toEqual({ before: 'Tôi bán ', after: '.', match: 'cà phê' });
    expect(maskWordInSentence('Không có ở đây.', 'cà phê')).toBeNull();
  });

  it('applies Telex transformations on single typed characters', () => {
    expect(applyTelexInput('a', 'aa')).toBe('â');
    expect(applyTelexInput('a', 'aw')).toBe('ă');
    expect(applyTelexInput('d', 'dd')).toBe('đ');
    expect(applyTelexInput('cam', 'camr')).toBe('cảm');
    expect(applyTelexInput('cảm o', 'cảm ow')).toBe('cảm ơ');
  });
});

describe('levels & streak helpers', () => {
  it('computes monotonically increasing XP ranks', () => {
    expect(computeRank(0).level).toBe(1);
    expect(computeRank(80).level).toBe(2);
    expect(computeRank(1000).level).toBeGreaterThan(computeRank(80).level);
  });

  it('calculates calendar day differences accurately', () => {
    expect(daysBetween('2026-12-30', '2026-12-31')).toBe(1);
    expect(daysBetween('2026-12-28', '2026-12-31')).toBe(3);
  });
});

describe('quiz generator', () => {
  const sample: WordEntry[] = [
    { i: 1, w: 'cảm ơn', p: 'v', m: 'thank you', t: 1, e: 'Cảm ơn bạn nhiều.', ee: 'Thank you very much.', s: ['cám ơn', 'cảm ớn', 'cam ơn'] },
    { i: 2, w: 'xin chào', p: 'intj', m: 'hello', t: 1, e: 'Xin chào mọi người.', ee: 'Hello everyone.', s: ['xín chào', 'xin cháo', 'xin chảo'] },
    { i: 3, w: 'cà phê', p: 'n', m: 'coffee', t: 1, e: 'Tôi uống cà phê.', ee: 'I drink coffee.', s: ['cà phệ', 'cá phê', 'cà phế'] },
    { i: 4, w: 'nước', p: 'n', m: 'water', t: 1, e: 'Tôi uống nước.', ee: 'I drink water.', s: ['nược', 'nưới', 'nuớc'] },
  ];

  it('builds L1 multiple choice, L2 syllable builder, and L3 typing questions', () => {
    const q1 = buildQuizSession(sample, new Map(), 1, 'meaning', 1, 4);
    expect(q1).toHaveLength(4);
    expect(q1[0].options?.length).toBe(4);

    const q2 = buildQuizSession(sample, new Map(), 1, 'spelling', 2, 4);
    expect(q2[0].syllableChoices?.length).toBeGreaterThanOrEqual(1);

    const q3 = buildQuizSession(sample, new Map(), 1, 'sentence', 3, 4);
    expect(q3[0].sentenceParts).toBeDefined();
    expect(q3[0].difficulty).toBe(3);
  });
});
