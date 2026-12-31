// 管理画面に入れる、ほかの学校の先生（招待・一覧・停止）。/api/teacher の束ね口から呼ぶ。設計 = docs/staff-access-design.md
//
// 全校の人だけ:
//   GET  ?action=listStaff                                → { schools, staff: [...], invites: [...] }
//   POST { action: "createStaffInvite", cohort }          → { ok, token, expiresAt }（token はこのときだけ返す。表にはハッシュだけ）
//   POST { action: "revokeStaffInvite", id }              → { ok }
//   POST { action: "setStaffActive", id, active }         → { ok }
// 先生のアカウント（x-staff-token）:
//   GET  ?action=staffMe                                  → { cohort, owner } （学校の権限が無ければ cohort は null。owner＝全校の管理者）
//   POST { action: "acceptStaffInvite", token }           → { ok, cohort }
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { requireStaff } from "./_requireStaff.js";
import { isInvitableSchool, staffCohortOf, teacherUserOf } from "./_staffAccess.js";
import { isOwnerUser } from "./_ownerAccess.js";
import { SCHOOLS } from "../src/lib/schools.js";

const INVITE_DAYS = 7;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

/** だれか分かる程度に伏せる（abcdef@spec.ed.jp → abc***@spec.ed.jp） */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  return domain ? `${local.slice(0, Math.min(3, Math.ceil(local.length / 2)))}***@${domain}` : "";
}

function fail(res: VercelResponse, e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return res.status(msg === "PERMISSION_DENIED" ? 403 : 500).json({ error: msg });
}

const must = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};
const isPost = (req: VercelRequest) => (req.method || "GET").toUpperCase() === "POST";
const bodyOf = (req: VercelRequest) => (req.body ?? {}) as Record<string, unknown>;

export async function listStaff(req: VercelRequest, res: VercelResponse) {
  try {
    await requireStaff(req);
    const [access, invites] = await Promise.all([
      supabaseAdmin.from("staff_access").select("user_id, sid, cohort, active, created_at").order("created_at", { ascending: true }).then(must),
      supabaseAdmin
        .from("staff_invites")
        .select("id, cohort, created_at, expires_at")
        .is("used_at", null)
        .is("revoked_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: true })
        .then(must),
    ]);
    const staff = await Promise.all(
      (access ?? []).map(async (a) => {
        const { data } = await supabaseAdmin.auth.admin.getUserById(a.user_id);
        return { id: a.sid, cohort: a.cohort, email: maskEmail(data?.user?.email ?? ""), active: a.active, createdAt: a.created_at };
      }),
    );
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      schools: Object.keys(SCHOOLS).filter(isInvitableSchool),
      staff,
      invites: (invites ?? []).map((i) => ({ id: i.id, cohort: i.cohort, createdAt: i.created_at, expiresAt: i.expires_at })),
    });
  } catch (e) {
    return fail(res, e);
  }
}

export async function createStaffInvite(req: VercelRequest, res: VercelResponse) {
  try {
    const { actor } = await requireStaff(req);
    if (!isPost(req)) return res.status(405).json({ error: "POST only" });
    const { cohort } = bodyOf(req);
    if (!isInvitableSchool(cohort)) return res.status(400).json({ error: "この学校の先生は招待できません" });
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + INVITE_DAYS * 864e5).toISOString();
    must(await supabaseAdmin.from("staff_invites").insert({ token_hash: hashOf(token), cohort, created_by: actor, expires_at: expiresAt }));
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ ok: true, token, expiresAt });
  } catch (e) {
    return fail(res, e);
  }
}

export async function revokeStaffInvite(req: VercelRequest, res: VercelResponse) {
  try {
    await requireStaff(req);
    if (!isPost(req)) return res.status(405).json({ error: "POST only" });
    const { id } = bodyOf(req);
    if (typeof id !== "string" || !UUID.test(id)) return res.status(400).json({ error: "id が不正です" });
    const rows = must(
      await supabaseAdmin.from("staff_invites").update({ revoked_at: new Date().toISOString() }).eq("id", id).is("used_at", null).select("id"),
    );
    if (!rows?.length) return res.status(404).json({ error: "この招待は、もう使われています" });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, e);
  }
}

export async function setStaffActive(req: VercelRequest, res: VercelResponse) {
  try {
    await requireStaff(req);
    if (!isPost(req)) return res.status(405).json({ error: "POST only" });
    const { id, active } = bodyOf(req);
    if (typeof id !== "string" || !UUID.test(id) || typeof active !== "boolean") return res.status(400).json({ error: "id / active が不正です" });
    const now = new Date().toISOString();
    const rows = must(
      await supabaseAdmin.from("staff_access").update({ active, stopped_at: active ? null : now, updated_at: now }).eq("sid", id).select("sid"),
    );
    if (!rows?.length) return res.status(404).json({ error: "この先生は見つかりません" });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, e);
  }
}

export async function staffMe(req: VercelRequest, res: VercelResponse) {
  try {
    const user = await teacherUserOf(req);
    res.setHeader("Cache-Control", "no-store");
    const [cohort, owner] = user ? await Promise.all([staffCohortOf(user.id), isOwnerUser(user.id)]) : [null, false];
    return res.status(200).json({ cohort, owner });
  } catch (e) {
    return fail(res, e);
  }
}

export async function acceptStaffInvite(req: VercelRequest, res: VercelResponse) {
  try {
    if (!isPost(req)) return res.status(405).json({ error: "POST only" });
    const user = await teacherUserOf(req);
    if (!user) return res.status(403).json({ error: "先生のアカウント（@spec.ed.jp）でログインしてください" });
    const { token } = bodyOf(req);
    const cohort =
      typeof token === "string" && TOKEN.test(token)
        ? must(await supabaseAdmin.rpc("accept_staff_invite", { p_hash: hashOf(token), p_user: user.id }))
        : null;
    if (!cohort) return res.status(410).json({ error: "この招待リンクは使えません（使用済み・期限切れ・取り消し）。新しいリンクをもらってください" });
    return res.status(200).json({ ok: true, cohort });
  } catch (e) {
    return fail(res, e);
  }
}
