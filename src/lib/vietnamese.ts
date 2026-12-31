import type { DiffSegment } from '../types';

/** Normalize to NFC and collapse redundant whitespace. */
export function normalizeVN(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/** Remove all diacritical marks (including đ -> d) for forgiving search & hints. */
export function stripDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** Canonicalize Vietnamese old-style vs new-style tone placement (e.g., hòa == hoà, thủy == thuỷ). */
const TONE_PLACEMENT_EQUIV: Array<[RegExp, string]> = [
  [/ho([àáảãạ])/gi, 'hò$1'], // handled more accurately below
];
void TONE_PLACEMENT_EQUIV;

const TONE_MARKS: Record<string, string> = {
  '\u0300': 'f', // huyền
  '\u0301': 's', // sắc
  '\u0309': 'r', // hỏi
  '\u0303': 'x', // ngã
  '\u0323': 'j', // nặng
};

/**
 * Returns a syllable signature independent of old vs. new tone placement
 * (e.g., "hòa" and "hoà" -> same key, "thủy" and "thuỷ" -> same key, "khỏe" and "khoẻ" -> same key).
 */
function syllableToneSignature(syllable: string): string {
  const nfd = syllable.normalize('NFD').toLowerCase();
  let tone = '';
  let base = '';
  for (const ch of nfd) {
    if (ch in TONE_MARKS) {
      tone += TONE_MARKS[ch];
    } else {
      base += ch;
    }
  }
  return `${base.normalize('NFC')}|${tone}`;
}

export function canonicalToneKey(value: string): string {
  return normalizeVN(value)
    .toLowerCase()
    .split(' ')
    .map(syllableToneSignature)
    .join(' ');
}

/** Strict Vietnamese spelling check (case-insensitive, allows old/new tone placement equivalence). */
export function isVietnameseAnswerCorrect(input: string, target: string): boolean {
  const a = normalizeVN(input).toLowerCase();
  const b = normalizeVN(target).toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  return canonicalToneKey(a) === canonicalToneKey(b);
}

/** Returns true if base letters match (ignoring diacritics), useful for "almost right — check tones!" feedback. */
export function isOnlyDiacriticsWrong(input: string, target: string): boolean {
  const a = normalizeVN(input).toLowerCase();
  const b = normalizeVN(target).toLowerCase();
  if (!a || !b || isVietnameseAnswerCorrect(a, b)) return false;
  return stripDiacritics(a) === stripDiacritics(b);
}

/** Character-by-character feedback highlighting exact, wrong-diacritic, wrong-letter, missing, or extra chars. */
export function computeAnswerDiff(input: string, target: string): DiffSegment[] {
  const a = Array.from(normalizeVN(input).toLowerCase());
  const b = Array.from(normalizeVN(target).toLowerCase());
  const maxLen = Math.max(a.length, b.length);
  const segments: DiffSegment[] = [];

  for (let idx = 0; idx < maxLen; idx++) {
    const chIn = a[idx];
    const chTarget = b[idx];
    if (chIn !== undefined && chTarget !== undefined) {
      if (chIn === chTarget) {
        segments.push({ char: chTarget, status: 'correct' });
      } else if (stripDiacritics(chIn) === stripDiacritics(chTarget)) {
        segments.push({ char: chIn, status: 'accent' });
      } else {
        segments.push({ char: chIn, status: 'wrong' });
      }
    } else if (chTarget !== undefined) {
      segments.push({ char: chTarget, status: 'missing' });
    } else if (chIn !== undefined) {
      segments.push({ char: chIn, status: 'extra' });
    }
  }
  return segments;
}

/** Mask the target word inside an example sentence (preserving surrounding punctuation). */
export function maskWordInSentence(
  sentence: string,
  targetWord: string,
): { before: string; after: string; match: string } | null {
  const normSent = sentence.normalize('NFC');
  const normWord = targetWord.normalize('NFC').trim();
  const escaped = normWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu');
  const match = regex.exec(normSent);
  if (!match) return null;
  return {
    before: normSent.slice(0, match.index),
    after: normSent.slice(match.index + match[0].length),
    match: match[0],
  };
}

/** Vietnamese diacritic quick-insert groups for mobile keyboards without VN IME. */
export const VN_CHAR_GROUPS: Array<{ label: string; chars: string[] }> = [
  { label: 'a', chars: ['à', 'á', 'ả', 'ã', 'ạ'] },
  { label: 'ă', chars: ['ă', 'ằ', 'ắ', 'ẳ', 'ẵ', 'ặ'] },
  { label: 'â', chars: ['â', 'ầ', 'ấ', 'ẩ', 'ẫ', 'ậ'] },
  { label: 'e', chars: ['è', 'é', 'ẻ', 'ẽ', 'ẹ'] },
  { label: 'ê', chars: ['ê', 'ề', 'ế', 'ể', 'ễ', 'ệ'] },
  { label: 'i', chars: ['ì', 'í', 'ỉ', 'ĩ', 'ị'] },
  { label: 'o', chars: ['ò', 'ó', 'ỏ', 'õ', 'ọ'] },
  { label: 'ô', chars: ['ô', 'ồ', 'ố', 'ổ', 'ỗ', 'ộ'] },
  { label: 'ơ', chars: ['ơ', 'ờ', 'ớ', 'ở', 'ỡ', 'ợ'] },
  { label: 'u', chars: ['ù', 'ú', 'ủ', 'ũ', 'ụ'] },
  { label: 'ư', chars: ['ư', 'ừ', 'ứ', 'ử', 'ữ', 'ự'] },
  { label: 'y', chars: ['ỳ', 'ý', 'ỷ', 'ỹ', 'ỵ'] },
  { label: 'đ', chars: ['đ'] },
];

/**
 * Lightweight optional Telex transformer for typing Vietnamese on standard English keyboards.
 * Converts last typed key sequence in the current word segment.
 */
const TELEX_DOUBLE: Record<string, string> = {
  aa: 'â',
  aw: 'ă',
  ee: 'ê',
  oo: 'ô',
  ow: 'ơ',
  uw: 'ư',
  dd: 'đ',
};

const TELEX_TONE_KEY: Record<string, string> = {
  f: '\u0300', // huyền
  s: '\u0301', // sắc
  r: '\u0309', // hỏi
  x: '\u0303', // ngã
  j: '\u0323', // nặng
  z: '', // remove tone
};

const VIET_VOWELS = new Set(['a', 'ă', 'â', 'e', 'ê', 'i', 'o', 'ô', 'ơ', 'u', 'ư', 'y']);

function applyToneToSyllable(syllable: string, mark: string): string {
  // Remove existing tone marks
  const stripped = syllable
    .normalize('NFD')
    .replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '')
    .normalize('NFC');
  if (!mark) return stripped;

  const chars = Array.from(stripped);
  const vowelIndices: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    if (VIET_VOWELS.has(chars[i].toLowerCase())) {
      vowelIndices.push(i);
    }
  }
  if (vowelIndices.length === 0) return syllable;

  // Prefer vowel with circumflex/breve/horn
  let targetIdx = vowelIndices[0];
  const specialIdx = vowelIndices.find((idx) => /[ăâêôơư]/i.test(chars[idx]));
  if (specialIdx !== undefined) {
    targetIdx = specialIdx;
  } else if (vowelIndices.length === 2) {
    // New-style placement for oa/oe/uy; otherwise first vowel
    const pair = (chars[vowelIndices[0]] + chars[vowelIndices[1]]).toLowerCase();
    const afterVowel = chars[vowelIndices[1] + 1];
    if (pair === 'oa' || pair === 'oe' || pair === 'uy' || afterVowel) {
      targetIdx = vowelIndices[1];
    } else {
      targetIdx = vowelIndices[0];
    }
  } else if (vowelIndices.length >= 3) {
    targetIdx = vowelIndices[1];
  }

  chars[targetIdx] = (chars[targetIdx] + mark).normalize('NFC');
  return chars.join('');
}

