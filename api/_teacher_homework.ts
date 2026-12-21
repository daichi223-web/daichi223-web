// 宿題の一覧・作成と変更・進み具合（教員のみ。学校の先生は自分の学校だけ）。2026-12-21。
// 表と集計関数 = supabase/migrations/033_homework.sql、判定の決まり = src/lib/homeworkRules.ts。
//
//   GET  /api/teacher?action=listHomeworks[&cohort=default]
//        -> { cohort, rows: Homework[] }（取り下げたものも含め、締切の新しい順）
//   POST /api/teacher  body: { action: "setHomework", id?, cohort?, title, grade?, wordFrom?, wordTo?, topics?, startDate, dueDate, note? }
//        -> { ok: true, row }（id があれば直す、無ければ作る）
//   POST /api/teacher  body: { action: "setHomework", id, active: false|true }  で取り下げ・出し直し（中身は変えない）
//   GET  /api/teacher?action=homeworkProgress&id=<uuid>[&grade=1][&cls=3][&late=1]
//        -> 生徒ごとの数（学校コード・年・組・番号だけ。user_id は返さない）
//
// 進み具合に入れるのは、その宿題の学校の登録済みの生徒（学年のある人）だけ。学年は指定が無ければ宿題の対象の学年。
// 組・番号は暗号化されているので、ここで復号して生徒の ID を選び、DB 関数の p_users に渡す（利用状況と同じ）。
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { requireScope, type StaffScope } from "./_staffAccess.js";
import { loadIdentities, limitToSchool, jstStartIso } from "./_usageIdentity.js";
import { schoolCode } from "../src/lib/schools.js";
import {
  HOMEWORK_WORD_FORMATS,
  homeworkFromRow,
  homeworkInputError,
  type StudentProgress,
} from "../src/lib/homeworkRules.js";

const COLUMNS = "id, cohort, title, grade, word_from, word_to, topics, start_date, due_date, note, active, updated_at";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOPIC = /^[a-z0-9-]{1,40}$/;

/** 学校の先生は自分の学校だけ。ほかの学校を指定されたら断る（小テスト範囲と同じ） */
function cohortOf(req: VercelRequest, scope: StaffScope): string {
  const q = typeof req.query.cohort === "string" ? req.query.cohort : undefined;
  const b = (req.body as { cohort?: unknown } | undefined)?.cohort;
  const asked = (typeof b === "string" ? b : undefined) ?? q;
  if (scope.cohort !== null) {
    if (asked !== undefined && asked !== scope.cohort) throw new Error("PERMISSION_DENIED");
    return scope.cohort;
  }
  const trimmed = (asked ?? "default").trim();
  return trimmed === "" ? "default" : trimmed.slice(0, 60);
}

function fail(res: VercelResponse, e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === "PERMISSION_DENIED") return res.status(401).json({ error: "unauthorized" });
  return res.status(500).json({ error: msg });
}

/** id の宿題。学校の先生がほかの学校の宿題を指したら、無いものとして扱う */
async function findHomework(id: string, scope: StaffScope) {
  const { data, error } = await supabaseAdmin.from("homeworks").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`homeworks: ${error.message}`);
  if (!data) return null;
  if (scope.cohort !== null && data.cohort !== scope.cohort) return null;
  return data as Record<string, any>;
}

export async function listHomeworks(req: VercelRequest, res: VercelResponse) {
  try {
    const scope = await requireScope(req);
    const cohort = cohortOf(req, scope);
    const { data, error } = await supabaseAdmin
      .from("homeworks")
      .select(COLUMNS)
      .eq("cohort", cohort)
      .order("due_date", { ascending: false })
      .limit(200);
    if (error) return res.status(500).json({ error: error.message });
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ cohort, rows: (data ?? []).map(homeworkFromRow) });
  } catch (e) {
    return fail(res, e);
  }
}

const intOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};

export async function setHomework(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
    const scope = await requireScope(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const id = typeof body.id === "string" && UUID.test(body.id) ? body.id : null;
    if (body.id !== undefined && body.id !== null && !id) return res.status(400).json({ error: "invalid id" });
    const now = new Date().toISOString();

    // 取り下げ・出し直しだけの呼び出し（中身は変えない）
    if (id && typeof body.active === "boolean" && body.title === undefined) {
      const hit = await findHomework(id, scope);
      if (!hit) return res.status(404).json({ error: "not found" });
      const { data, error } = await supabaseAdmin
        .from("homeworks")
        .update({ active: body.active, updated_by: scope.actor, updated_at: now })
        .eq("id", id)
        .select(COLUMNS)
        .maybeSingle();
      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ ok: true, row: data ? homeworkFromRow(data) : null });
    }

    const topicsRaw = Array.isArray(body.topics) ? body.topics : [];
    if (!topicsRaw.every((t) => typeof t === "string" && TOPIC.test(t))) return res.status(400).json({ error: "invalid topics" });
    const input = {
      title: typeof body.title === "string" ? body.title.trim() : "",
      grade: intOrNull(body.grade),
      wordFrom: intOrNull(body.wordFrom),
      wordTo: intOrNull(body.wordTo),
      topics: [...new Set(topicsRaw as string[])],
      startDate: typeof body.startDate === "string" ? body.startDate.trim() : "",
      dueDate: typeof body.dueDate === "string" ? body.dueDate.trim() : "",
    };
    const bad = homeworkInputError(input);
    if (bad) return res.status(400).json({ error: bad });
    const note = typeof body.note === "string" && body.note.trim() !== "" ? body.note.trim().slice(0, 200) : null;
    const values = {
      title: input.title,
      grade: input.grade,
      word_from: input.wordFrom,
      word_to: input.wordTo,
      topics: input.topics,
      start_date: input.startDate,
      due_date: input.dueDate,
      note,
      updated_by: scope.actor,
      updated_at: now,
    };

    if (id) {
      const hit = await findHomework(id, scope);
      if (!hit) return res.status(404).json({ error: "not found" });
      // 学校は作ったときのまま（直すときに別の学校へ移さない）
      if (body.cohort !== undefined && cohortOf(req, scope) !== hit.cohort) return res.status(400).json({ error: "cohort cannot change" });
      const { data, error } = await supabaseAdmin.from("homeworks").update(values).eq("id", id).select(COLUMNS).maybeSingle();
      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ ok: true, row: data ? homeworkFromRow(data) : null });
    }

    const cohort = cohortOf(req, scope);
    const { data, error } = await supabaseAdmin
      .from("homeworks")
      .insert({ ...values, cohort, active: true, created_by: scope.actor })
      .select(COLUMNS)
      .maybeSingle();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ ok: true, row: data ? homeworkFromRow(data) : null });
  } catch (e) {
    return fail(res, e);
  }
}

