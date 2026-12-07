// 教員画面「要望」タブの API（まちがい・要望の一覧と状態の更新）。/api/teacher の束ね口から呼ぶ。
//
//   GET  /api/teacher?action=listFeedback&status=open|done|all   → { rows: [...] }（新しい順・最大200件）
//   POST /api/teacher  body: { action: "setFeedbackStatus", id, status: "open"|"done" }  → { ok: true }
//
// 送信者は 学校コード＋年・組・番号（api/_usageIdentity.ts）だけで見せる。メールアドレス・user_id は返さない。
// お試し（匿名）＝「お試し」、組・番号の無い登録＝教員（教員は組・番号を持たない）、分からなければ「不明」。
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { requireStaff } from "./_requireStaff.js";
import { loadIdentities, type Ident } from "./_usageIdentity.js";
import { senderLabel } from "./_feedbackInput.js";

const LIMIT = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(res: VercelResponse, e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === "PERMISSION_DENIED") return res.status(401).json({ error: "unauthorized" });
  return res.status(500).json({ error: msg });
}

export async function listFeedback(req: VercelRequest, res: VercelResponse) {
  try {
    await requireStaff(req);
    const status = typeof req.query.status === "string" ? req.query.status : "open";
    let q = supabaseAdmin
      .from("feedback")
      .select("id, created_at, user_id, is_guest, kind, body, page, context, status, handled_at")
      .order("created_at", { ascending: false })
      .limit(LIMIT);
    if (status === "open" || status === "done") q = q.eq("status", status);
    const { data, error } = await q;
    if (error) return res.status(500).json({ error: error.message });

    let identity = new Map<string, Ident>();
    try {
      identity = (await loadIdentities()).identity;
    } catch {
      // 送信者の名前が引けなくても一覧は返す（「不明」になる）
    }
    const rows = (data ?? []).map((r) => ({
      id: r.id,
      created_at: r.created_at,
      kind: r.kind,
      body: r.body,
      page: r.page,
      context: r.context ?? {},
      status: r.status,
      handled_at: r.handled_at,
      sender: senderLabel(!!r.is_guest, r.user_id ? identity.get(r.user_id) : undefined),
    }));
    return res.status(200).json({ rows });
  } catch (e) {
    return fail(res, e);
  }
}

export async function setFeedbackStatus(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
    await requireStaff(req);
    const b = (req.body ?? {}) as { id?: unknown; status?: unknown };
    if (typeof b.id !== "string" || !UUID.test(b.id)) return res.status(400).json({ error: "id が正しくありません" });
    if (b.status !== "open" && b.status !== "done") return res.status(400).json({ error: "status が正しくありません" });
    const { error } = await supabaseAdmin
      .from("feedback")
      .update({ status: b.status, handled_at: b.status === "done" ? new Date().toISOString() : null })
      .eq("id", b.id);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, e);
  }
}
