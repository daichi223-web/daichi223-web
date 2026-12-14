// まちがい・要望の送信まわり（2026-12-07 ユーザー指示。画面は components/FeedbackLink.tsx、サーバは api/feedback.ts）。

export type FeedbackKind = 'mistake' | 'request' | 'other';
export type FeedbackContext = Partial<Record<
  'screen' | 'qid' | 'lemma' | 'wordNo' | 'quizType' | 'topicId' | 'drillId' | 'level' | 'textId',
  string | number
>>;

export const FEEDBACK_BODY_MAX = 1000;
export const FEEDBACK_PAGE_MAX = 300;

/** リンクを出さない所：教員画面・登録・お試しの入口・認証の戻り・採点テスト・印刷用の画面 */
const HIDDEN_EXACT = ['/teacher', '/account', '/guest', '/auth/callback', '/test-grading'];

export function showsFeedbackLink(pathname: string): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (HIDDEN_EXACT.some((h) => p === h || p.startsWith(h + '/'))) return false;
  if (/^\/read\/texts\/[^/]+\/print$/.test(p)) return false;
  return true;
}

// ---- いま画面に出ているもの（モジュール内の変数。React の状態にはしない） ----
let current: FeedbackContext = {};

export function setFeedbackContext(partial: FeedbackContext): void {
  current = { ...current, ...partial };
}

export function clearFeedbackContext(keys: readonly (keyof FeedbackContext)[]): void {
  if (keys.length === 0) return;
  const next = { ...current };
  for (const k of keys) delete next[k];
  current = next;
}

export function getFeedbackContext(): FeedbackContext {
  return { ...current };
}

/** 単語クイズが登録する鍵（抜けるときにまとめて消す） */
export const WORD_QUIZ_CONTEXT_KEYS = ['screen', 'qid', 'lemma', 'wordNo', 'quizType'] as const;
/** 文法ドリルが登録する鍵 */
export const DRILL_CONTEXT_KEYS = ['screen', 'topicId', 'drillId', 'level'] as const;

export function currentPage(): string {
  const { pathname, search, hash } = window.location;
  return (pathname + search + hash).slice(0, FEEDBACK_PAGE_MAX);
}

// supabase は送るときに読む（純関数のテストが接続設定なしで動くように）
async function accessToken(): Promise<string> {
  const { supabase } = await import('./supabase');
  let { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    const { data } = await supabase.auth.refreshSession();
    session = data.session;
  }
  if (!session?.access_token) throw new Error('no session');
  return session.access_token;
}

export class FeedbackError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** 送る。429 のときはサーバの文言を持った FeedbackError を投げる */
export async function sendFeedback(input: { kind: FeedbackKind; body: string }): Promise<void> {
  const payload = { kind: input.kind, body: input.body, page: currentPage(), context: getFeedbackContext() };
  const post = (token: string) => fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...payload, _accessToken: token }),
  });
  let resp = await post(await accessToken());
  if (resp.status === 401) {
    const { supabase } = await import('./supabase');
    const { data } = await supabase.auth.refreshSession();
    if (data.session?.access_token) resp = await post(data.session.access_token);
  }
  if (!resp.ok) {
    const json = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new FeedbackError(resp.status, json.error || `サーバエラー（${resp.status}）`);
  }
}

// ---- 教員画面「要望」タブの表示用 ----
const SCREEN_LABEL: Record<string, string> = { "word-quiz": "単語クイズ", "grammar-drill": "文法ドリル", "grammar-card": "文法カード" };

/** 添えられた情報を人が読める1行にする（鍵の無いものは出さない） */
export function describeContext(c: Record<string, string | number>): string {
  const parts: string[] = [];
  if (c.screen) parts.push(SCREEN_LABEL[String(c.screen)] ?? String(c.screen));
  if (c.wordNo != null || c.lemma) parts.push(`No.${c.wordNo ?? "?"} ${c.lemma ?? ""}`.trim());
  if (c.qid) parts.push(`qid ${c.qid}`);
  if (c.quizType) parts.push(`形式 ${c.quizType}`);
  if (c.topicId) parts.push(`単元 ${c.topicId}`);
  if (c.drillId) parts.push(`問題 ${c.drillId}`);
  if (c.level != null) parts.push(`Lv${c.level}`);
  if (c.textId) parts.push(`教材 ${c.textId}`);
  return parts.join(" / ");
}
