// ランキング（出世争い）の画面まわり（2026-12-09 ユーザー指示。設計 = docs/ranking-design.md、サーバ = api/ranking.ts、画面 = pages/RankingPage.tsx）。
//
// * API の呼び出し（板の読み出し・参加・設定の変更・進みの送信）
// * 純関数（各ボードの並べ替えと同順位、すぐ上・すぐ下、追い越しの検出、今週の除目、図の座標）
// * 端末の印（参加できなかった時刻・最後に送った進み・好敵手）は localStorage（storageKeys.ts に登録）
// * 参加は自動（2026-12-09 ユーザー指示「基本全員参加。匿名で。ニックネームを入れたら名前が変わる」）。
//   登録した生徒は、板を開いた・進みを送ったときにサーバーが行を作る。ニックネームが無い人は「匿名 N」で届く
// supabase と官職の表は使うときに読む（純関数のテストが接続設定なしで動くように・ホームの読み込みを重くしないように）。

import { readWeekBonusState, saveWeekBonus, type WeekBonusReply } from './weekBonus';
import { STORAGE_KEYS } from './storageKeys';
import { STAGES, effectiveStage, rankFullName, robeColorOf } from './nobleData';
import { readSugataChoice, writeSugata, type Sugata } from './sugata';
import { readPromotionHistory } from './promotionHistory';
import { weekStartJst } from './rankingRules';
import { KYOTO_STAGES, builtFromSeen, type KyotoTally } from './kyoto';
import { isGuest } from './guest';
import { readChatTeacher } from './chatTeacher';
import { applyPastBonds, applyPastBondsFromDevice, pastBondsPending } from './teacherBond';
import type { PastBond } from './teacherBondDays';
import { adoptSaved, readGyo, reportOf, savedKey, type GyoSaved } from './gyo';

import type { Badge, BadgeChip, BadgeKind } from './rankingBadges';
import type { FutatsunaChoice } from './rankingFutatsuna';
export { checkNickname, weekStartJst, NICKNAME_MAX } from './rankingRules';

/** 「今週」「累計」の一覧に出す上位の人数（2026-12-09 ユーザー指示「トップ50でいいかな」） */
export const BOARD_TOP = 50;
/** 出世争いの名簿に出す上位の人数（2026-12-09 ユーザー「30くらい？」） */
export const STAGE_LIST_TOP = 30;
/** 出世争いの図に線を引く上位の人数（多いと線と名前が重なって読めない。自分・すぐ上・すぐ下・好敵手は別に足す） */
export const CHART_TOP = 10;
/** 出世争いの名簿：自分より上の人数・下の人数（2026-12-09 ユーザー指示「自分の上位20人と下位10人。さらにその上に何人いるかは数字だけ」） */
export const STAGE_ABOVE = 20;
export const STAGE_BELOW = 10;
/** 出世争いの図に薄い線を引く、自分のすぐ上・すぐ下の人数（窓の中から。多いと線と名前が重なって読めない） */
export const CHART_NEAR_ABOVE = 8;
export const CHART_NEAR_BELOW = 4;

// ---- 型 ---------------------------------------------------------------------------

/** [段, 時刻（ISO）, そのとき名乗った官職] */
export type Promotion = [number, string, string];

export type RankPerson = {
  pid: string;
  nickname: string;
  stageN: number;
  score: number;
  post: string;
  week: number;
  /** 今月（1日0時 JST から）の正解数。古い API の返事には無いので 0 とみなす */
  month?: number;
  total: number;
  promotions: Promotion[];
  /** 位階の点数がまだ届いていない（アプリの新しい版をまだ開いていない）。届くまで無位・0点で並ぶ */
  unsynced?: boolean;
  /** 組・番号。先生の画面（viewer）の返事にだけある（2026-12-11 ユーザー指示「教員は何組何番かわかるようにして」） */
  cls?: number | null;
  num?: number | null;
  /** 名前の横に出す称号（lib/rankingBadges.ts。古い API の返事・持っていない人には無い） */
  badge?: BadgeChip | null;
  /** 名前の下に出す二つ名（lib/rankingFutatsuna.ts。選んでいない人には無い） */
  futatsuna?: string | null;
};

/** 先生の画面に出す「1組12番」（組・番号が無ければ空） */
export function classNumberLabel(p: { cls?: number | null; num?: number | null }): string {
  return `${p.cls != null ? `${p.cls}組` : ''}${p.num != null ? `${p.num}番` : ''}`;
}

/** named = 自分でニックネームを入れた（false なら nickname は「匿名 N」） */
export type RankMe = RankPerson & {
  named: boolean;
  /** false＝出家している（本人だけが変えられる。先生の非表示とは別） */
  visible: boolean;
  hiddenByTeacher: boolean;
  /** 先生がニックネームを外し、まだ入れ直していない（いまは「匿名 N」で出ている） */
  nicknameReset?: boolean;
  /** 出家している人だけ：サーバーに控えてある修行の進み（lib/gyo.ts の mergeSaved） */
  shugyo?: GyoSaved | null;
  /** 持っている称号と、選んだもの（null＝おまかせ、'none'＝付けない） */
  badges?: Badge[];
  badgeChoice?: string | null;
  /** 選んだ二つ名（前の言葉・後ろの言葉の id。選んでいなければ null） */
  futatsunaChoice?: FutatsunaChoice | null;
};

