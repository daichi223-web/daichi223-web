import { STORAGE_KEYS } from './storageKeys';
import { isGuest } from './guest';
import { DAILY_MIN, type PastBond } from './teacherBondDays';

/**
 * 先生との親しさ（口調の7段）を数える（2026-12-15 先生の指示「使っているとだんだん口調が変わってくるように」「最初は敬語でよそよそしく」。
 * 設計 docs/teacher-tone-design.md）。台詞は teacherTone.ts。
 * - 1日10問以上答えた日を、その先生の1日と数える。先生ごとに別。減らない。問題数（total）も残す（数え方を変えられるように）。
 * - 段は「きのうまでの日数」で決める。その日のうちは変わらず、次の日に上がる（クイズの途中で口調が変わらない）。
 * - 端末に置く。これまでの分は、サーバーの学習の記録から1回だけ取り込む（applyPastBonds。ユーザー指示「前から使っている端末も、
 *   やった分にあわせて」。取りに行くのは ranking.ts の syncPastBonds）。取り込めるまでは、前から使っている端末の今の先生だけ段4（今までの口調）。
 * learningEvents.ts から呼ぶので、台詞のデータ（teachers.ts ほか）を import しない。
 */
/** 段2〜7に上がる日数（2026-12-22 ユーザー指示「口調の変化の日数を半分にして」で [0,3,7,14,25,40,60] を半分・切り上げに） */
export const STAGE_DAYS = [0, 2, 4, 7, 13, 20, 30] as const;
/** 今までの口調の段。数えられないとき（端末に書けない等）もこれ */
export const USUAL_STAGE = 4;
export { DAILY_MIN };

/** d＝数えた日数（今日の分も含む）／last・n＝最後に答えた日とその日の問題数／total＝問題数の合計／up＝一言を言い終えた段 */
type Bond = { d: number; last: string; n: number; total: number; up: number };
type Store = Record<string, Bond>;
/** 取り込みが済んだ印（先生の id と重ならない鍵） */
const PAST_DONE = '_past';

// 学習すると中身が残る鍵。どれかがあれば「前から使っている端末」
const USED_KEYS = [STORAGE_KEYS.quizTypeCorrect, STORAGE_KEYS.yomiProgress, STORAGE_KEYS.dojoLastTopic, STORAGE_KEYS.streakDays];

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const bondOf = (v: unknown): Bond => {
  const b = (v && typeof v === 'object' ? v : {}) as Partial<Bond>;
  return { d: num(b.d), last: typeof b.last === 'string' ? b.last : '', n: num(b.n), total: num(b.total), up: num(b.up) };
};

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// 選んでいる先生（chatTeacher.ts と同じ鍵と既定。軽くするため検証はしない）
export const chosenTeacher = (): string => localStorage.getItem(STORAGE_KEYS.chatTeacher) ?? (isGuest() ? 'michizane' : 'sei');

function readStore(): Store {
  const raw = localStorage.getItem(STORAGE_KEYS.teacherBond);
  if (raw != null) {
    try {
      const v: unknown = JSON.parse(raw);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v as Store;
    } catch {
      /* 壊れていたら作り直す */
    }
  }
  const used = raw != null || USED_KEYS.some((k) => localStorage.getItem(k) != null);
  const store: Store = used
    ? { [chosenTeacher()]: { d: STAGE_DAYS[USUAL_STAGE - 1], last: '', n: 0, total: 0, up: USUAL_STAGE } }
    : {};
  localStorage.setItem(STORAGE_KEYS.teacherBond, JSON.stringify(store));
  return store;
}

/** 起動時に1回（main.tsx）。新しい端末か前から使っている端末かを、学習を始める前に決める */
export function initTeacherBond(): void {
  try {
    readStore();
  } catch {
    /* 端末に書けないときは今までの口調のまま */
  }
}

export function stageOfDays(days: number): number {
  return STAGE_DAYS.filter((d) => d <= days).length;
}

/** その先生の今日の段（1〜7） */
export function bondStage(teacher: string, now: Date = new Date()): number {
  try {
    const b = bondOf(readStore()[teacher]);
    return stageOfDays(b.last === dayKey(now) && b.n >= DAILY_MIN ? b.d - 1 : b.d);
  } catch {
    return USUAL_STAGE;
  }
}

/** 1問答えた。teacher を渡さなければ、選んでいる先生 */
export function noteBondAnswer(teacher?: string, now: Date = new Date()): void {
  try {
    const store = readStore();
    const id = teacher ?? chosenTeacher();
    const b = bondOf(store[id]);
    const today = dayKey(now);
    b.n = b.last === today ? b.n + 1 : 1;
    b.last = today;
    b.total += 1;
    if (b.n === DAILY_MIN) b.d += 1;
    localStorage.setItem(STORAGE_KEYS.teacherBond, JSON.stringify({ ...store, [id]: b }));
  } catch {
    /* 数えられなくても学習は止めない */
  }
}

/** これまでの分の取り込みがまだか */
export function pastBondsPending(): boolean {
  try {
    return !(PAST_DONE in readStore());
  } catch {
    return false;
  }
}

/**
 * これまでの分を入れる（端末ごとに1回）。仮の段4を、実際の日数に置き換える。
 * 今日の分は、端末とサーバーの多い方。すでに会っている先生は、段の一言を言い直さない。
 */
export function applyPastBonds(past: Record<string, PastBond>, now: Date = new Date()): void {
  try {
    const store = readStore();
    if (PAST_DONE in store) return;
    const today = dayKey(now);
    const next: Record<string, Bond | number> = { [PAST_DONE]: 1 };
    for (const id of new Set([...Object.keys(store), ...Object.keys(past)])) {
      const b = bondOf(store[id]);
      const p = past[id] ?? { d: 0, today: 0, total: 0 };
      const n = Math.max(b.last === today ? b.n : 0, p.today);
      const d = num(p.d) + (n >= DAILY_MIN ? 1 : 0);
      next[id] = { d, last: n > 0 ? today : '', n, total: Math.max(b.total, num(p.total)), up: p.total > 0 ? stageOfDays(num(p.d)) : b.up >= USUAL_STAGE ? 0 : b.up };
    }
    localStorage.setItem(STORAGE_KEYS.teacherBond, JSON.stringify(next));
  } catch {
    /* 次に開いたときにやり直す */
  }
}

/** お試しの端末はサーバーに記録が無いので、端末に残る連続学習日数のいちばん長い所を日数にする */
export function applyPastBondsFromDevice(): void {
  try {
    const d = num(Number(localStorage.getItem(STORAGE_KEYS.streakLongest)));
    applyPastBonds(d > 0 ? { [chosenTeacher()]: { d, today: 0, total: d } } : {});
  } catch {
    /* noop */
  }
}

/** まだ一言を言っていない段なら true（段1は初めて会ったとき） */
export function stageIsNew(teacher: string, stage: number): boolean {
  try {
    return bondOf(readStore()[teacher]).up < stage;
  } catch {
    return false;
  }
}

export function markStageSaid(teacher: string, stage: number): void {
  try {
    const store = readStore();
    const b = bondOf(store[teacher]);
    if (b.up >= stage) return;
    localStorage.setItem(STORAGE_KEYS.teacherBond, JSON.stringify({ ...store, [teacher]: { ...b, up: stage } }));
  } catch {
    /* noop */
  }
}
