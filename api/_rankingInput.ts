// ランキング（出世争い）の入力検査と、進みの受け取り方（純関数。api/ranking.ts とテストが使う）。設計 = docs/ranking-design.md
//
// * ニックネームの検査は src/lib/rankingRules.ts（画面と同じ決まり）
// * 段はサーバーで effectiveStage(score) から出し直す（src/lib/nobleData.ts。端末の段は信じない）
// * 官職は「その段で名乗れるもの」だけ通す（kanshokuData.ts の表＋STAGES の既定＋受領の「国名＋守／介」の形）。外れたら既定

import { STAGES, effectiveStage } from "../src/lib/nobleData.js";
import { KANSHOKU_STAGE_POSTS, ZURYO_POSTS } from "../src/lib/kanshokuData.js";
import { checkNickname, HISTORY_FROM_MS, RANK_SCORE_MAX } from "../src/lib/rankingRules.js";
import { isAhead } from "../src/lib/gyoAhead.js";

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const obj = (raw: unknown) => (raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});

// ---- update ------------------------------------------------------------------------
// 参加は自動（ランキングを開いた・進みを送ったとき）なので join は無い。ニックネームは null か空で消す（匿名に戻る）

export type UpdateInput = { nickname?: string | null; key?: string | null; visible?: boolean };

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
  if (out.nickname === undefined && out.visible === undefined) return { ok: false, error: "変えるものがありません" };
  return { ok: true, value: out };
}

// ---- 官職 -------------------------------------------------------------------------

/** 既定の官職（STAGES の post の先頭。kanshoku.ts の defaultPost と同じ） */
export function defaultPostOf(n: number): string {
  const s = STAGES[Math.min(STAGES.length, Math.max(1, n)) - 1];
  return s.post.split("・")[0];
}

const ZURYO_RE = /^[一-鿿]{2}(守|介)$/u;

/** 第 n 階で名乗れる官職か */
export function isPostOfStage(n: number, post: string): boolean {
  const s = STAGES[n - 1];
  if (!s) return false;
  if (s.post.split("・").includes(post)) return true;
  if ((KANSHOKU_STAGE_POSTS[n] ?? []).some((p) => p.name === post)) return true;
  const m = ZURYO_RE.exec(post);
  return !!m && ZURYO_POSTS.some((z) => z.n === n && z.post === m[1]);
}

/** 届いた官職がその段で名乗れるものならそのまま、だめなら既定 */
export function postFor(n: number, post: unknown): string {
  return typeof post === "string" && isPostOfStage(n, post) ? post : defaultPostOf(n);
}

// ---- progress ----------------------------------------------------------------------

export type HistoryItem = { n: number; post: string | null; atMs: number | null };
export type ProgressInput = { score: number; post: string | null; history: HistoryItem[] | null };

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
  return { ok: true, value: { score, post, history } };
}

/**
 * 送られた点数から、持つべき点数・段・官職を決める。
 *   点数 = min(送られた点数, 上限) と今までの点数の大きい方（最高値を保つ）
 *   段   = effectiveStage(点数)
 *   官職 = 送られた官職がその段で名乗れるならそれ、だめなら今までの官職（同じ段のとき）、それもだめなら既定
 */
export function planProgress(
  stored: { score: number; stageN: number; post: string | null },
  sent: { score: number; post: string | null },
  cap: number,
): { score: number; stageN: number; post: string; capped: boolean } {
  const capped = sent.score > cap;
  const score = Math.max(stored.score, Math.min(sent.score, Math.max(0, cap)));
  const stageN = effectiveStage(score).n;
  let post: string;
  if (sent.post && isPostOfStage(stageN, sent.post)) post = sent.post;
  else if (stored.stageN === stageN && stored.post && isPostOfStage(stageN, stored.post)) post = stored.post;
  else post = defaultPostOf(stageN);
  return { score, stageN, post, capped };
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
): { stage_n: number; post: string; at: string }[] {
  const fromHistory = new Map<number, HistoryItem>();
  for (const h of history ?? []) {
    const prev = fromHistory.get(h.n);
    // 同じ段が何度もあれば早い方
    if (!prev || (h.atMs != null && (prev.atMs == null || h.atMs < prev.atMs))) fromHistory.set(h.n, h);
  }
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
    const post = h?.post && isPostOfStage(n, h.post) ? h.post : n === stageN ? currentPost : defaultPostOf(n);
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