/** 週間・月間の上位10人の記録（start＝期間の始まりの JST の日付 "YYYY-MM-DD"。新しい順） */
export type RecordRow = { place: number; name: string; correct: number; mine: boolean };
export type RecordPeriod = { start: string; rows: RecordRow[]; close?: 'close' | 'tie' };
/** この学年の人の、1週間の正解数の最高 */
export type BestWeek = { start: string; correct: number; name: string; mine: boolean };
export type Records = { week: RecordPeriod[]; month: RecordPeriod[] };

/** 記録の期間の見出し（週＝「12/1（月）〜12/7（日）」、月＝「2026年11月」） */
export function recordLabel(kind: 'week' | 'month', start: string): string {
  const [y, m, d] = start.split('-').map(Number);
  if (kind === 'month') return `${y}年${m}月`;
  const end = new Date(Date.UTC(y, m - 1, d + 6));
  return `${m}/${d}（月）〜${end.getUTCMonth() + 1}/${end.getUTCDate()}（日）`;
}

type BoardCommon = { weekStart: string; monthStart?: string; records?: Records; best?: BestWeek | null; people: RankPerson[] };

export type Board =
  | { status: 'ineligible' }
  | ({ status: 'joined'; me: RankMe } & BoardCommon)
  /** 先生（見るだけ。並ばない）。school＝自分の学校のコード、grades＝参加者のいる学年 */
  | ({ status: 'viewer'; school: string; grade: number; grades: number[] } & BoardCommon);

export type BoardKind = 'week' | 'month' | 'total' | 'stage';

/** 正解数のタブの値（今週・今月・累計） */
export function countOf(p: RankPerson, kind: Exclude<BoardKind, 'stage'>): number {
  return kind === 'month' ? (p.month ?? 0) : p[kind];
}

// ---- 通信 --------------------------------------------------------------------------

export class RankingError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function accessToken(refresh = false): Promise<string | null> {
  const { supabase } = await import('./supabase');
  if (refresh) {
    const { data } = await supabase.auth.refreshSession();
    return data.session?.access_token ?? null;
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.access_token) return session.access_token;
  const { data } = await supabase.auth.refreshSession();
  return data.session?.access_token ?? null;
}

async function call(method: 'GET' | 'POST', body?: Record<string, unknown>, query = '', getAction: 'board' | 'summary' | 'bond' = 'board'): Promise<Response> {
  const send = (token: string) =>
    method === 'GET'
      ? fetch(`/api/ranking?action=${getAction}${query}`, { headers: { Authorization: `Bearer ${token}` } })
      : fetch('/api/ranking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ...body, _accessToken: token }),
        });
  const token = await accessToken().catch(() => null);
  if (!token) throw new RankingError(401, 'no session');
  let resp = await send(token);
  if (resp.status === 401) {
    const again = await accessToken(true).catch(() => null);
    if (again) resp = await send(again);
  }
  return resp;
}

async function errorOf(resp: Response): Promise<RankingError> {
  const json = (await resp.json().catch(() => ({}))) as { error?: string };
  return new RankingError(resp.status, json.error || `サーバエラー（${resp.status}）`);
}

/** 板を読む。セッションが無い・認められない（未登録・お試し）は ineligible。grade は先生が見る学年 */
export async function fetchBoard(grade?: number): Promise<Board> {
  let resp: Response;
  try {
    resp = await call('GET', undefined, grade ? `&grade=${grade}` : '');
  } catch (e) {
    if (e instanceof RankingError && e.status === 401) return { status: 'ineligible' };
    throw e;
  }
  if (resp.status === 401 || resp.status === 403) {
    markIneligible(true);
    return { status: 'ineligible' };
  }
  if (!resp.ok) throw await errorOf(resp);
  const board = (await resp.json()) as Board;
  // 参加者でない端末（未登録・先生）は進みを送らない
  markIneligible(board.status !== 'joined');
  writeBoardCache(board, grade);
  return board;
}

// ---- 最後に読んだ板（開いた直後にすぐ出す。2026-12-09 ユーザー「ランキングの読み込みに時間がかかる」） ----
const BOARD_CACHE_MAX_MS = 7 * 864e5;
/** 控えの版。先生の板は、組・番号を出す相手を絞る前（版の無い控え）の分を使わない */
const BOARD_CACHE_VERSION = 2;

function writeBoardCache(board: Board, grade?: number): void {
  if (board.status === 'ineligible') return;
  try {
    localStorage.setItem(STORAGE_KEYS.rankingBoardCache, JSON.stringify({ v: BOARD_CACHE_VERSION, at: Date.now(), grade: grade ?? null, board }));
  } catch {
    // 入らなくても画面は動く
  }
}

/** 最後に読んだ板（学年を選んで読んだ板は、同じ学年を開くときだけ使う） */
export function readBoardCache(grade?: number): Board | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.rankingBoardCache);
    if (!raw) return null;
    const c = JSON.parse(raw) as { v?: number; at: number; grade: number | null; board: Board };
    if (c?.board?.status === 'viewer' && c.v !== BOARD_CACHE_VERSION) {
      localStorage.removeItem(STORAGE_KEYS.rankingBoardCache);
      return null;
    }
    if (!c?.board || typeof c.at !== 'number' || Date.now() - c.at > BOARD_CACHE_MAX_MS) return null;
    if ((c.grade ?? null) !== (grade ?? null)) return null;
    return c.board;
  } catch {
    return null;
  }
}

