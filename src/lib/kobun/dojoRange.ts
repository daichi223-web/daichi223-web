/**
 * 文法道場の「範囲」（2026-12-14。入口の改訂 S2 の X1。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S2_sugu-mondai-sekkei.md 4.1）。
 *
 * 単語の範囲（番号の from〜to。`kobun-wordRange`）に当たるものを、文法では「並び順（CURRICULUM）の上の単元の from〜to」と
 * 「教材」で持つ。画面と通信から切り離した純関数だけを置く（保存は dojoLocal.ts、1回分の決め方は todayGrammar.ts）。
 *   parseDojoRange … 端末に覚えた値を確かめる（壊れた値・知らない単元・from が to より後ろは null）
 *   rangeTopics    … 範囲の中の単元（並び順）
 *   fieldBlocks    … 分野ごとの区切り（用言・助動詞・助詞・敬語・識別）
 *   rangeWidthOf   … 範囲の幅（1単元・分野・全部・はじめ〜おわり・教材）
 *   nextDojoRange  … 「次の範囲へ」（単語の nextWordRange と同じ考え方：同じ幅で、すぐ後ろへ）
 *   rangeLabel     … 範囲の表示名（今ある分野・単元・教材の名前から組む）
 *   dojoRangeCtx   … 記録（learning_events の ctx.range）に書く短い文字列
 */
import { CURRICULUM } from "@/lib/kobun/curriculum";

export type DojoRange =
  /** 全部（並び順。始めは学び始めの出発点、無ければ最初の単元） */
  | { kind: "all" }
  /** 並び順の上の単元の範囲（両端を含む。from と to が同じなら1単元） */
  | { kind: "units"; from: string; to: string }
  /** 教材（その教材の助動詞の意味の問題だけ。公開中の教材だけ出せる） */
  | { kind: "text"; textId: string };

/** 単元の範囲（planTodayGrammar が受ける範囲。教材の範囲は planTextScope が受け持つ） */
export type DojoTopicRange = Exclude<DojoRange, { kind: "text" }>;

/** 初めての生徒の既定（全部）。先生が既定を替えるときはここだけ（設計 11節 2） */
export const DOJO_RANGE_DEFAULT: DojoRange = { kind: "all" };

/** 問題の画面（入口）と単元の一覧の経路（X2・X3 が使う。経路そのものは main.tsx が持つ） */
export const DOJO_QUIZ_PATH = "/read/grammar";
export const DOJO_LIST_PATH = "/read/grammar/list";

/** 範囲に入れられる単元（並び順。単語の単元 vocab- は入れない） */
export const DOJO_RANGE_TOPICS: readonly string[] = CURRICULUM.filter((t) => !t.startsWith("vocab-"));

/** 教材の ID の形（readLastText と同じ） */
const TEXT_ID_RE = /^[\w-]+$/;

const pos = (id: string) => CURRICULUM.indexOf(id);

/**
 * 端末に覚えた値を確かめる。正しければ必要な項目だけの新しい値、だめなら null（呼ぶ側が既定に戻す）。
 * - 文字列なら JSON として読む
 * - units：from・to が known（省略時は DOJO_RANGE_TOPICS）にあり、並び順で from が to より後ろでないこと
 * - text：教材の ID の形であること（公開中かどうかは通信が要るので、ここでは見ない。出せなければ TextScopeUnavailableError）
 */
export function parseDojoRange(raw: unknown, known: readonly string[] = DOJO_RANGE_TOPICS): DojoRange | null {
  let v: unknown = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o.kind === "all") return { kind: "all" };
  if (o.kind === "units") {
    const { from, to } = o;
    if (typeof from !== "string" || typeof to !== "string") return null;
    if (!known.includes(from) || !known.includes(to)) return null;
    if (pos(from) < 0 || pos(to) < 0 || pos(from) > pos(to)) return null;
    return { kind: "units", from, to };
  }
  if (o.kind === "text") {
    const { textId } = o;
    if (typeof textId !== "string" || !TEXT_ID_RE.test(textId)) return null;
    return { kind: "text", textId };
  }
  return null;
}

/**
 * 範囲の中の単元（topics の並びのまま）。
 * - all：topics の全部
 * - units：並び順の位置が from〜to に入る単元（from・to に問題が無くても、間の単元は入る）
 * - text：空（教材の範囲は単元で決めない）
 */
