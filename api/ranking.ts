// /api/ranking — ランキング（出世争い）（2026-12-09 ユーザー指示。設計 = docs/ranking-design.md）。
//
//   GET  /api/ranking?action=board
//        → { status: "ineligible" } | { status: "not-joined" }
//        | { status: "joined", weekStart, me, people: [{ pid, nickname, stageN, score, post, week, total, promotions: [[stageN, atISO, post]] }] }
//   POST /api/ranking { action: "join", nickname }
//   POST /api/ranking { action: "update", nickname?, visible? }
//   POST /api/ranking { action: "progress", score, stageN, post, history?: [{ n, post, at }] }
//
// * 本人確認は Bearer トークン（ヘッダ、または POST のボディの _accessToken）。api/feedback.ts と同じ
// * 参加できるのは登録した生徒だけ（匿名ユーザー・profiles の無い人・学年の無い人は 403）
// * 比べる範囲は同じ学校・同じ学年。学校コードと学年は join・update・progress のたびに本人のプロフィールから取り直す（1行の復号）
// * 返すのは pid・ニックネーム・位・点数・官職・正解数だけ。user_id・メール・組・番号は返さない
// * 位階の点数は端末から届いた値を上限（ranking_score_cap）で切り詰め、最高値を保つ。段はサーバーで出し直す
// * 正解数は ranking_correct_counts を呼び、学校|学年ごとに60秒このインスタンスのメモリに覚える
// * エラー時にニックネームなどの中身はログへ出さない
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { isAnonymousUser } from "./_mergeTicket.js";
import { getEncryptionKey, decrypt } from "./_pii.js";
import { schoolCode } from "../src/lib/schools.js";
import { weekStartJst } from "../src/lib/rankingRules.js";
import {
  validateJoin,
  validateUpdate,
  validateProgress,
  planProgress,
  planPromotions,
  tooSoon,
  defaultPostOf,
} from "./_rankingInput.js";

async function userFromRequest(req: VercelRequest): Promise<User | null> {
  const body = (req.method === "POST" ? req.body || {} : {}) as { _accessToken?: string };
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

/** 本人の学校コードと学年（参加できない人は null） */
async function schoolGradeOf(user: User): Promise<{ school: string; grade: number } | null> {
  if (isAnonymousUser(user) || !user.email) return null;
  const { data, error } = await supabaseAdmin.from("profiles").select("profile_enc, cohort").eq("id", user.id).maybeSingle();
  if (error) throw new Error(`profiles: ${error.message}`);
  if (!data?.profile_enc) return null;
  const plain = await decrypt(data.profile_enc, await getEncryptionKey());
  if (!plain) return null;
  let grade: unknown = null;
  try {
    grade = JSON.parse(plain).grade;
  } catch {
    return null;
  }
  if (typeof grade !== "number" || !Number.isInteger(grade) || grade < 1 || grade > 6) return null;
  return { school: schoolCode(data.cohort), grade };
}

type MemberRow = {
  user_id: string;
  pid: string;
  nickname: string;
  nickname_key: string;
  visible: boolean;
  hidden_by_teacher: boolean;
  school: string;
  grade: number;
  rank_score: number;
  stage_n: number;
  post: string | null;
  progress_at: string | null;
};

const MEMBER_COLS = "user_id, pid, nickname, nickname_key, visible, hidden_by_teacher, school, grade, rank_score, stage_n, post, progress_at";

async function memberOf(userId: string): Promise<MemberRow | null> {
  const { data, error } = await supabaseAdmin.from("ranking_members").select(MEMBER_COLS).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`ranking_members: ${error.message}`);
  return (data as MemberRow | null) ?? null;
}

/** 同じ学校・学年で、ほかの人が同じニックネーム（同一視した形）を使っているか */
async function nicknameTaken(school: string, grade: number, key: string, userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("ranking_members")
    .select("user_id")
    .eq("school", school)
    .eq("grade", grade)
    .eq("nickname_key", key)
    .neq("user_id", userId)
    .limit(1);
  if (error) throw new Error(`ranking_members: ${error.message}`);
  return (data ?? []).length > 0;
}

const isUniqueViolation = (e: { code?: string } | null) => e?.code === "23505";

// ---- 正解数のキャッシュ（学校|学年|週の始まり → 60秒） -------------------------------
const COUNTS_TTL_MS = 60e3;
const countsCache = new Map<string, { at: number; counts: Map<string, { week: number; total: number }> }>();