// ---- ホームの1行：みんなの頑張りで育つ京都（2026-12-15 ユーザー指示。段階の決まり = lib/kyoto.ts） ----
// 生徒＝自分の代の京都と自分の今週の数。先生＝自分の学校の1〜3年の代の京都（2026-12-15 ユーザー「先生には見えない？」「みたい。」）
export type HomeCohort = { entryYear: number; grade: number; kyoto: KyotoTally };
export type HomeSummary =
  | { kind: 'student'; weekStart: string; entryYear: number; week: number; kyoto: KyotoTally; shukke: boolean; shugyo?: GyoSaved | null }
  | { kind: 'teacher'; weekStart: string; myGrade: number | null; cohorts: HomeCohort[] };
/** ホームを開くたびに読み直さない間（この間は控えをそのまま出す） */
export const HOME_SUMMARY_REFRESH_MS = 2 * 60e3;
/** 出せない端末（未登録・学年の無い登録）と分かったあと、読み直さない間 */
export const HOME_SUMMARY_NONE_MS = 3600e3;

/**
 * 先生がホームで選んだ代（入学年度）。選んだ代が無ければ、先生の登録の学年の代、それも無ければいちばん下の学年の代
 * （2026-12-15 ユーザー「先生は並べてではなくて選んで表示」）
 */
export function pickHomeCohort(cohorts: readonly HomeCohort[], chosenEntryYear: number | null, myGrade: number | null): HomeCohort | null {
  if (cohorts.length === 0) return null;
  return (
    cohorts.find((c) => c.entryYear === chosenEntryYear) ??
    cohorts.find((c) => c.grade === myGrade) ??
    [...cohorts].sort((a, b) => a.grade - b.grade)[0]
  );
}

export function readHomeCohortChoice(): number | null {
  const n = Number(lsGet(STORAGE_KEYS.rankingHomeCohort));
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function writeHomeCohortChoice(entryYear: number): void {
  lsSet(STORAGE_KEYS.rankingHomeCohort, String(entryYear));
}

/**
 * 控え。summary が null＝出せない端末と分かった印（HOME_SUMMARY_NONE_MS の間）。
 * 今週のものだけ使う（週が変わった控えは自分の今週の数が違うので出さない）
 */
export function readHomeSummary(nowMs = Date.now()): { at: number; summary: HomeSummary | null } | null {
  try {
    const raw = lsGet(STORAGE_KEYS.rankingHomeSummary);
    if (!raw) return null;
    const c = JSON.parse(raw) as { at: number; summary: HomeSummary | null };
    if (!c || typeof c.at !== 'number') return null;
    if (c.summary === null) return nowMs - c.at < HOME_SUMMARY_NONE_MS ? c : null;
    if (c.summary.kind !== 'student' && c.summary.kind !== 'teacher') return null;
    if (c.summary.weekStart !== new Date(weekStartJst(nowMs)).toISOString()) return null;
    return c;
  } catch {
    return null;
  }
}

function writeHomeSummary(summary: HomeSummary | null): void {
  lsSet(STORAGE_KEYS.rankingHomeSummary, JSON.stringify({ at: Date.now(), summary }));
}

/** ホームの1行の中身を読む。出せない端末（未登録・お試し・学年の無い登録）は null */
export async function fetchHomeSummary(): Promise<HomeSummary | null> {
  const bonusFrom = readWeekBonusState()?.from ?? null;
  let resp: Response;
  try {
    resp = await call('GET', undefined, bonusFrom ? `&bonusFrom=${encodeURIComponent(bonusFrom)}` : '', 'summary');
  } catch (e) {
    if (e instanceof RankingError && e.status === 401) return null;
    throw e;
  }
  if (resp.status === 401 || resp.status === 403) {
    writeHomeSummary(null);
    return null;
  }
  if (!resp.ok) throw await errorOf(resp);
  type Res =
    | { status: 'joined'; weekStart: string; entryYear: number; week: number; kyoto: KyotoTally; shukke: boolean; shugyo?: GyoSaved | null; bonus?: WeekBonusReply | null }
    | { status: 'viewer'; weekStart: string; myGrade?: number | null; cohorts: HomeCohort[] }
    | { status: 'ineligible' };
  const json = (await resp.json()) as Res;
  let summary: HomeSummary | null = null;
  if (json.status === 'joined') {
    saveWeekBonus(bonusFrom, json.bonus);
    summary = { kind: 'student', weekStart: json.weekStart, entryYear: json.entryYear, week: json.week, kyoto: json.kyoto, shukke: json.shukke, shugyo: json.shugyo };
  } else if (json.status === 'viewer') {
    summary = { kind: 'teacher', weekStart: json.weekStart, myGrade: json.myGrade ?? null, cohorts: json.cohorts };
  }
  writeHomeSummary(summary);
  return summary;
}

/** 都の地図で、完成の知らせを見終えた段階の数（代＝入学年度ごと。端末は最後の段階の id で覚える＝段階を足してもずれない） */
export function readKyotoSeen(entryYear: number): number | null {
  try {
    const v = (JSON.parse(lsGet(STORAGE_KEYS.kyotoSeen) ?? '{}') as Record<string, unknown> | null)?.[String(entryYear)];
    return v === undefined ? null : builtFromSeen(v);
  } catch {
    return null;
  }
}
export function writeKyotoSeen(entryYear: number, built: number): void {
  let all: Record<string, unknown> = {};
  try {
    const v = JSON.parse(lsGet(STORAGE_KEYS.kyotoSeen) ?? '{}');
    if (v && typeof v === 'object' && !Array.isArray(v)) all = v as Record<string, unknown>;
  } catch {
    /* 壊れた控えは作り直す */
  }
  lsSet(STORAGE_KEYS.kyotoSeen, JSON.stringify({ ...all, [entryYear]: KYOTO_STAGES[built - 1]?.id ?? '' }));
}

/** 設定の変更。nickname を null か空にすると匿名に戻る */
export async function updateRanking(patch: { nickname?: string | null; visible?: boolean; badge?: BadgeKind | 'none' | null; futatsuna?: FutatsunaChoice | null }): Promise<void> {
  const resp = await call('POST', { action: 'update', ...patch });
  if (!resp.ok) throw await errorOf(resp);
}

// ---- 端末の印 ----------------------------------------------------------------------

function lsGet(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}
function lsSet(key: string, value: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* noop */
  }
}

