// 教員画面「ランキング」タブの API（参加者の一覧と、先生による非表示）。/api/teacher の束ね口から呼ぶ。設計 = docs/ranking-design.md
//
//   GET  /api/teacher?action=listRankingMembers               → { rows: [...] }
//   POST /api/teacher  body: { action: "setRankingHidden", pid, hidden }  → { ok: true }
//   POST /api/teacher  body: { action: "resetRankingNickname", pid, nickname }  → { ok: true }（ニックネームを外して匿名に戻す。034 の列が要る。
//        nickname＝先生の画面に出ていた名前。本人がもう変えていたら 409 で外さない）
//
// 生徒は 学校コード＋年・組・番号（api/_usageIdentity.ts）とニックネームで見せる。メールアドレス・user_id は返さない。
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { requireScope } from "./_staffAccess.js";
import { loadIdentities, limitToSchool, type Ident } from "./_usageIdentity.js";
import { RESET_KEYS_MAX, validateHidden, validateNicknameReset } from "./_rankingInput.js";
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
  nickname_reset_at?: string | null;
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
    // 修行の列（031）・ニックネームを外した時刻の列（034）が本番にまだ無いときも一覧は出す（新しい列から順に外して読み直す）
    const tries = [`${COLS}, shugyo, shugyo_at, nickname_reset_at`, `${COLS}, shugyo, shugyo_at`, COLS];
    let cols = tries[0];
    for (let from = 0; ; from += 1000) {
      let { data, error } = await readPage(cols, from);
      while (error && cols !== COLS && /shugyo|nickname_reset/.test(error.message)) {
        cols = tries[tries.indexOf(cols) + 1];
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
          // 先生がニックネームを外し、本人がまだ入れ直していない
          nicknameResetAt: m.nickname ? null : m.nickname_reset_at ?? null,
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

/**
 * ふさわしくないニックネームを外して、匿名（「匿名 N」）に戻す。生徒は一覧に残る（「非表示にする」は一覧から外す）。
 * 外した名前の鍵を残し、本人が同じ名前を入れ直せないようにする（api/ranking.ts の update・_rankingInput.ts の isResetName）。
 * だれが・どの名前を外したかは残さない（残るのは時刻と鍵だけ）。取り消しは無い。
 */
export async function resetRankingNickname(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
    const { school } = await requireScope(req);
    const v = validateNicknameReset(req.body);
    if (!v.ok) return res.status(400).json({ error: v.error });
    const CHANGED = "この生徒はニックネームを変えています。一覧を読み込み直して、いまの名前を確かめてください";
    const NO_COLUMN = "この操作の準備（データベースの更新 034）がまだ済んでいません";
    const noColumn = (e: { code?: string; message: string }) => e.code === "42703" || e.code === "PGRST204" || /nickname_reset/.test(e.message);
    const find = supabaseAdmin.from("ranking_members").select("pid, nickname, nickname_key, nickname_reset_keys").eq("pid", v.value.pid);
    // 学校の先生は、自分の学校の生徒だけ（ほかの学校の pid は「見つからない」と同じ返事）
    const { data: found, error: findErr } = await (school === null ? find : find.eq("school", school)).maybeSingle();
    if (findErr) return res.status(500).json({ error: noColumn(findErr) ? NO_COLUMN : findErr.message });
    const m = found as { pid: string; nickname: string | null; nickname_key: string | null; nickname_reset_keys: string[] | null } | null;
    if (!m) return res.status(404).json({ error: "この生徒は見つかりません" });
    // 先生が確かめた名前のままのときだけ外す（押すまでに本人が別の名前に変えていたら、その名前は外さない）
    if (!m.nickname || !m.nickname_key || m.nickname !== v.value.nickname) return res.status(409).json({ error: CHANGED });
    const now = new Date().toISOString();
    const keys = [...(m.nickname_reset_keys ?? []).filter((k) => k !== m.nickname_key), m.nickname_key].slice(-RESET_KEYS_MAX);
    const { data: done, error } = await supabaseAdmin
      .from("ranking_members")
      .update({ nickname: null, nickname_key: null, nickname_reset_at: now, nickname_reset_keys: keys, updated_at: now })
      .eq("pid", m.pid)
      // 読んでから書くまでのあいだに本人が名前を変えたら、書かない
      .eq("nickname_key", m.nickname_key)
      .select("pid");
    if (error) return res.status(500).json({ error: noColumn(error) ? NO_COLUMN : error.message });
    if (!done?.length) return res.status(409).json({ error: CHANGED });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, e);
  }
}
