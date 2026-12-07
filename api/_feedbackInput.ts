// まちがい・要望の入力検査（純関数。api/feedback.ts とテストが使う）。
// context は決まった鍵だけを拾い直す（未知の鍵は捨てる。値は 100 字以内の文字列か有限の数だけ）。

export const FEEDBACK_KINDS = ["mistake", "request", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_BODY_MAX = 1000;
export const FEEDBACK_PAGE_MAX = 300;
export const FEEDBACK_CONTEXT_STR_MAX = 100;

export const FEEDBACK_CONTEXT_KEYS = [
  "screen", "qid", "lemma", "wordNo", "quizType", "topicId", "drillId", "level", "textId",
] as const;

export type FeedbackContext = Record<string, string | number>;

export type FeedbackInput = { kind: FeedbackKind; body: string; page: string; context: FeedbackContext };

export function cleanContext(raw: unknown): FeedbackContext {
  const out: FeedbackContext = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const src = raw as Record<string, unknown>;
  for (const k of FEEDBACK_CONTEXT_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
    const v = src[k];
    if (typeof v === "string") {
      if (v.length > 0 && v.length <= FEEDBACK_CONTEXT_STR_MAX) out[k] = v;
    } else if (typeof v === "number" && Number.isFinite(v)) {
      out[k] = v;
    }
  }
  return out;
}

export function isValidPage(page: unknown): page is string {
  return typeof page === "string" && page.startsWith("/") && !page.startsWith("//") && page.length <= FEEDBACK_PAGE_MAX;
}

/** 検査に通れば整えた入力、だめなら理由（利用者に見せてよい短い文）を返す */
export function validateFeedback(raw: unknown): { ok: true; value: FeedbackInput } | { ok: false; error: string } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof b.kind !== "string" || !(FEEDBACK_KINDS as readonly string[]).includes(b.kind)) {
    return { ok: false, error: "種類が正しくありません" };
  }
  const body = typeof b.body === "string" ? b.body.trim() : "";
  if (body.length < 1) return { ok: false, error: "内容を書いてください" };
  if (body.length > FEEDBACK_BODY_MAX) return { ok: false, error: `${FEEDBACK_BODY_MAX}字までです` };
  if (!isValidPage(b.page)) return { ok: false, error: "ページの場所が正しくありません" };
  return { ok: true, value: { kind: b.kind as FeedbackKind, body, page: b.page, context: cleanContext(b.context) } };
}

/** 送信者の表示用の文。メールは使わない */
export function senderLabel(isGuest: boolean, ident: { school: string; grade?: number | null; cls?: number | null; num?: number | null } | undefined): string {
  if (isGuest) return "お試し";
  if (!ident) return "不明";
  if (ident.cls == null && ident.num == null) return ident.grade == null ? "教員" : `${ident.school} ${ident.grade}年`;
  const g = ident.grade != null ? `${ident.grade}年` : "";
  const c = ident.cls != null ? `${ident.cls}組` : "";
  const n = ident.num != null ? `${ident.num}番` : "";
  return `${ident.school} ${g}${c}${n}`.trim();
}