/** 参加できなかった（未登録・お試し・学年の無い登録）端末は、この間は進みを送らない（登録したあとは、ランキングを開けばすぐ外れる） */
export const INELIGIBLE_RETRY_MS = 12 * 3600e3;

export function isMarkedIneligible(nowMs = Date.now()): boolean {
  const t = Number(lsGet(STORAGE_KEYS.rankingIneligible));
  return Number.isFinite(t) && t > 0 && nowMs - t < INELIGIBLE_RETRY_MS;
}
function markIneligible(on: boolean): void {
  if (on) {
    lsSet(STORAGE_KEYS.rankingIneligible, String(Date.now()));
    writeSyncState(null);
  } else {
    lsSet(STORAGE_KEYS.rankingIneligible, null);
  }
}

/** sugata＝送ったときにこの端末で選んでいた姿（まだ選んでいなければ null。前の形の控えには無い） */
export type SyncState = { at: number; stageN: number; score: number; post: string; historySent: boolean; sugata?: Sugata | null };

export function readSyncState(): SyncState | null {
  try {
    const v = JSON.parse(lsGet(STORAGE_KEYS.rankingSync) ?? 'null');
    return v && typeof v.at === 'number' && typeof v.stageN === 'number' && typeof v.score === 'number' ? (v as SyncState) : null;
  } catch {
    return null;
  }
}
function writeSyncState(s: SyncState | null): void {
  lsSet(STORAGE_KEYS.rankingSync, s ? JSON.stringify(s) : null);
}

export const MAX_RIVALS = 2;

export function readRivals(): string[] {
  try {
    const v = JSON.parse(lsGet(STORAGE_KEYS.rankingRivals) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX_RIVALS) : [];
  } catch {
    return [];
  }
}
export function writeRivals(pids: string[]): void {
  lsSet(STORAGE_KEYS.rankingRivals, JSON.stringify(pids.slice(0, MAX_RIVALS)));
}

/** 好敵手の印を付ける・外す。もう2人いて付けられないときは full */
export function toggleRival(rivals: readonly string[], pid: string, max = MAX_RIVALS): { rivals: string[]; full: boolean } {
  if (rivals.includes(pid)) return { rivals: rivals.filter((x) => x !== pid), full: false };
  if (rivals.length >= max) return { rivals: [...rivals], full: true };
  return { rivals: [...rivals, pid], full: false };
}

// ---- 進みの送信 --------------------------------------------------------------------

export const SYNC_INTERVAL_MS = 5 * 60e3;

/**
 * 送るかどうか：初回・記録をまだ送っていない・段が上がった・姿を選び直した → すぐ。前に送った点数より低い（読み込み途中など）・何も変わっていない → 送らない
 * （サーバーは最高値を保つので、低い点数を送っても変わらない）。それ以外は5分に1回まで
 */
export function shouldSync(
  state: SyncState | null,
  next: { score: number; stageN: number; post: string; sugata?: Sugata | null },
  nowMs: number,
): boolean {
  if (!state || !state.historySent) return true;
  if (next.score < state.score) return false;
  if (next.stageN !== state.stageN) return true;
  if ((next.sugata ?? null) !== (state.sugata ?? null)) return true;
  if (next.score === state.score && next.post === state.post) return false;
  return nowMs - state.at >= SYNC_INTERVAL_MS;
}

let inflight = false;

/**
 * 位階の点数を送る（参加できなかった印のある端末は送らない）。サーバーはまだ参加の行が無ければ作る（匿名で参加）。
 * まだ送っていないとき・姿を選び直したときは、端末の昇進の記録（readPromotionHistory）も送る（サーバーが前の段の官職も直す）。
 * 姿を選んでいない端末は、サーバーの官職が宮仕えの道の名なら、宮仕えの道を選んだことにする（新しい端末）
 * 戻り値：'sent' | 'skip' | 'fail'。失敗しても投げない（画面を止めない）
 */
