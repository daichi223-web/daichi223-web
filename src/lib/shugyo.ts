// src/lib/shugyo.ts
//
// 修行の道（2026-12-09 ユーザー指示「出家したらランキングには参加しないで僧侶として出世？身分が上がっていく」
// 「僧侶の身分を調べて」「修行という位置づけに」）。
// ランキングで「出家」した人は、順位表に並ばず、自分だけの修行の段が上がっていく。
// 上がり方は位階と同じ点数（330語の★の合計）を使い、新しく数えるものは足さない。還俗すれば同じ点数の位階に戻る。
//
// 段は Web で照合できたものだけ（2026-12-09）。照合できなかった阿闍梨・内供奉十禅師・已講は入れていない。
//   * 得度して沙弥、戒壇で受戒して正式な僧（戒壇 — Wikipedia ja「戒壇」ほか）
//   * 伝灯の僧位 住位・満位・法師位・大法師位（東寺の僧綱牒の並び。専修大学 tou-donjou-6.pdf）
//   * 南都の三会（維摩会・御斎会・最勝会）の講師を歴任した僧が僧綱に補任（広島大学リポジトリ 42811）
//   * 僧綱 = 僧正（大僧正・僧正・権僧正）・僧都（大僧都・権大僧都・小僧都・権小僧都）・律師（Wikipedia en "Sōkan"）
//   * 864年から 法印・法眼・法橋 を僧正・僧都・律師に当てた（JAANUS「僧位」）。
//     貞観6年に常暁らが初めて「法橋上人位権律師」（大正大学 常暁の入唐求法）、「権僧正法印大和尚位」遍照（日本三代実録）
import { useEffect, useState } from 'react';
import { STAGE_MIN_SCORE } from './nobleData';
import { STORAGE_KEYS } from './storageKeys';

export type ShugyoStep = {
  n: number;
  name: string;
  /** まとまり（画面の見出し） */
  group: '出家' | '僧位' | '法会' | '僧綱';
  note: string;
  minScore: number;
};

// 位階の段の点数から16段ぶんを選ぶ（はじめは細かく、上ほど間をあける）
const PICK = [0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15, 16, 17, 18, 20] as const;

const RAW: Omit<ShugyoStep, 'n' | 'minScore'>[] = [
  { name: '得度（沙弥）', group: '出家', note: '出家して得度し、沙弥となる。修行の始まり。' },
  { name: '受戒', group: '出家', note: '戒壇で戒を受け、正式な僧となる。' },
  { name: '伝灯住位', group: '僧位', note: '僧に与えられる位（伝灯）のはじめ。' },
  { name: '伝灯満位', group: '僧位', note: '伝灯の位の二つ目。' },
  { name: '伝灯法師位', group: '僧位', note: '伝灯の位の三つ目。' },
  { name: '伝灯大法師位', group: '僧位', note: '伝灯の位のいちばん上。' },
  { name: '三会の講師', group: '法会', note: '南都の三会（興福寺の維摩会・宮中の御斎会・薬師寺の最勝会）で講師を務める。これを経た僧が僧綱に任じられた。' },
  { name: '権律師（法橋）', group: '僧綱', note: '僧を取りまとめる僧綱の入口。律師には法橋上人位が当てられた。' },
  { name: '律師', group: '僧綱', note: '僧綱のいちばん下の位。' },
  { name: '権小僧都（法眼）', group: '僧綱', note: '僧都には法眼が当てられた。' },
  { name: '小僧都', group: '僧綱', note: '僧綱の中ほどの位。' },
  { name: '権大僧都', group: '僧綱', note: '大僧都に次ぐ位。' },
  { name: '大僧都', group: '僧綱', note: '僧都のいちばん上。' },
  { name: '権僧正（法印）', group: '僧綱', note: '僧正には法印大和尚位が当てられた。' },
  { name: '僧正', group: '僧綱', note: '僧綱の上の位。' },
  { name: '大僧正', group: '僧綱', note: '僧綱のいちばん上。' },
];

export const SHUGYO_STEPS: readonly ShugyoStep[] = RAW.map((s, i) => ({ ...s, n: i + 1, minScore: STAGE_MIN_SCORE[PICK[i]] }));

export const SHUGYO_GROUP_LABEL: Record<ShugyoStep['group'], string> = {
  出家: '出家・受戒',
  僧位: '僧の位（伝灯）',
  法会: '法会の講師',
  僧綱: '僧綱（律師・僧都・僧正）',
};

/** 点数 → 今の段 */
export function shugyoStepOf(score: number): ShugyoStep {
  let best = SHUGYO_STEPS[0];
  for (const s of SHUGYO_STEPS) if (score >= s.minScore) best = s;
  return best;
}

/** 次の段と、あと何点（いちばん上なら null） */
export function nextShugyo(score: number): { step: ShugyoStep; need: number } | null {
  const next = SHUGYO_STEPS.find((s) => s.minScore > score);
  return next ? { step: next, need: next.minScore - score } : null;
}

/** 次の段までの進み（0〜100。いちばん上なら 100） */
export function shugyoProgress(score: number): { step: ShugyoStep; next: ShugyoStep | null; need: number; progress: number } {
  const step = shugyoStepOf(score);
  const nx = nextShugyo(score);
  if (!nx) return { step, next: null, need: 0, progress: 100 };
  const span = nx.step.minScore - step.minScore;
  return { step, next: nx.step, need: nx.need, progress: Math.max(0, Math.min(100, Math.floor(((score - step.minScore) / span) * 100))) };
}

// ---- 出家しているか（この端末に覚える。ランキングの画面が板を読んだとき・出家／還俗のときに書く） ----
const SHUKKE_EVENT = 'kobun:shukke';

export function readShukke(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.rankingShukke) === '1';
  } catch {
    return false;
  }
}

export function writeShukke(on: boolean): void {
  try {
    if (on === readShukke()) return;
    if (on) localStorage.setItem(STORAGE_KEYS.rankingShukke, '1');
    else localStorage.removeItem(STORAGE_KEYS.rankingShukke);
    window.dispatchEvent(new Event(SHUKKE_EVENT));
  } catch {
    // 覚えられなくても画面は動く
  }
}

/** 出家しているか（ほかのタブ・画面で変わったら追いかける） */
export function useShukke(): boolean {
  const [on, setOn] = useState(readShukke);
  useEffect(() => {
    const f = () => setOn(readShukke());
    window.addEventListener(SHUKKE_EVENT, f);
    window.addEventListener('storage', f);
    return () => {
      window.removeEventListener(SHUKKE_EVENT, f);
      window.removeEventListener('storage', f);
    };
  }, []);
  return on;
}
