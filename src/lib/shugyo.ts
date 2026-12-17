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
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { SHUGYO_MIN_SCORE, shugyoStageN } from './nobleData';
import { STORAGE_KEYS } from './storageKeys';
import {
  GYO, GYO_EVENT, adoptSaved, emptyGyo, gyoView, parseGyo, readGyo, readGyoRaw, writeGyo,
  type GyoKind, type GyoSaved, type GyoState,
} from './gyo';

/** 墨染めの色（出家した人の画面と都の地図で共通） */
export const SUMI = '#5b4a6b';

export type ShugyoStep = {
  n: number;
  name: string;
  /** まとまり（画面の見出し） */
  group: '出家' | '僧位' | '寺の役' | '法会' | '僧綱' | '寺の長';
  note: string;
  minScore: number;
};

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

export const SHUGYO_STEPS: readonly ShugyoStep[] = RAW.map((s, i) => ({ ...s, n: i + 1, minScore: SHUGYO_MIN_SCORE[i] }));

export const SHUGYO_GROUP_LABEL: Record<ShugyoStep['group'], string> = {
  出家: '出家・受戒',
  僧位: '僧の位（伝灯）',
  寺の役: '寺の役（三綱）',
  法会: '法会の講師',
  僧綱: '僧綱（律師・僧都・僧正）',
  寺の長: '寺の長（今で言う住職）',
};

/**
 * 点数と、やり遂げた修行の数 → 今の段（2026-12-17 ユーザー指示「修行をしないと昇級できない仕組みを」。gyo.ts）。
 * 段 = min(点数で届く段, やり遂げた修行の数 + 1)。done を省くと点数だけ（修行の記録が届いていない人の目安）
 */
export function shugyoStepOf(score: number, done = Infinity): ShugyoStep {
  return SHUGYO_STEPS[Math.min(shugyoStageN(score), done + 1) - 1];
}

/** 次の段と、あと何点・修行が要るか（いちばん上なら null） */
export function nextShugyo(score: number, done = Infinity): { step: ShugyoStep; need: number; needGyo: boolean } | null {
  const cur = shugyoStepOf(score, done);
  const next = SHUGYO_STEPS[cur.n];
  if (!next) return null;
  return { step: next, need: Math.max(0, next.minScore - score), needGyo: done < next.n - 1 };
}

/** サーバーの控えにある、やり遂げた修行の数（控えが無ければ Infinity＝点数だけで段を出す） */
export const savedDone = (g: GyoSaved | null | undefined): number =>
  g ? Object.values(g.done ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0) : Infinity;

/**
 * 教員の表の「いまの修行」（生徒の画面と同じ決まり）。
 * none＝選んでいない・wait＝次の段の修行はやり遂げて、点数だけが足りない・top＝いちばん上・unsent＝控えがまだ無い
 */
export function gyoNowOf(score: number, g: GyoSaved | null | undefined): GyoKind | 'none' | 'wait' | 'top' | 'unsent' {
  if (!g) return 'unsent';
  const next = nextShugyo(score, savedDone(g));
  return !next ? 'top' : !next.needGyo ? 'wait' : (g.cur ?? 'none');
}

/**
 * ホーム・学習履歴の小さい欄：今の段・次の段・そこまでの進み。
 * 点数が足りないあいだは点数の進み（pct と「あと need 点」）。点数が足りて修行だけが残れば、修行の進み（pct と gyoText）
 */
export function shugyoProgress(
  score: number,
  gyo: GyoState,
): { step: ShugyoStep; next: ShugyoStep | null; need: number; pct: number; gyoText: string | null } {
  const step = shugyoStepOf(score, gyo.done.length);
  const nx = nextShugyo(score, gyo.done.length);
  if (!nx) return { step, next: null, need: 0, pct: 100, gyoText: null };
  if (nx.need > 0) {
    const span = nx.step.minScore - step.minScore;
    return { step, next: nx.step, need: nx.need, pct: Math.max(0, Math.min(99, Math.floor(((score - step.minScore) / span) * 100))), gyoText: null };
  }
  const v = gyoView(gyo);
  return {
    step,
    next: nx.step,
    need: 0,
    pct: v ? Math.floor((v.n / v.goal) * 100) : 0,
    gyoText: gyo.cur && v ? `${GYO[gyo.cur.k].name} ${v.n}/${v.goal}` : '修行がまだ',
  };
}

/**
 * 画面に出す修行の記録。出家しているのに端末に記録が無いとき（この仕組みより前から出家していた人・新しい端末）は、
 * サーバーの控えが届くまでの仮の姿として、点数の段まで上がっているものを返す（覚えない・送らない。段が下がって見えないように）
 */
const gyoFor = (s: GyoState | null, shukke: boolean, score: number): GyoState =>
  s ?? { ...emptyGyo(), done: Array.from({ length: shukke ? shugyoStageN(score) - 1 : 0 }, () => ({ k: 'mae' as const, at: '' })) };

export const readGyoFor = (score: number): GyoState => gyoFor(readGyo(), readShukke(), score);

const GYO_WATCH = [GYO_EVENT, 'storage', 'focus'];
const watchGyo = (f: () => void) => {
  for (const n of GYO_WATCH) window.addEventListener(n, f);
  return () => {
    for (const n of GYO_WATCH) window.removeEventListener(n, f);
  };
};
/** 修行の記録（答えるたび・控えが届くたびに変わるので追いかける） */
export function useGyo(score: number): GyoState {
  const raw = useSyncExternalStore(watchGyo, readGyoRaw);
  const shukke = useShukke();
  return useMemo(() => gyoFor(parseGyo(raw), shukke, score), [raw, shukke, score]);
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

/** サーバーの返事に合わせる。saved＝サーバーに控えてある修行の進み（gyo.ts の mergeSaved） */
export function writeShukke(on: boolean, saved?: GyoSaved | null): void {
  try {
    if (on) adoptSaved(saved);
    if (on === readShukke()) return;
    if (on) localStorage.setItem(STORAGE_KEYS.rankingShukke, '1');
    else localStorage.removeItem(STORAGE_KEYS.rankingShukke);
    window.dispatchEvent(new Event(SHUKKE_EVENT));
  } catch {
    // 覚えられなくても画面は動く
  }
}

/** 「出家する」を押した人：修行を0から始める（前に出家していた記録があれば、その続きから） */
export function beginShugyo(): void {
  if (!readGyo()) writeGyo(emptyGyo());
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