export async function syncRankingProgress(score: number, opts: { force?: boolean } = {}): Promise<'sent' | 'skip' | 'fail'> {
  if (isMarkedIneligible() || !Number.isFinite(score)) return 'skip';
  if (inflight) return 'skip';
  inflight = true;
  try {
    const stage = effectiveStage(score);
    const { displayPost, writeChosenPost } = await import('./kanshoku');
    const { isJoseiPost } = await import('./kanshokuJosei');
    const sugata = readSugataChoice();
    const post = displayPost(stage);
    const state = readSyncState();
    if (!opts.force && !shouldSync(state, { score, stageN: stage.n, post, sugata }, Date.now())) return 'skip';
    const history = state?.historySent && (state.sugata ?? null) === sugata
      ? undefined
      : readPromotionHistory()
          .filter((r) => r.n >= 1 && r.n <= STAGES.length)
          .map((r) => ({ n: r.n, post: displayPost(STAGES[r.n - 1]), at: new Date(r.timestamp).toISOString() }));
    let resp: Response;
    try {
      resp = await call('POST', { action: 'progress', score, stageN: stage.n, post, sugata, ...(history ? { history } : {}) });
    } catch (e) {
      // セッションが無い（未登録）
      if (e instanceof RankingError && e.status === 401) markIneligible(true);
      return 'fail';
    }
    if (resp.status === 401 || resp.status === 403) {
      markIneligible(true);
      return 'fail';
    }
    if (!resp.ok) return 'fail';
    const saved = (await resp.json().catch(() => null)) as { stageN?: number; post?: string } | null;
    // 送っているあいだに本人が姿を選んでいたら、引き継がない
    const adopt = sugata === null && readSugataChoice() === null && isJoseiPost(saved?.post);
    if (adopt && saved?.post) {
      const n = saved.stageN ?? stage.n;
      if (STAGES[n - 1] && displayPost(STAGES[n - 1], 'miyazukae') !== saved.post) writeChosenPost(n, saved.post, 'miyazukae');
    }
    writeSyncState({
      at: Date.now(), stageN: stage.n, score, historySent: true,
      post: adopt ? displayPost(stage, 'miyazukae') : post,
      sugata: adopt ? 'miyazukae' : sugata,
    });
    if (adopt) writeSugata('miyazukae');
    return 'sent';
  } catch {
    return 'fail';
  } finally {
    inflight = false;
  }
}

/**
 * 先生との親しさの、これまでの日数を取り込む（端末ごとに1回。lib/teacherBond.ts）。取れなければ次に開いたときにやり直す。
 * まだ登録していない端末は取り込まない（登録したあとに、その人の分を入れる）
 */
export async function syncPastBonds(): Promise<void> {
  if (!pastBondsPending()) return;
  if (isGuest()) return applyPastBondsFromDevice();
  try {
    const resp = await call('GET', undefined, `&teacher=${readChatTeacher()}`, 'bond');
    if (!resp.ok) return;
    const { bonds } = (await resp.json()) as { bonds?: Record<string, PastBond> };
    if (bonds) applyPastBonds(bonds);
  } catch {
    /* 次に開いたときにやり直す */
  }
}

// ---- 修行の進みをサーバーに控える（教員の画面と、ほかの端末の続き）（2026-12-17 ユーザー指示「だれがどんな修行をしているかは教員側で見たい」。gyo.ts） ----
let shugyoSending: Promise<void> | null = null;
/**
 * 端末の修行の記録が、サーバーの控え（最後に見たもの）と違えば送り、返事（ほかの端末の分も合わせた控え）を端末に合わせる。
 * 出家している人だけが呼ぶ。失敗は黙って次の機会に。投げない
 */
export function maybeSyncShugyo(): Promise<void> {
  shugyoSending ??= sendShugyo()
    .catch(() => undefined)
    .finally(() => {
      shugyoSending = null;
    });
  return shugyoSending;
}
async function sendShugyo(): Promise<void> {
  // 送っているあいだに答えた分があれば、続けて送る
  for (let i = 0; i < 3; i++) {
    const g = readGyo();
    if (!g || isMarkedIneligible()) return;
    const shugyo = reportOf(g);
    if (lsGet(STORAGE_KEYS.rankingShugyoSent) === savedKey(shugyo)) return;
    const resp = await call('POST', { action: 'shugyo', shugyo });
    if (!resp.ok) return;
    adoptSaved(((await resp.json()) as { shugyo?: GyoSaved }).shugyo);
  }
}

/** 位階の点数を計算している画面（ホーム・ステータスバー・学習履歴）から呼ぶ。待たない・投げない */
export function maybeSyncRankingProgress(score: number): void {
  if (isMarkedIneligible()) return;
  void syncRankingProgress(score).catch(() => undefined);
}

// ---- 並べ替え ----------------------------------------------------------------------

export type RankedRow = { person: RankPerson; rank: number };

function primaryCompare(kind: BoardKind, a: RankPerson, b: RankPerson): number {
  if (kind === 'stage') return b.stageN - a.stageN || b.score - a.score;
  return countOf(b, kind) - countOf(a, kind);
}

/** ボードの順。同じ値は同じ順位（1, 2, 2, 4）。表示の並びは同順位の中でニックネーム順 */
export function rankBoard(people: readonly RankPerson[], kind: BoardKind): RankedRow[] {
  const sorted = [...people].sort(
    (a, b) => primaryCompare(kind, a, b) || a.nickname.localeCompare(b.nickname, 'ja') || a.pid.localeCompare(b.pid),
  );
  const rows: RankedRow[] = [];
  sorted.forEach((p, i) => {
    const prev = rows[i - 1];
    const rank = prev && primaryCompare(kind, prev.person, p) === 0 ? prev.rank : i + 1;
    rows.push({ person: p, rank });
  });
  return rows;
}

