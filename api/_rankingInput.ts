// ランキング（出世争い）の入力検査と、進みの受け取り方（純関数。api/ranking.ts とテストが使う）。設計 = docs/ranking-design.md
//
// * ニックネームの検査は src/lib/rankingRules.ts（画面と同じ決まり）
// * 段はサーバーで effectiveStage(score) から出し直す（src/lib/nobleData.ts。端末の段は信じない）
// * 官職は「その段で名乗れるもの」だけ通す（kanshokuData.ts の表＋STAGES の既定＋受領の「国名＋守／介」の形）。外れたら既定
// * 宮仕えの道（女性版）の職と后妃の名も、その段のものなら通す（kanshokuJosei.ts）。姿は端末ごとの設定で、DB には持たない：
//   端末が姿を選んでいなければ（sugata が無い・古い画面）、控えの官職の名から姿を読み取って保つ

import { isBadgeChoice, type BadgeKind } from "../src/lib/rankingBadges.js";
import { checkFutatsuna, type FutatsunaChoice } from "../src/lib/rankingFutatsuna.js";
import { STAGES, effectiveStage } from "../src/lib/nobleData.js";
import { KANSHOKU_STAGE_POSTS, ZURYO_POSTS } from "../src/lib/kanshokuData.js";
import { checkNickname, HISTORY_FROM_MS, ngFoldKey, RANK_SCORE_MAX } from "../src/lib/rankingRules.js";
import { isAhead } from "../src/lib/gyoAhead.js";
import { isJoseiPost, isJoseiPostOfStage, joseiPostAt, type ChosenMap } from "../src/lib/kanshokuJosei.js";
import type { Sugata } from "../src/lib/sugata.js";

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const obj = (raw: unknown) => (raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});

// ---- update ------------------------------------------------------------------------
// 参加は自動（ランキングを開いた・進みを送ったとき）なので join は無い。ニックネームは null か空で消す（匿名に戻る）

export type UpdateInput = { nickname?: string | null; key?: string | null; visible?: boolean; badge?: BadgeKind | "none" | null; futatsuna?: FutatsunaChoice | null };

export function validateUpdate(raw: unknown): Result<UpdateInput> {
  const b = obj(raw);
  const out: UpdateInput = {};
  if (b.nickname === null || (typeof b.nickname === "string" && b.nickname.trim() === "")) {
    out.nickname = null;
    out.key = null;
  } else if (b.nickname !== undefined) {
    const c = checkNickname(b.nickname);
    if (!c.ok) return { ok: false, error: c.error };
    out.nickname = c.nickname;
    out.key = c.key;
  }
  if (b.visible !== undefined) {
    if (typeof b.visible !== "boolean") return { ok: false, error: "visible が正しくありません" };
    out.visible = b.visible;
  }
  if (b.badge !== undefined) {
    if (!isBadgeChoice(b.badge)) return { ok: false, error: "badge が正しくありません" };
    out.badge = b.badge;
  }
  if (b.futatsuna !== undefined) {
    const c = checkFutatsuna(b.futatsuna);
    if (!c.ok) return { ok: false, error: "futatsuna が正しくありません" };
    out.futatsuna = c.value;
  }
  if (out.nickname === undefined && out.visible === undefined && out.badge === undefined && out.futatsuna === undefined) return { ok: false, error: "変えるものがありません" };
  return { ok: true, value: out };
}

// ---- 官職 -------------------------------------------------------------------------

/** 既定の官職（STAGES の post の先頭。kanshoku.ts の defaultPost と同じ） */
export function defaultPostOf(n: number): string {
  const s = STAGES[Math.min(STAGES.length, Math.max(1, n)) - 1];
  return s.post.split("・")[0];
}

const ZURYO_RE = /^[一-鿿]{2}(守|介)$/u;

/** 第 n 階で名乗れる官職か（宮仕えの道の職・后妃の名も） */
export function isPostOfStage(n: number, post: string): boolean {
  const s = STAGES[n - 1];
  if (!s) return false;
  if (isJoseiPost(post)) return isJoseiPostOfStage(n, post);
  if (s.post.split("・").includes(post)) return true;
  if ((KANSHOKU_STAGE_POSTS[n] ?? []).some((p) => p.name === post)) return true;
  const m = ZURYO_RE.exec(post);
  return !!m && ZURYO_POSTS.some((z) => z.n === n && z.post === m[1]);
}

