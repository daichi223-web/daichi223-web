// src/lib/shugyo.ts
//
// 修行の道（2026-12-09 ユーザー指示「出家したらランキングには参加しないで僧侶として出世？身分が上がっていく」
// 「僧侶の身分を調べて」「修行という位置づけに」）。
// ランキングで「出家」した人は、順位表に並ばず、自分だけの修行の段が上がっていく。
// 上がり方は位階と同じ点数（330語の★の合計）を使い、新しく数えるものは足さない。還俗すれば同じ点数の位階に戻る。
//
// 段の名前と並び（2026-12-17 見直し。ユーザー指示「出家の段も作りこみたい。寺に住める。住職になれるように」→ 調べ直して承認）。
// 根拠は kokugo-vault の下書き「奈良・平安の寺の仕組みと僧の身分」（00-inbox/_解説下書き/古典常識/）。要所：
//   * 得度（度縁を受けて沙弥）→ 戒壇で受戒（『日本三代実録』元慶6年6月3日条の遍照の起請が引く貞観7年の格）
//   * 伝灯の僧位 入位・住位・満位・法師位・大法師位（承和4年の僧綱牒＝佐藤真海 2024『山形大学歴史・地理・人類学論集』25 が引く。
//     和田英松『新訂 官職要解』）。前の版は入位が抜けていた
//   * 三綱（上座・寺主・都維那）は寺の中の役。「凡諸寺以別当為長官、以三綱為任用」（元慶6年の起請）
//   * 南都三会の講師を終えた僧（已講）が僧綱に任じられた（839年の制。世界大百科事典「維摩会」）。已講・内供・阿闍梨＝有職
//   * 僧綱は下から 権律師→律師→権少僧都→少僧都→権大僧都→大僧都→権僧正→僧正→大僧正（「少僧都」と書く）。
//     864年に法橋＝律師・法眼＝僧都・法印＝僧正の階（『日本三代実録』貞観6年2月16日条。Wikisource で確認）
//   * 寺の長は寺ごとに別当（東大寺・興福寺など）・長者（東寺）・座主（延暦寺）。僧綱の僧が兼ねることが多かった。
//     「住職」は禅宗の住持職の略で、寺の長の意の用例は江戸時代（辞典）なので、画面では寺ごとの名に「今で言う住職」と添える
// 16段に収めるため権少僧都・権大僧都・権僧正・大僧正は外した。僧位（位）と僧綱・寺の役（役目）は本当は別の軸で、
// 三綱を7段目・寺の長を最後に置くのはゲームの都合（画面の下の注にも書く）。
import { useEffect, useState } from 'react';
import { STAGE_MIN_SCORE } from './nobleData';
import { STORAGE_KEYS } from './storageKeys';

export type ShugyoStep = {
  n: number;
  name: string;
  /** まとまり（画面の見出し） */
  group: '出家' | '僧位' | '寺の役' | '法会' | '僧綱' | '寺の長';
  note: string;
  minScore: number;
};

// 位階の段の点数から16段ぶんを選ぶ（はじめは細かく、上ほど間をあける）
const PICK = [0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15, 16, 17, 18, 20] as const;

const RAW: Omit<ShugyoStep, 'n' | 'minScore'>[] = [
  { name: '得度（沙弥）', group: '出家', note: '髪をそって得度し、沙弥となる。国の許し（度縁）を受ける。修行の始まり。' },
  { name: '受戒（比丘）', group: '出家', note: '戒壇（東大寺など）で戒を受け、正式な僧（比丘）となる。' },
  { name: '伝灯入位', group: '僧位', note: '僧に与えられる位（伝灯）のいちばん下。' },
  { name: '伝灯住位', group: '僧位', note: '伝灯の位の二つ目。' },
  { name: '伝灯満位', group: '僧位', note: '伝灯の位の三つ目。' },
  { name: '伝灯法師位', group: '僧位', note: '伝灯の位の四つ目。' },
  { name: '三綱（都維那・寺主・上座）', group: '寺の役', note: '寺の中の三つの役。都維那は僧の作法と日々の事務、寺主は建物の造営と管理、上座は寺を代表する。' },
  { name: '伝灯大法師位', group: '僧位', note: '伝灯の位のいちばん上。' },
  { name: '三会の講師', group: '法会', note: '南都の三会（興福寺の維摩会・宮中の御斎会・薬師寺の最勝会）で講師を務める。' },
  { name: '已講（有職）', group: '法会', note: '三会の講師を終えた僧。内供・阿闍梨とあわせて有職と呼ばれ、僧綱に次ぐ地位。' },
  { name: '権律師（法橋）', group: '僧綱', note: '僧を取りまとめる僧綱の入口。律師には法橋上人位が当てられた。' },
  { name: '律師', group: '僧綱', note: '権律師の一つ上。' },
  { name: '少僧都（法眼）', group: '僧綱', note: '僧都には法眼和上位が当てられた。' },
  { name: '大僧都', group: '僧綱', note: '僧都のいちばん上。' },
  { name: '僧正（法印）', group: '僧綱', note: '僧綱の上の位。僧正には法印大和尚位が当てられた。' },
  { name: '寺の長', group: '寺の長', note: '寺の長官。東大寺・興福寺などでは別当、東寺では長者、延暦寺では座主と呼ぶ。今で言う住職。' },
];

export const SHUGYO_STEPS: readonly ShugyoStep[] = RAW.map((s, i) => ({ ...s, n: i + 1, minScore: STAGE_MIN_SCORE[PICK[i]] }));

export const SHUGYO_GROUP_LABEL: Record<ShugyoStep['group'], string> = {
  出家: '出家・受戒',
  僧位: '僧の位（伝灯）',
  寺の役: '寺の役（三綱）',
  法会: '法会の講師',
  僧綱: '僧綱（律師・僧都・僧正）',
  寺の長: '寺の長（今で言う住職）',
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
