/**
 * 週のボーナス得点（2026-12-26 ユーザー指示「週に250、500、1000、1500、2000、2500でボーナス得点」・点数は同日「半分」）。
 * 1日にたくさん解く人の分も、位階の点数に入れる。1週（月曜0時から。JST）の正解数で決まり、位階の点数に足す（満点3960は変えない）。
 * 点数の表は rankingRules.ts の WEEK_BONUS、週ごとの正解数はホームの集計（api/ranking の summary）が数える。
 * 端末には、終わった週の合計（closed）と今週の分（week）を覚え、次からは from の週より後だけを数えてもらう。
 */
import { useSyncExternalStore } from 'react';
import { RANK_SCORE_MAX } from './rankingRules';
import { STORAGE_KEYS } from './storageKeys';

/** from＝まだ終わっていない（いまの）週の月曜0時（ISO） */
export type WeekBonusState = { from: string; closed: number; week: number };
/** サーバーの返事。from＝数え始めた週・next＝いまの週・closed＝from から先週までの合計・week＝今週の分 */
export type WeekBonusReply = { from: string; next: string; closed: number; week: number };

const EVENT = 'kobun:weekBonus';
const isPoint = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export function readWeekBonusState(): WeekBonusState | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEYS.nobleWeekBonus) ?? 'null') as WeekBonusState | null;
    return v && typeof v.from === 'string' && isPoint(v.closed) && isPoint(v.week) ? v : null;
  } catch {
    return null;
  }
}

/** 覚えている分に返事を足す。頼んだ続き（from）と違う返事は、二重に足さないように捨てる */
export function mergeWeekBonus(saved: WeekBonusState | null, asked: string | null, r: WeekBonusReply): WeekBonusState | null {
  if (!isPoint(r.closed) || !isPoint(r.week) || typeof r.from !== 'string' || typeof r.next !== 'string') return saved;
  if ((saved?.from ?? null) !== asked) return saved; // 待っているあいだに、ほかの返事が先に入った
  if (saved && r.from !== saved.from) return { from: r.next, closed: r.closed, week: r.week }; // 続きの週が通らず、はじめから数え直した返事
  return { from: r.next, closed: (saved?.closed ?? 0) + r.closed, week: r.week };
}

export function saveWeekBonus(asked: string | null, r: WeekBonusReply | null | undefined): void {
  if (!r) return;
  try {
    const next = mergeWeekBonus(readWeekBonusState(), asked, r);
    if (!next) return;
    localStorage.setItem(STORAGE_KEYS.nobleWeekBonus, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // 覚えられなくても画面は動く
  }
}

/** これまでのボーナスの合計 */
export function readWeekBonus(): number {
  const s = readWeekBonusState();
  return s ? s.closed + s.week : 0;
}

/** ★の合計にボーナスを足した、位階の点数 */
export const withWeekBonus = (stars: number, bonus: number): number => Math.min(RANK_SCORE_MAX, stars + bonus);

const watch = (f: () => void) => {
  window.addEventListener(EVENT, f);
  window.addEventListener('storage', f);
  return () => {
    window.removeEventListener(EVENT, f);
    window.removeEventListener('storage', f);
  };
};
/** これまでのボーナスの合計（集計が届いたら追いかける） */
export const useWeekBonus = (): number => useSyncExternalStore(watch, readWeekBonus, () => 0);