async function correctCounts(key: string, userIds: string[], weekStartIso: string) {
  const hit = countsCache.get(key);
  // 60秒以内で、いまの参加者が全員入っていればそのまま（新しく参加した人がいれば数え直す）
  if (hit && Date.now() - hit.at < COUNTS_TTL_MS && userIds.every((u) => hit.counts.has(u))) return hit.counts;
  const counts = new Map<string, { week: number; total: number }>();
  for (const u of userIds) counts.set(u, { week: 0, total: 0 });
  if (userIds.length > 0) {
    const { data, error } = await supabaseAdmin.rpc("ranking_correct_counts", { p_users: userIds, p_week_start: weekStartIso });
    if (error) throw new Error(`ranking_correct_counts: ${error.message}`);
    for (const r of (data ?? []) as { user_id: string; week: number; total: number }[]) {
      counts.set(r.user_id, { week: r.week ?? 0, total: r.total ?? 0 });
    }
  }
  countsCache.set(key, { at: Date.now(), counts });
  // 古いものを捨てる（学校×学年の数しか無いが念のため）
  if (countsCache.size > 50) {
    for (const [k, v] of countsCache) if (Date.now() - v.at > COUNTS_TTL_MS) countsCache.delete(k);
  }
  return counts;
}

// ---- 読み出し ------------------------------------------------------------------------

async function board(user: User, res: VercelResponse) {
  const me = await memberOf(user.id);
  if (!me) {
    const sg = await schoolGradeOf(user);
    return res.status(200).json({ status: sg ? "not-joined" : "ineligible" });
  }

  // 同じ学校・学年の参加者（1000行ずつ）
  const members: MemberRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("ranking_members")
      .select(MEMBER_COLS)
      .eq("school", me.school)
      .eq("grade", me.grade)
      .order("user_id", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`ranking_members: ${error.message}`);
    members.push(...((data ?? []) as MemberRow[]));
    if (!data || data.length < 1000) break;
  }
  const shown = members.filter((m) => m.user_id === me.user_id || (m.visible && !m.hidden_by_teacher));
  const ids = shown.map((m) => m.user_id);

  const nowMs = Date.now();
  const weekStart = new Date(weekStartJst(nowMs)).toISOString();
  const counts = await correctCounts(`${me.school}|${me.grade}|${weekStart}`, ids, weekStart);

  // 昇進の記録（同じ学校・学年の参加者の分。1000行ずつ）
  const promos = new Map<string, [number, string, string][]>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("ranking_promotions")
      .select("user_id, stage_n, post, at, ranking_members!inner(school, grade)")
      .eq("ranking_members.school", me.school)
      .eq("ranking_members.grade", me.grade)
      .order("user_id", { ascending: true })
      .order("stage_n", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`ranking_promotions: ${error.message}`);
    for (const r of (data ?? []) as { user_id: string; stage_n: number; post: string | null; at: string }[]) {
      const list = promos.get(r.user_id) ?? [];
      list.push([r.stage_n, new Date(r.at).toISOString(), r.post ?? defaultPostOf(r.stage_n)]);
      promos.set(r.user_id, list);
    }
    if (!data || data.length < 1000) break;
  }

  const view = (m: MemberRow) => ({
    pid: m.pid,
    nickname: m.nickname,
    stageN: m.stage_n,
    score: m.rank_score,
    post: m.post ?? defaultPostOf(m.stage_n),
    week: counts.get(m.user_id)?.week ?? 0,
    total: counts.get(m.user_id)?.total ?? 0,
    promotions: promos.get(m.user_id) ?? [],
  });

  return res.status(200).json({
    status: "joined",
    weekStart,
    me: { ...view(me), visible: me.visible, hiddenByTeacher: me.hidden_by_teacher },
    people: shown.map(view),
  });
}

// ---- 書き込み ------------------------------------------------------------------------

async function join(user: User, body: unknown, res: VercelResponse) {
  const v = validateJoin(body);
  if (!v.ok) return res.status(400).json({ error: v.error });
  const sg = await schoolGradeOf(user);
  if (!sg) return res.status(403).json({ error: "登録した生徒だけが参加できます" });
  if (await nicknameTaken(sg.school, sg.grade, v.value.key, user.id)) {
    return res.status(409).json({ error: "そのニックネームはもう使われています" });
  }
  const existing = await memberOf(user.id);
  const now = new Date().toISOString();
  const row = { nickname: v.value.nickname, nickname_key: v.value.key, school: sg.school, grade: sg.grade, updated_at: now };
  const { error } = existing
    ? await supabaseAdmin.from("ranking_members").update({ ...row, visible: true }).eq("user_id", user.id)
    : await supabaseAdmin.from("ranking_members").insert({ user_id: user.id, ...row, post: defaultPostOf(1) });
  if (isUniqueViolation(error)) return res.status(409).json({ error: "そのニックネームはもう使われています" });
  if (error) throw new Error(`ranking_members: ${error.message}`);
  return res.status(200).json({ ok: true });
}

async function update(user: User, body: unknown, res: VercelResponse) {
  const v = validateUpdate(body);
  if (!v.ok) return res.status(400).json({ error: v.error });
  const me = await memberOf(user.id);
  if (!me) return res.status(404).json({ error: "まだ参加していません" });
  const sg = await schoolGradeOf(user);
  if (!sg) return res.status(403).json({ error: "登録した生徒だけが参加できます" });
  const patch: Record<string, unknown> = { school: sg.school, grade: sg.grade, updated_at: new Date().toISOString() };
  const key = v.value.key ?? me.nickname_key;
  if (v.value.nickname !== undefined) {
    patch.nickname = v.value.nickname;
    patch.nickname_key = v.value.key;
  }
  if (v.value.visible !== undefined) patch.visible = v.value.visible;
  if (await nicknameTaken(sg.school, sg.grade, key, user.id)) {
    return res.status(409).json({ error: "そのニックネームはもう使われています" });
  }
  const { error } = await supabaseAdmin.from("ranking_members").update(patch).eq("user_id", user.id);
  if (isUniqueViolation(error)) return res.status(409).json({ error: "そのニックネームはもう使われています" });
  if (error) throw new Error(`ranking_members: ${error.message}`);
  return res.status(200).json({ ok: true });
}

