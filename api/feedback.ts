// /api/feedback — まちがい・要望の投稿（全ページ下部の「まちがい・要望を送る」）。
//
// POST { kind, body, page, context?, _accessToken? }  → { ok: true }
//   * 本人確認は Bearer トークン（ヘッダ、またはボディの _accessToken＝拡張機能がヘッダを落とす対策）。api/profile.ts と同じ
//   * 匿名ユーザー（お試し端末など）も受け付ける（is_guest = true）
//   * 同じ user_id が直近10分に5件以上なら 429
//   * 入力の検査は api/_feedbackInput.ts。エラー時に本文はログへ出さない
// 読み出しと状態の更新は教員画面（api/_teacher_feedback.ts）だけ。
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { isAnonymousUser } from "./_mergeTicket.js";
import { validateFeedback } from "./_feedbackInput.js";

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 5;

async function userFromRequest(req: VercelRequest): Promise<User | null> {
  const body = (req.body || {}) as { _accessToken?: string };
  let token: string | null = null;
  const h = (req.headers?.authorization || "").toString();
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (m) token = m[1];
  if (body._accessToken && typeof body._accessToken === "string") token = body._accessToken;
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

    const user = await userFromRequest(req);
    if (!user) return res.status(401).json({ error: "unauthorized" });

    const v = validateFeedback(req.body);
    if (!v.ok) return res.status(400).json({ error: v.error });

    const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
    const { count, error: cErr } = await supabaseAdmin
      .from("feedback")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", since);
    if (cErr) throw cErr;
    if ((count ?? 0) >= RATE_MAX) {
      return res.status(429).json({ error: "少し時間をおいて送ってください" });
    }

    const { error } = await supabaseAdmin.from("feedback").insert({
      user_id: user.id,
      is_guest: isAnonymousUser(user),
      kind: v.value.kind,
      body: v.value.body,
      page: v.value.page,
      context: v.value.context,
    });
    if (error) throw error;
    return res.status(200).json({ ok: true });
  } catch (e) {
    // 本文は出さない（エラーの種類だけ）
    console.error("feedback failed:", e instanceof Error ? e.message : "unknown");
    return res.status(500).json({ error: "server error" });
  }
}