export function applyTelexInput(prevValue: string, nextValue: string): string {
  // Only transform when user appended 1 character at the end
  if (nextValue.length !== prevValue.length + 1 || !nextValue.startsWith(prevValue)) {
    return nextValue;
  }
  const ch = nextValue[nextValue.length - 1].toLowerCase();
  const baseText = prevValue;

  // Check vowel / d digraphs (aa, aw, ee, oo, ow, uw, dd)
  if (baseText.length >= 1) {
    const lastCh = baseText[baseText.length - 1];
    const lastBase = stripDiacritics(lastCh);
    const pair = lastBase + ch;
    if (pair in TELEX_DOUBLE && (ch === 'w' || ch === lastBase)) {
      const replacement = TELEX_DOUBLE[pair];
      // Preserve tone mark if the previous vowel had one
      const prevNfd = lastCh.normalize('NFD');
      const existingTone = prevNfd.match(/[\u0300\u0301\u0303\u0309\u0323]/)?.[0] ?? '';
      const isUpper = lastCh === lastCh.toUpperCase() && lastCh !== lastCh.toLowerCase();
      let merged = (isUpper ? replacement.toUpperCase() : replacement) + existingTone;
      merged = merged.normalize('NFC');
      return baseText.slice(0, -1) + merged;
    }
  }

  // Handle tone keys (f, s, r, x, j, z) on the current syllable
  if (ch in TELEX_TONE_KEY) {
    const lastSpace = baseText.lastIndexOf(' ');
    const prefix = baseText.slice(0, lastSpace + 1);
    const syl = baseText.slice(lastSpace + 1);
    if (syl.length > 0 && Array.from(syl).some((c) => VIET_VOWELS.has(stripDiacritics(c)))) {
      // Avoid converting English-looking standalone 'z' when no tone exists
      if (ch === 'z' && !/[\u0300\u0301\u0303\u0309\u0323]/.test(syl.normalize('NFD'))) {
        return nextValue;
      }
      const transformed = applyToneToSyllable(syl, TELEX_TONE_KEY[ch]);
      if (transformed !== syl) {
        return prefix + transformed;
      }
    }
  }

  return nextValue;
}

/** Generate tone variants of a single Vietnamese syllable for Level 2 syllable-picker exercises. */
const TONE_LIST = ['', '\u0300', '\u0301', '\u0309', '\u0303', '\u0323'];

export function generateSyllableVariants(syllable: string, count = 4): string[] {
  const norm = normalizeVN(syllable).toLowerCase();
  const variants = new Set<string>([norm]);
  for (const mark of TONE_LIST) {
    const v = applyToneToSyllable(norm, mark);
    variants.add(v);
  }
  const others = Array.from(variants).filter((v) => v !== norm);
  // Shuffle deterministically-ish with Math.random for gameplay
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const chosen = [norm, ...others.slice(0, count - 1)];
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
  }
  return chosen;
}

/** Speak Vietnamese word or sentence using Web Speech API (if supported on device). */
export function speakVietnamese(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'vi-VN';
    utter.rate = 0.88;
    const voices = window.speechSynthesis.getVoices();
    const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
    if (viVoice) utter.voice = viVoice;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

/** Trigger subtle mobile haptic feedback if enabled & supported. */
export function triggerHaptic(kind: 'ok' | 'bad' | 'tap', enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    if (kind === 'ok') navigator.vibrate(18);
    else if (kind === 'bad') navigator.vibrate([28, 35, 28]);
    else navigator.vibrate(8);
  } catch {
    // Ignore unsupported platforms
  }
}
