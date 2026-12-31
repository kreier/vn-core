export interface RankInfo {
  level: number;
  title: string;
  titleVi: string;
  currentXp: number;
  nextLevelXp: number;
  progress: number; // 0..1
}

const RANK_TITLES: Array<[string, string]> = [
  ['Beginner', 'Người mới'],
  ['Starter', 'Khởi đầu'],
  ['Learner', 'Học viên'],
  ['Explorer', 'Khám phá'],
  ['Builder', 'Xây nền'],
  ['Speaker', 'Luyện nói'],
  ['Reader', 'Đọc hiểu'],
  ['Conversational', 'Giao tiếp'],
  ['Confident', 'Tự tin'],
  ['Proficient', 'Thành thạo'],
  ['Advanced', 'Nâng cao'],
  ['Master', 'Bậc thầy'],
];

/** Cumulative XP required to reach a given level (gentle curve for early wins). */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.round(80 * Math.pow(level - 1, 1.55));
}

export function computeRank(xp: number): RankInfo {
  let level = 1;
  while (level < 50 && xp >= xpForLevel(level + 1)) {
    level++;
  }
  const floorXp = xpForLevel(level);
  const ceilXp = xpForLevel(level + 1);
  const span = Math.max(1, ceilXp - floorXp);
  const [title, titleVi] = RANK_TITLES[Math.min(level - 1, RANK_TITLES.length - 1)];
  return {
    level,
    title,
    titleVi,
    currentXp: xp - floorXp,
    nextLevelXp: span,
    progress: Math.min(1, Math.max(0, (xp - floorXp) / span)),
  };
}

export function formatPos(pos: string): string {
  switch (pos) {
    case 'n':
      return 'noun';
    case 'v':
      return 'verb';
    case 'adj':
      return 'adj';
    case 'adv':
      return 'adv';
    case 'pron':
      return 'pronoun';
    case 'prep':
      return 'prep';
    case 'conj':
      return 'conj';
    case 'det':
      return 'det';
    case 'part':
      return 'particle';
    case 'num':
      return 'number';
    case 'intj':
      return 'interj';
    case 'clf':
      return 'classifier';
    case 'prov':
      return 'proverb';
    default:
      return pos;
  }
}

export const TIER_INFO: Record<number, { label: string; short: string; range: string; total: number }> = {
  0: { label: 'All 5,000', short: 'All', range: '1–5,000', total: 5000 },
  1: { label: 'Core Essentials', short: 'Top 500', range: '1–500', total: 500 },
  2: { label: 'Everyday Fluency', short: '501–1.5k', range: '501–1,500', total: 1000 },
  3: { label: 'Broad Vocabulary', short: '1.5k–3k', range: '1,501–3,000', total: 1500 },
  4: { label: 'Advanced Mastery', short: '3k–5k', range: '3,001–5,000', total: 2000 },
};

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const da = Date.UTC(ay, am - 1, ad);
  const db = Date.UTC(by, bm - 1, bd);
  return Math.round((db - da) / 86_400_000);
}

export function getLastNDays(n: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    out.push(todayKey(d));
  }
  return out;
}

export function shortDayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { weekday: 'narrow' });
}