const smallInt = (raw: unknown) => (typeof raw === "string" && /^\d{1,2}$/.test(raw.trim()) ? Number(raw.trim()) : null);

export async function homeworkProgress(req: VercelRequest, res: VercelResponse) {
  try {
    const scope = await requireScope(req);
    if ((req.method || "GET").toUpperCase() !== "GET") return res.status(405).json({ error: "GET only" });
    const id = typeof req.query.id === "string" && UUID.test(req.query.id) ? req.query.id : null;
    if (!id) return res.status(400).json({ error: "id required" });
    const row = await findHomework(id, scope);
    if (!row) return res.status(404).json({ error: "not found" });
    const hw = homeworkFromRow(row);

    // 宿題の学校の登録者だけ。先生（学年を入れていても）と学年の無い人は入れない
    const school = schoolCode(hw.cohort);
    const ids = limitToSchool(await loadIdentities(), school);
    const all = [...ids.identity].filter(([uid, x]) => x.grade != null && !ids.teachers.has(uid));
    const gradeAsked = smallInt(req.query.grade);
    const grade = gradeAsked ?? hw.grade;
    const cls = smallInt(req.query.cls);
    const late = req.query.late === "1";
    const inGrade = all.filter(([, x]) => grade == null || x.grade === grade);
    const picked = inGrade.filter(([, x]) => cls == null || x.cls === cls);

    const { data, error } = await supabaseAdmin.rpc("homework_progress", {
      p_from: jstStartIso(hw.startDate),
      p_to: late ? null : jstStartIso(hw.dueDate, 1),
      p_users: picked.map(([uid]) => uid),
      p_word_from: hw.wordFrom,
      p_word_to: hw.wordTo,
      p_topics: hw.topics,
      p_word_formats: HOMEWORK_WORD_FORMATS,
    });
    if (error) throw new Error(`homework_progress: ${error.message}`);
    const agg = (data ?? {}) as { words?: any[]; grammar?: any[]; topicTotals?: Record<string, number> };

    const byUid = new Map<string, StudentProgress>();
    const of = (uid: string) => {
      let p = byUid.get(uid);
      if (!p) byUid.set(uid, (p = { wordAnswered: 0, wordCorrect: 0, wordWrong2: 0, topics: {}, last: null }));
      return p;
    };
    const later = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);
    for (const w of agg.words ?? []) {
      const p = of(w.uid);
      p.wordAnswered = Number(w.answered) || 0;
      p.wordCorrect = Number(w.correct) || 0;
      p.wordWrong2 = Number(w.wrong2) || 0;
      p.last = later(p.last, w.last ?? null);
    }
    for (const g of agg.grammar ?? []) {
      const p = of(g.uid);
      p.topics[g.topic] = { answered: Number(g.answered) || 0, correct: Number(g.correct) || 0 };
      p.last = later(p.last, g.last ?? null);
    }

    const students = picked
      .map(([uid, x]) => ({
        school: x.school,
        grade: x.grade ?? null,
        cls: x.cls ?? null,
        num: x.num ?? null,
        ...(byUid.get(uid) ?? { wordAnswered: 0, wordCorrect: 0, wordWrong2: 0, topics: {}, last: null }),
      }))
      .sort((a, b) => (a.grade ?? 99) - (b.grade ?? 99) || (a.cls ?? 99) - (b.cls ?? 99) || (a.num ?? 999) - (b.num ?? 999));

    // 絞り込みの選択肢（その学年の組）
    const classes = [...new Set(inGrade.map(([, x]) => x.cls).filter((c): c is number => c != null))].sort((a, b) => a - b);
    const grades = [...new Set(all.map(([, x]) => x.grade).filter((g): g is number => g != null))].sort((a, b) => a - b);

    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      homework: hw,
      filter: { grade, cls, late },
      grades,
      classes,
      topicTotals: agg.topicTotals ?? {},
      students,
      piiDecrypted: ids.piiDecrypted,
      generatedAt: new Date().toISOString(),
    });
  } catch (e) {
    return fail(res, e);
  }
}