/** 官職の名が、その姿のものか（名前は2つの道で重ならない） */
const isOfSugata = (post: string, sugata: Sugata): boolean => isJoseiPost(post) === (sugata === "miyazukae");

/** 届いた官職がその段で名乗れるものならそのまま、だめなら既定 */
export function postFor(n: number, post: unknown): string {
  return typeof post === "string" && isPostOfStage(n, post) ? post : defaultPostOf(n);
}

// ---- progress ----------------------------------------------------------------------

export type HistoryItem = { n: number; post: string | null; atMs: number | null };
/** sugata＝端末で選んだ姿。選んでいない端末・古い画面は null */
export type ProgressInput = { score: number; post: string | null; history: HistoryItem[] | null; sugata: Sugata | null };

const HISTORY_MAX = 40;

/** 端末の昇進の記録の時刻：2025-04-01〜今（5分の余裕）だけ使う。外れたら null（＝今として扱う） */
export function historyAt(raw: unknown, nowMs: number): number | null {
  let t = NaN;
  if (typeof raw === "string" && raw.length <= 40) t = Date.parse(raw);
  else if (typeof raw === "number") t = raw;
  if (!Number.isFinite(t)) return null;
  if (t < HISTORY_FROM_MS || t > nowMs + 5 * 60e3) return null;
  return Math.min(t, nowMs);
}

export function validateProgress(raw: unknown, nowMs: number): Result<ProgressInput> {
  const b = obj(raw);
  if (typeof b.score !== "number" || !Number.isFinite(b.score)) return { ok: false, error: "score が正しくありません" };
  const score = Math.min(RANK_SCORE_MAX, Math.max(0, Math.floor(b.score)));
  const post = typeof b.post === "string" && b.post.length <= 30 ? b.post : null;
  let history: HistoryItem[] | null = null;
  if (Array.isArray(b.history)) {
    history = [];
    for (const h of b.history.slice(0, HISTORY_MAX)) {
      const r = obj(h);
      if (typeof r.n !== "number" || !Number.isInteger(r.n) || r.n < 1 || r.n > STAGES.length) continue;
      history.push({
        n: r.n,
        post: typeof r.post === "string" && r.post.length <= 30 ? r.post : null,
        atMs: historyAt(r.at, nowMs),
      });
    }
  }
  const sugata = b.sugata === "tenjo" || b.sugata === "miyazukae" ? b.sugata : null;
  return { ok: true, value: { score, post, history, sugata } };
}

/**
 * 送られた点数から、持つべき点数・段・官職を決める。
 *   点数 = min(送られた点数, 上限) と今までの点数の大きい方（最高値を保つ）
 *   段   = effectiveStage(点数)
 *   姿   = 端末で選んだ姿。選んでいなければ、送られた官職か今までの官職が宮仕えの道の名なら宮仕えの道、ほかは殿上の道
 *   官職 = 送られた官職がその段・その姿で名乗れるならそれ、だめなら今までの官職（同じ段のとき）、それもだめなら既定
 *          （宮仕えの道で今まで后妃だった人の既定は后妃）
 */
export function planProgress(
  stored: { score: number; stageN: number; post: string | null },
  sent: { score: number; post: string | null; sugata?: Sugata | null },
  cap: number,
): { score: number; stageN: number; post: string; capped: boolean; sugata: Sugata } {
  const capped = sent.score > cap;
  const score = Math.max(stored.score, Math.min(sent.score, Math.max(0, cap)));
  const stageN = effectiveStage(score).n;
  const sugata: Sugata = sent.sugata ?? (isJoseiPost(sent.post) || isJoseiPost(stored.post) ? "miyazukae" : "tenjo");
  const usable = (p: string | null): p is string => !!p && isPostOfStage(stageN, p) && isOfSugata(p, sugata);
  let post: string;
  if (usable(sent.post)) post = sent.post;
  else if (stored.stageN === stageN && usable(stored.post)) post = stored.post;
  else if (sugata === "miyazukae") post = joseiPostAt(stageN, stored.post && stored.stageN < stageN ? { [stored.stageN]: stored.post } : {});
  else post = defaultPostOf(stageN);
  return { score, stageN, post, capped, sugata };
}