export function rangeTopics(range: DojoRange, topics: readonly string[]): string[] {
  if (range.kind === "all") return [...topics];
  if (range.kind === "text") return [];
  const a = pos(range.from);
  const b = pos(range.to);
  if (a < 0 || b < 0) return [];
  return topics.filter((t) => {
    const p = pos(t);
    return p >= a && p <= b;
  });
}

export interface DojoFieldBlock {
  /** 分野の名前（単元の索引の category のまま） */
  label: string;
  from: string;
  to: string;
}

/**
 * 分野ごとの区切り（topics の並びで、分野が最初に出た順）。from はその分野の最初の単元、to は最後の単元。
 * 分野の分からない単元（categoryOf が undefined）は入れない。
 */
export function fieldBlocks(topics: readonly string[], categoryOf: (id: string) => string | undefined): DojoFieldBlock[] {
  const out: DojoFieldBlock[] = [];
  const at = new Map<string, number>();
  for (const t of topics) {
    const c = categoryOf(t);
    if (!c) continue;
    const i = at.get(c);
    if (i === undefined) {
      at.set(c, out.length);
      out.push({ label: c, from: t, to: t });
    } else {
      out[i].to = t;
    }
  }
  return out;
}

export type DojoRangeWidth = "unit" | "field" | "all" | "custom" | "text";

/** 範囲の幅。from と to が同じなら1単元、分野の区切りとちょうど同じなら分野、それ以外の単元の範囲ははじめ〜おわり（custom） */
export function rangeWidthOf(range: DojoRange, fields: readonly DojoFieldBlock[]): DojoRangeWidth {
  if (range.kind === "all") return "all";
  if (range.kind === "text") return "text";
  if (range.from === range.to) return "unit";
  if (fields.some((f) => f.from === range.from && f.to === range.to)) return "field";
  return "custom";
}

/**
 * 「次の範囲へ」（単語の nextWordRange と同じ考え方）。topics は問題のある単元の並び（plan.topics）。
 * - 1単元：並び順で次の単元
 * - 分野：次の分野
 * - はじめ〜おわり：範囲の中の単元の数と同じ数だけ、すぐ後ろの単元へ（最後は topics の終わりで止める）
 * - 全部・教材・最後まで来たとき：null（ボタンを出さない）
 */
export function nextDojoRange(range: DojoRange, topics: readonly string[], fields: readonly DojoFieldBlock[]): DojoRange | null {
  if (range.kind !== "units") return null;
  const width = rangeWidthOf(range, fields);
  if (width === "field") {
    const i = fields.findIndex((f) => f.from === range.from && f.to === range.to);
    const next = i >= 0 ? fields[i + 1] : undefined;
    return next ? { kind: "units", from: next.from, to: next.to } : null;
  }
  const end = pos(range.to);
  const after = topics.filter((t) => pos(t) > end);
  if (!after.length) return null;
  if (width === "unit") return { kind: "units", from: after[0], to: after[0] };
  const size = rangeTopics(range, topics).length;
  if (size <= 0) return null;
  const take = after.slice(0, size);
  return { kind: "units", from: take[0], to: take[take.length - 1] };
}

/**
 * 範囲の表示名（新しい文は足さず、今ある名前から組む）。
 * - 全部：「全部」（単語の範囲のシートと同じ言い方）
 * - 教材：教材の題名（無ければ教材の ID）
 * - 1単元：単元の題名（無ければ ID）。題名にかぎかっこがあっても外側を囲まない（囲むのは呼ぶ側。quoteTitle の決まり）
 * - 分野：分野の名前
 * - はじめ〜おわり：「はじめの単元〜おわりの単元」
 */
export function rangeLabel(
  range: DojoRange,
  titleOf: (id: string) => string | undefined,
  fields: readonly DojoFieldBlock[],
  textTitle?: string,
): string {
  if (range.kind === "all") return "全部";
  if (range.kind === "text") return textTitle || range.textId;
  const t = (id: string) => titleOf(id) || id;
  const width = rangeWidthOf(range, fields);
  if (width === "unit") return t(range.from);
  if (width === "field") return fields.find((f) => f.from === range.from && f.to === range.to)!.label;
  return `${t(range.from)}〜${t(range.to)}`;
}

/** 記録の ctx.range に書く文字列（all・units:from-to・text:教材ID。設計 5.2 の GrammarToday ⑧） */
export function dojoRangeCtx(range: DojoRange): string {
  if (range.kind === "all") return "all";
  if (range.kind === "text") return `text:${range.textId}`;
  return `units:${range.from}-${range.to}`;
}