/** 上位 top 人と、そこに入っていなければ自分の行 */
export function visibleRows(rows: readonly RankedRow[], mePid: string, top = BOARD_TOP): { top: RankedRow[]; me: RankedRow | null } {
  const head = rows.slice(0, top);
  if (head.some((r) => r.person.pid === mePid)) return { top: head, me: null };
  return { top: head, me: rows.find((r) => r.person.pid === mePid) ?? null };
}

/**
 * 出世争いの窓：自分より上 above 人・自分・下 below 人。窓より上と下の人は人数だけ（名前は出さない）。
 * 自分がいなければ上から above + 1 + below 人
 */
export function stageWindow(
  rows: readonly RankedRow[],
  mePid: string | null,
  above = STAGE_ABOVE,
  below = STAGE_BELOW,
): { rows: RankedRow[]; hiddenAbove: number; hiddenBelow: number } {
  const i = mePid ? rows.findIndex((r) => r.person.pid === mePid) : -1;
  const from = i < 0 ? 0 : Math.max(0, i - above);
  const to = i < 0 ? Math.min(rows.length, above + 1 + below) : Math.min(rows.length, i + 1 + below);
  return { rows: rows.slice(from, to), hiddenAbove: from, hiddenBelow: rows.length - to };
}

/** 出世争いの順で、すぐ上・すぐ下の人 */
export function neighborsOf(stageRows: readonly RankedRow[], mePid: string): { above: RankPerson | null; below: RankPerson | null } {
  const i = stageRows.findIndex((r) => r.person.pid === mePid);
  if (i < 0) return { above: null, below: null };
  return { above: stageRows[i - 1]?.person ?? null, below: stageRows[i + 1]?.person ?? null };
}

// ---- 昇進の線 ----------------------------------------------------------------------

/** 段の順に並べ、時刻が戻らないようにした昇進の点（{n, t(ms), post}）。記録が無ければ今の段を今の時刻に1点 */
export function stepsOf(p: RankPerson, nowMs: number): { n: number; t: number; post: string }[] {
  const list = [...p.promotions]
    .filter((x) => Number.isFinite(Date.parse(x[1])))
    .sort((a, b) => a[0] - b[0])
    .map(([n, at, post]) => ({ n, t: Math.min(Date.parse(at), nowMs), post }));
  if (list.length === 0) return [{ n: p.stageN, t: nowMs, post: p.post }];
  let t = -Infinity;
  for (const s of list) {
    t = Math.max(t, s.t);
    s.t = t;
  }
  return list;
}

/** 時刻 t にいた段（まだ線が始まっていなければ 0）と、その段に着いた時刻 */
function stageAt(steps: readonly { n: number; t: number }[], t: number): { n: number; since: number } {
  let cur = { n: 0, since: Infinity };
  for (const s of steps) {
    if (s.t <= t) cur = { n: s.n, since: s.t };
    else break;
  }
  return cur;
}

export type Overtake = { at: number; byPid: string; byName: string; overPid: string; overName: string; stageN: number };

/**
 * 線どうしの追い越し。A が段を上げた時刻に、それまで B より下（同じ段なら B の方が先に着いていた）で、
 * 上げたあと B より上になったら「A が B を追い越した」。新しい順
 */
export function findOvertakes(people: readonly RankPerson[], nowMs: number): Overtake[] {
  const steps = new Map(people.map((p) => [p.pid, stepsOf(p, nowMs)]));
  const out: Overtake[] = [];
  for (const a of people) {
    const sa = steps.get(a.pid)!;
    for (let i = 1; i < sa.length; i++) {
      const before = sa[i - 1];
      const after = sa[i];
      for (const b of people) {
        if (b.pid === a.pid) continue;
        const sb = steps.get(b.pid)!;
        const bAt = stageAt(sb, after.t);
        if (bAt.n === 0) continue; // B の線がまだ始まっていない
        const wasBehind = before.n < bAt.n || (before.n === bAt.n && bAt.since < before.t);
        if (wasBehind && after.n > bAt.n) {
          out.push({ at: after.t, byPid: a.pid, byName: a.nickname, overPid: b.pid, overName: b.nickname, stageN: after.n });
        }
      }
    }
  }
  return out.sort((x, y) => y.at - x.at);
}

// ---- 今週の除目 --------------------------------------------------------------------

export type JimokuItem = { pid: string; nickname: string; stageN: number; post: string; at: number };