/** 段ごとの官職を、その姿で決める：端末の記録の官職（その段・その姿で名乗れるもの）→ 既定 */
function historyPosts(history: HistoryItem[] | null, sugata: Sugata): (n: number) => string {
  const own: ChosenMap = {};
  for (const h of history ?? []) if (h.post && isPostOfStage(h.n, h.post) && isOfSugata(h.post, sugata)) own[h.n] ??= h.post;
  return (n) => own[n] ?? (sugata === "miyazukae" ? joseiPostAt(n, own) : defaultPostOf(n));
}

/**
 * 姿を替えたとき、前の段の記録のうち、もう一方の姿の名のままの行の官職を決める（時刻と段は変えない）。
 * いまの段の行は planProgress の官職に合わせるので、ここには入れない。戻り値：官職 → 段の一覧
 */
export function planReposts(
  done: readonly { stage_n: number; post: string | null }[],
  stageN: number,
  sugata: Sugata,
  history: HistoryItem[] | null,
): Map<string, number[]> {
  const postOf = historyPosts(history, sugata);
  const out = new Map<string, number[]>();
  for (const r of done) {
    // 官職の無い行は、画面では殿上の道の既定で出る
    if (r.stage_n === stageN || isOfSugata(r.post ?? "", sugata)) continue;
    const post = postOf(r.stage_n);
    out.set(post, [...(out.get(post) ?? []), r.stage_n]);
  }
  return out;
}

/**
 * まだ記録の無い段（1〜stageN）の昇進の行を作る。
 *   時刻 = 端末の記録（範囲内のもの）→ 無ければ、より上の段の時刻のうち最も早いもの → それも無ければ今
 *   （下の段が上の段より後にならないように）。官職 = 端末の記録の官職（その段で名乗れるもの）→ いまの段なら今の官職 → 既定
 */
export function planPromotions(
  existing: ReadonlyMap<number, number>, // 段 → 記録済みの時刻（ms）
  stageN: number,
  currentPost: string,
  history: HistoryItem[] | null,
  nowMs: number,
  sugata: Sugata = "tenjo",
): { stage_n: number; post: string; at: string }[] {
  const fromHistory = new Map<number, HistoryItem>();
  for (const h of history ?? []) {
    const prev = fromHistory.get(h.n);
    // 同じ段が何度もあれば早い方
    if (!prev || (h.atMs != null && (prev.atMs == null || h.atMs < prev.atMs))) fromHistory.set(h.n, h);
  }
  const postOf = historyPosts(history, sugata);
  const rows: { stage_n: number; post: string; at: string }[] = [];
  let laterMin = nowMs; // これより上の段の時刻の最小
  for (let n = stageN; n >= 1; n--) {
    const done = existing.get(n);
    if (done != null) {
      laterMin = Math.min(laterMin, done);
      continue;
    }
    const h = fromHistory.get(n);
    const at = h?.atMs != null ? Math.min(h.atMs, laterMin) : laterMin;
    laterMin = Math.min(laterMin, at);
    const own = h?.post && isPostOfStage(n, h.post) && isOfSugata(h.post, sugata);
    const post = n === stageN && !own ? currentPost : postOf(n);
    rows.push({ stage_n: n, post, at: new Date(at).toISOString() });
  }
  return rows.reverse();
}

// ---- 送りすぎ対策 -------------------------------------------------------------------

export const PROGRESS_MIN_INTERVAL_MS = 20e3;

export function tooSoon(lastIso: string | null | undefined, nowMs: number): boolean {
  if (!lastIso) return false;
  const t = Date.parse(lastIso);
  return Number.isFinite(t) && nowMs - t < PROGRESS_MIN_INTERVAL_MS;
}

// ---- 教員 --------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateHidden(raw: unknown): Result<{ pid: string; hidden: boolean }> {
  const b = obj(raw);
  if (typeof b.pid !== "string" || !UUID.test(b.pid)) return { ok: false, error: "pid が正しくありません" };
  if (typeof b.hidden !== "boolean") return { ok: false, error: "hidden が正しくありません" };
  return { ok: true, value: { pid: b.pid, hidden: b.hidden } };
}