async function progress(user: User, body: unknown, res: VercelResponse) {
  const nowMs = Date.now();
  const v = validateProgress(body, nowMs);
  if (!v.ok) return res.status(400).json({ error: v.error });
  const me = await memberOf(user.id);
  if (!me) return res.status(404).json({ error: "まだ参加していません" });
  if (tooSoon(me.progress_at, nowMs)) return res.status(429).json({ error: "少し時間をおいてください" });

  const { data: capRaw, error: capErr } = await supabaseAdmin.rpc("ranking_score_cap", { p_user: user.id });
  if (capErr) throw new Error(`ranking_score_cap: ${capErr.message}`);
  const cap = typeof capRaw === "number" ? capRaw : Number(capRaw ?? 0) || 0;

  const plan = planProgress({ score: me.rank_score, stageN: me.stage_n, post: me.post }, { score: v.value.score, post: v.value.post }, cap);
  const nowIso = new Date(nowMs).toISOString();
  const patch: Record<string, unknown> = {
    rank_score: plan.score,
    stage_n: plan.stageN,
    post: plan.post,
    progress_at: nowIso,
    updated_at: nowIso,
  };
  // 学年が上がった・学校が変わった（プロフィールの登録し直し）に追う。取れなければそのまま
  const sg = await schoolGradeOf(user).catch(() => null);
  if (sg && (sg.school !== me.school || sg.grade !== me.grade)) {
    patch.school = sg.school;
    patch.grade = sg.grade;
  }
  let { error } = await supabaseAdmin.from("ranking_members").update(patch).eq("user_id", user.id);
  if (isUniqueViolation(error)) {
    // 移った先の学年に同じニックネームの人がいる：学校・学年は今のままにして進みだけ入れる
    delete patch.school;
    delete patch.grade;
    ({ error } = await supabaseAdmin.from("ranking_members").update(patch).eq("user_id", user.id));
  }
  if (error) throw new Error(`ranking_members: ${error.message}`);

  // まだ記録の無い段の昇進を入れる
  const { data: done, error: dErr } = await supabaseAdmin.from("ranking_promotions").select("stage_n, at, post").eq("user_id", user.id);
  if (dErr) throw new Error(`ranking_promotions: ${dErr.message}`);
  const doneRows = (done ?? []) as { stage_n: number; at: string; post: string | null }[];
  const existing = new Map<number, number>(doneRows.map((r) => [r.stage_n, Date.parse(r.at)]));
  const rows = planPromotions(existing, plan.stageN, plan.post, v.value.history, nowMs);
  if (rows.length > 0) {
    const { error: iErr } = await supabaseAdmin
      .from("ranking_promotions")
      .upsert(rows.map((r) => ({ user_id: user.id, ...r })), { onConflict: "user_id,stage_n", ignoreDuplicates: true });
    if (iErr) throw new Error(`ranking_promotions: ${iErr.message}`);
  }
  // いまの段の官職を名乗り直したら、その段の行の官職も合わせる（図の角の文字）
  const cur = doneRows.find((r) => r.stage_n === plan.stageN);
  if (cur && cur.post !== plan.post) {
    await supabaseAdmin.from("ranking_promotions").update({ post: plan.post }).eq("user_id", user.id).eq("stage_n", plan.stageN);
  }
  return res.status(200).json({ ok: true, score: plan.score, stageN: plan.stageN, capped: plan.capped });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const action =
      (typeof req.query?.action === "string" ? req.query.action : undefined) ??
      (req.method === "POST" ? (req.body as { action?: string } | undefined)?.action : undefined);

    if (req.method === "GET") {
      if (action !== "board") return res.status(400).json({ error: "unknown action" });
    } else if (req.method === "POST") {
      if (action !== "join" && action !== "update" && action !== "progress") return res.status(400).json({ error: "unknown action" });
    } else {
      return res.status(405).json({ error: "Method Not Allowed" });
    }

    const user = await userFromRequest(req);
    if (!user) return res.status(401).json({ error: "unauthorized" });

    if (action === "board") return await board(user, res);
    if (action === "join") return await join(user, req.body, res);
    if (action === "update") return await update(user, req.body, res);
    return await progress(user, req.body, res);
  } catch (e) {
    // ニックネームなどの中身は出さない（エラーの種類だけ）
    console.error("ranking failed:", e instanceof Error ? e.message.slice(0, 200) : "unknown");
    return res.status(500).json({ error: "server error" });
  }
}