/** 今週（weekStart 以降）に昇進した人。1人1行（今週いちばん上がった段）。新しい順。第1階（はじまり）は入れない */
export function weeklyJimoku(people: readonly RankPerson[], weekStartIso: string): JimokuItem[] {
  const from = Date.parse(weekStartIso);
  const out: JimokuItem[] = [];
  for (const p of people) {
    let best: JimokuItem | null = null;
    for (const [n, at, post] of p.promotions) {
      const t = Date.parse(at);
      if (n < 2 || !Number.isFinite(t) || t < from) continue;
      if (!best || n > best.stageN) best = { pid: p.pid, nickname: p.nickname, stageN: n, post, at: t };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.at - a.at || b.stageN - a.stageN);
}

/** 「○○、従五位下に叙す（少納言）」 */
export function jimokuText(item: Pick<JimokuItem, 'nickname' | 'stageN' | 'post'>): string {
  const rank = rankFullName(STAGES[item.stageN - 1]?.rank ?? '');
  return `${item.nickname}、${rank}に叙す（${item.post}）`;
}

// ---- 日付 --------------------------------------------------------------------------

const DAY_MS = 864e5;
const JST_MS = 9 * 3600e3;

/** JST の「M/D」 */
export function jstMonthDay(ms: number): string {
  const d = new Date(ms + JST_MS);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/** 今週の始まり（ISO）。サーバーの weekStart が無いとき用 */
export function weekStartIso(nowMs: number): string {
  return new Date(weekStartJst(nowMs)).toISOString();
}

// ---- 図の座標 ----------------------------------------------------------------------

/** top = 上位の人（CHART_TOP 人まで。細く薄い線） */
export type LineRole = 'me' | 'above' | 'below' | 'rival' | 'top';
export type Band = 'kuro' | 'hi' | 'hanada';

/** 帯の色の区分：四位以上＝黒・五位＝緋・六位以下＝縹 */
export function bandOf(n: number): Band {
  if (n >= 12) return 'kuro';
  if (n >= 8) return 'hi';
  return 'hanada';
}
export const BAND_COLOR: Record<Band, string> = {
  kuro: robeColorOf('黒'),
  hi: robeColorOf('緋'),
  hanada: robeColorOf('縹'),
};

export type ChartPoint = { x: number; y: number; n: number; post: string; t: number };
export type ChartLine = {
  pid: string;
  nickname: string;
  role: LineRole;
  points: ChartPoint[];
  /** SVG の path（階段） */
  d: string;
  end: { x: number; y: number };
  /** 線の終わりに書くニックネームの y（同じ高さで終わる線どうしは上下にずらす） */
  nameY: number;
};
export type ChartLayout = {
  width: number;
  height: number;
  rowH: number;
  /** 図の上端（行の帯の始まり） */
  top: number;
  /** 下の日付の欄の y */
  axisY: number;
  rows: { n: number; y: number; yTop: number; label: string; band: Band }[];
  ticks: { x: number; label: string }[];
  lines: ChartLine[];
  marks: { x: number; y: number; text: string }[];
  /** 昇進の角に添える官職（縦書き）。自分の線を先に置き、ほかの線は重なるものを出さない */
  labels: { pid: string; role: LineRole; x: number; y: number; text: string }[];
  nowX: number;
};

/** 角の官職の字数（これより長いものは切る） */
export const POST_LABEL_MAX = 4;
const LABEL_FONT = 8.5;

/** focusPid = 角の官職をすべて出す人（タップで選んだ人。既定は呼ぶ側が自分を渡す） */
export type ChartOptions = { nowMs: number; rowH?: number; pxPerDay?: number; minPlotWidth?: number; minRows?: number; focusPid?: string | null };

const PAD_L = 10;
const PAD_R = 76; // 線の終わりにニックネームを書く分
const PAD_TOP = 8;
const AXIS_H = 20;

/**
 * 出世争いの図の座標。縦＝位（上が高い）、横＝日付（JST）。線は階段（横へ進んでから上がる）。
 * 行は線のある段の1つ下〜いちばん上の人の1つ上（2026-12-09 ユーザー指示「縦は今の最上位の一つ上まで」。
 * 最低 minRows 行。足りなければ下へだけ広げ、上は広げない）。横は pxPerDay（足りなければ minPlotWidth まで広げる）
 */
export function chartLayout(input: readonly { person: RankPerson; role: LineRole }[], opts: ChartOptions): ChartLayout {
  const rowH = opts.rowH ?? 28;
  const minRows = opts.minRows ?? 7;
  const nowMs = opts.nowMs;
  const stepsList = input.map(({ person, role }) => ({ person, role, steps: stepsOf(person, nowMs) }));

  // 縦の範囲
  let lo = 21;
  let hi = 1;
  for (const { steps } of stepsList) for (const s of steps) {
    lo = Math.min(lo, s.n);
    hi = Math.max(hi, s.n);
  }
  if (stepsList.length === 0) {
    lo = 1;
    hi = 1;
  }
  let minN = Math.max(1, lo - 1);
  let maxN = Math.min(STAGES.length, hi + 1);
  // 上は最上位の1つ上で必ず止め、足りない行は下へだけ足す
  while (maxN - minN + 1 < minRows && minN > 1) minN--;

  // 横の範囲（JST の日の始まりにそろえる。最低14日）
  let t0 = nowMs;
  for (const { steps } of stepsList) t0 = Math.min(t0, steps[0].t);
  t0 = Math.floor((t0 + JST_MS) / DAY_MS) * DAY_MS - JST_MS;
  if (nowMs - t0 < 14 * DAY_MS) t0 = nowMs - 14 * DAY_MS;
  const days = (nowMs - t0) / DAY_MS;
  const pxPerDay = Math.max(opts.pxPerDay ?? 4, (opts.minPlotWidth ?? 220) / days);
  const plotW = days * pxPerDay;
  const width = Math.ceil(PAD_L + plotW + PAD_R);
  const xOf = (t: number) => PAD_L + ((t - t0) / DAY_MS) * pxPerDay;

  const top = PAD_TOP;
  const yTopOf = (n: number) => top + (maxN - n) * rowH;
  const yOf = (n: number) => yTopOf(n) + rowH / 2;
  const axisY = top + (maxN - minN + 1) * rowH;
  const height = axisY + AXIS_H;

  const rows = [];
  for (let n = maxN; n >= minN; n--) {
    rows.push({ n, y: yOf(n), yTop: yTopOf(n), label: rankFullName(STAGES[n - 1].rank), band: bandOf(n) });
  }

  // 目盛り：60日より長ければ月の初め、短ければ月曜
  const ticks: { x: number; label: string }[] = [];
  if (days > 60) {
    const d = new Date(t0 + JST_MS);
    let y = d.getUTCFullYear();
    let m = d.getUTCMonth() + 1;
    for (;;) {
      if (m > 11) {
        m = 0;
        y++;
      }
      const t = Date.UTC(y, m, 1) - JST_MS;
      if (t > nowMs) break;
      ticks.push({ x: xOf(t), label: `${m + 1}月` });
      m++;
    }
  } else {
    for (let t = weekStartJst(t0) + 7 * DAY_MS; t <= nowMs; t += 7 * DAY_MS) {
      ticks.push({ x: xOf(t), label: jstMonthDay(t) });
    }
  }

  const nowX = xOf(nowMs);
  // 同じ段を走る線が重なって消えないよう、線ごとに少し上下にずらす（自分は真ん中）
  const LINE_OFFSET = [0, -5, 5, -9, 9];
  const lines: ChartLine[] = stepsList.map(({ person, role, steps }, li) => {
    const off = LINE_OFFSET[li % LINE_OFFSET.length];
    const points = steps.map((s) => ({ x: xOf(s.t), y: yOf(s.n) + off, n: s.n, post: s.post, t: s.t }));
    let d = `M${r1(points[0].x)},${r1(points[0].y)}`;
    for (let i = 1; i < points.length; i++) {
      d += ` H${r1(points[i].x)} V${r1(points[i].y)}`;
    }
    d += ` H${r1(nowX)}`;
    const endY = points[points.length - 1].y;
    return { pid: person.pid, nickname: person.nickname, role, points, d, end: { x: nowX, y: endY }, nameY: endY };
  });
  // 終わりのニックネームが重ならないよう、上から順に 11px あける
  const byEnd = [...lines].sort((a, b) => a.end.y - b.end.y);
  for (let i = 1; i < byEnd.length; i++) {
    byEnd[i].nameY = Math.max(byEnd[i].nameY, byEnd[i - 1].nameY + 11);
  }

  const marks = findOvertakes(stepsList.map((s) => s.person), nowMs)
    .slice(0, 6)
    .map((o) => {
      const by = lines.find((l) => l.pid === o.byPid)?.points.find((p) => p.n === o.stageN);
      return { x: xOf(o.at), y: by?.y ?? yOf(o.stageN), text: `${o.byName}が${o.overName}を追い越した` };
    });

  // 角の官職：縦書きで、角の右上に、下端を角の少し上にそろえて置く（国語便覧の「貴族の出世の例」の形）。
  // 出すのは「選んだ人」（focusPid）と自分の線だけ（全員に出すと重なって読めない。2026-12-09 ユーザーと相談）。
  // 選んだ人→自分の順に置き、線の終わりの名前や先に置いた字と重なるものは出さない
  const boxes: { x0: number; x1: number; y0: number; y1: number }[] = lines.map((l) => ({
    x0: l.end.x + 3,
    x1: l.end.x + 7 + Math.min(l.nickname.length, 7) * 10,
    y0: l.nameY - 8,
    y1: l.nameY + 5,
  }));
  const labels: ChartLayout['labels'] = [];
  const focus = opts.focusPid ?? null;
  const ordered = lines
    .filter((l) => l.pid === focus || l.role === 'me')
    .sort((a, b) => (a.pid === focus ? 0 : 1) - (b.pid === focus ? 0 : 1));
  for (const line of ordered) {
    for (const p of line.points.slice(1)) {
      const text = p.post.length > POST_LABEL_MAX ? p.post.slice(0, POST_LABEL_MAX) : p.post;
      const y0 = p.y - 4 - text.length * (LABEL_FONT + 1);
      const hit = (box: { x0: number; x1: number; y0: number; y1: number }) =>
        boxes.some((q) => box.x0 < q.x1 && q.x0 < box.x1 && box.y0 < q.y1 && q.y0 < box.y1);
      // 角の右上に置く。重なれば左上（縦の線は角の下から来るので、角の上は左右とも空いている）。どちらも重なれば出さない
      const right = { x0: p.x + 2, x1: p.x + 3 + LABEL_FONT + 2, y0, y1: p.y - 2 };
      const left = { x0: p.x - 3 - LABEL_FONT - 2, x1: p.x - 2, y0, y1: p.y - 2 };
      const box = !hit(right) ? right : !hit(left) ? left : null;
      if (!box) continue;
      boxes.push(box);
      labels.push({ pid: line.pid, role: line.role, x: box === right ? p.x + 7 : p.x - 7, y: p.y - 4, text });
    }
  }

  return { width, height, rowH, top, axisY, rows, ticks, lines, marks, labels, nowX };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