/** 先生がニックネームを外す相手と、先生の画面に出ていた名前（押すまでに本人が名前を変えていたら外さないため） */
export function validateNicknameReset(raw: unknown): Result<{ pid: string; nickname: string }> {
  const b = obj(raw);
  if (typeof b.pid !== "string" || !UUID.test(b.pid)) return { ok: false, error: "pid が正しくありません" };
  if (typeof b.nickname !== "string" || b.nickname === "" || b.nickname.length > 60) return { ok: false, error: "nickname が正しくありません" };
  return { ok: true, value: { pid: b.pid, nickname: b.nickname } };
}

/** 先生が外した名前の鍵を控えておく数（新しいものから） */
export const RESET_KEYS_MAX = 20;

/**
 * 入れようとしている名前が、先生に外された名前と同じか。
 * 鍵（大小・全半角・空白）に加えて、かな・カナのちがいと記号・長音を除いた形（ngFoldKey）でも比べる。
 * 記号だけの名前は除いた形が空になるので、鍵だけで比べる
 */
export function isResetName(key: string, resetKeys: readonly string[]): boolean {
  const fold = ngFoldKey(key);
  return resetKeys.some((k) => k === key || (fold !== "" && ngFoldKey(k) === fold));
}

// ---- 修行の進み（2026-12-17 ユーザー指示「だれがどんな修行をしているかは教員側で見たい」。端末は src/lib/gyo.ts の GyoReport） ----
export const SHUGYO_KINDS = ["ango", "ryugi", "dokkyo", "shakyo"] as const;
type ShugyoKind = (typeof SHUGYO_KINDS)[number];
export type ShugyoInput = {
  rev: number;
  cur: ShugyoKind | null;
  prog: number;
  goal: number;
  ok: number;
  day: string;
  dayN: number;
  done: Record<ShugyoKind | "mae", number>;
};
const smallInt = (v: unknown, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : null;
const kindOf = (v: unknown): ShugyoKind | null => SHUGYO_KINDS.find((k) => k === v) ?? null;

/** 小さな整数・修行の種類・日付の形だけを取り出す（ほかの文字は受け取らない） */
function readShugyo(raw: unknown): ShugyoInput {
  const b = obj(raw);
  const d = obj(b.done);
  const n = (v: unknown, max: number) => smallInt(v, max) ?? 0;
  return {
    rev: n(b.rev, 1e6),
    cur: kindOf(b.cur),
    prog: n(b.prog, 1000),
    goal: n(b.goal, 1000),
    ok: n(b.ok, 1000),
    day: typeof b.day === "string" && /^\d{4}-\d\d-\d\d$/.test(b.day) ? b.day : "",
    dayN: n(b.dayN, 1e5),
    done: { ango: n(d.ango, 100), ryugi: n(d.ryugi, 100), dokkyo: n(d.dokkyo, 100), shakyo: n(d.shakyo, 100), mae: n(d.mae, 100) },
  };
}

/** 端末から送られた修行の進み */
export function validateShugyo(raw: unknown): Result<ShugyoInput> {
  const b = obj(obj(raw).shugyo);
  if (smallInt(b.rev, 1e6) === null) return { ok: false, error: "rev が正しくありません" };
  if (b.cur !== null && !kindOf(b.cur)) return { ok: false, error: "cur が正しくありません" };
  return { ok: true, value: readShugyo(b) };
}

/** 控えのはじめ。mae＝この仕組みより前に、点数だけで上がっていた段の分 */
export const startShugyo = (mae = 0): ShugyoInput => readShugyo({ done: { mae } });

/**
 * 前の控えに、端末から届いた進みを合わせる（端末を2台使う人のため。端末側の mergeSaved と同じ決まり）：
 * やり遂げた数は種類ごとに大きい方、挑んでいる修行と進みは進んでいる方（gyoAhead.ts）。mae は控えのまま（端末の言う数は使わない）
 */
export function mergeShugyo(saved: unknown, next: ShugyoInput): ShugyoInput {
  const prev = readShugyo(saved);
  const done = { ...prev.done };
  for (const k of SHUGYO_KINDS) done[k] = Math.max(prev.done[k], next.done[k]);
  return { ...(isAhead(prev, next) ? prev : next), done };
}
