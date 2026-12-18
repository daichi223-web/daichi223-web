// 教員画面「ランキング」タブの API（参加者の一覧と、先生による非表示）。/api/teacher の束ね口から呼ぶ。設計 = docs/ranking-design.md
//
//   GET  /api/teacher?action=listRankingMembers               → { rows: [...] }
//   POST /api/teacher  body: { action: "setRankingHidden", pid, hidden }  → { ok: true }
//
// 生徒は 学校コード＋年・組・番号（api/_usageIdentity.ts）とニックネームで見せる。メールアドレス・user_id は返さない。
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { requireScope } from "./_staffAccess.js";
import { loadIdentities, limitToSchool, type Ident } from "./_usageIdentity.js";
import { validateHidden } from "./_rankingInput.js";
import { STAGES, rankFullName } from "../src/lib/nobleData.js";
import { anonNumbers } from "../src/lib/rankingRules.js";

function fail(res: VercelResponse, e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === "PERMISSION_DENIED") return res.status(401).json({ error: "unauthorized" });
  return res.status(500).json({ error: msg });
}

type Row = {
  user_id: string;
  pid: string;
  nickname: string | null;
  visible: boolean;
  hidden_by_teacher: boolean;
  school: string;
  grade: number;
  rank_score: number;
  stage_n: number;
  post: string | null;
  created_at: string;
  updated_at: string;
  /** 修行の進み（031。まだ送られていない・列が無いときは null） */
  shugyo?: unknown;
  shugyo_at?: string | null;
};

const COLS = "user_id, pid, nickname, visible, hidden_by_teacher, school, grade, rank_score, stage_n, post, created_at, updated_at";

export async function listRankingMembers(req: VercelRequest, res: VercelResponse) {
  try {
    const { school } = await requireScope(req);
    const readPage = (cols: string, from: number) => {
      const q = supabaseAdmin.from("ranking_members").select(cols);
      return (school === null ? q : q.eq("school", school)).order("user_id", { ascending: true }).range(from, from + 999);
    };
    const members: Row[] = [];
    // 修行の列（031）が本番にまだ無いときも一覧は出す
    let cols = `${COLS}, shugyo, shugyo_at`;
    for (let from = 0; ; from += 1000) {
      let { data, error } = await readPage(cols, from);
      if (error && cols !== COLS && /shugyo/.test(error.message)) {
        cols = COLS;
        ({ data, error } = await readPage(cols, from));
      }
      if (error) return res.status(500).json({ error: error.message });
      members.push(...((data ?? []) as unknown as Row[]));
      if (!data || data.length < 1000) break;
    }

    let identity = new Map<string, Ident>();
    try {
      identity = limitToSchool(await loadIdentities(), school).identity;
    } catch {
      // 組・番号が引けなくても一覧は返す（学校・学年は表に持っている）
    }
    // 生徒の画面と同じ匿名の番号（学校・学年ごとに参加した順）
    const groups = new Map<string, Row[]>();
    for (const m of members) {
      const k = `${m.school}|${m.grade}`;
      groups.set(k, [...(groups.get(k) ?? []), m]);
    }
    const anonNo = new Map<string, number>();
    for (const g of groups.values()) {
      for (const [pid, no] of anonNumbers(g.map((m) => ({ pid: m.pid, createdAt: m.created_at })))) anonNo.set(pid, no);
    }
    const rows = members
      .map((m) => {
        const id = identity.get(m.user_id);
        return {
          pid: m.pid,
          school: m.school,
          grade: m.grade,
          cls: id?.cls ?? null,
          num: id?.num ?? null,
          nickname: m.nickname,
          anonNo: anonNo.get(m.pid) ?? null,
          stageN: m.stage_n,
          rank: rankFullName(STAGES[m.stage_n - 1]?.rank ?? ""),
          post: m.post,
          score: m.rank_score,
          visible: m.visible,
          hiddenByTeacher: m.hidden_by_teacher,
          shugyo: m.shugyo ?? null,
          shugyoAt: m.shugyo_at ?? null,
          createdAt: m.created_at,
          updatedAt: m.updated_at,
        };
      })
      .sort(
        (a, b) =>
          a.school.localeCompare(b.school) ||
          a.grade - b.grade ||
          (a.cls ?? 99) - (b.cls ?? 99) ||
          (a.num ?? 99) - (b.num ?? 99),
      );
    return res.status(200).json({ rows });
  } catch (e) {
    return fail(res, e);
  }
}

export async function setRankingHidden(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
    const { school } = await requireScope(req);
    const v = validateHidden(req.body);
    if (!v.ok) return res.status(400).json({ error: v.error });
    const q = supabaseAdmin
      .from("ranking_members")
      .update({ hidden_by_teacher: v.value.hidden, updated_at: new Date().toISOString() })
      .eq("pid", v.value.pid);
    // 学校の先生は、自分の学校の生徒だけ（ほかの学校の pid は「見つからない」と同じ返事）
    const { data, error } = await (school === null ? q : q.eq("school", school)).select("pid");
    if (error) return res.status(500).json({ error: error.message });
    if (school !== null && !data?.length) return res.status(404).json({ error: "この生徒は見つかりません" });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, e);
  }
}
