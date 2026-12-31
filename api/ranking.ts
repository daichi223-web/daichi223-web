// /api/ranking — ランキング（出世争い）（2026-12-09 ユーザー指示。設計 = docs/ranking-design.md）。
//
//   GET  /api/ranking?action=board
//        → { status: "ineligible" }
//        | { status: "viewer", school, grade, grades, weekStart, people }（先生。見るだけ。?grade= で学年を選ぶ）
//        | { status: "joined", weekStart, me, people: [{ pid, nickname, stageN, score, post, week, total, promotions: [[stageN, atISO, post]] }] }
//   GET  /api/ranking?action=bond&teacher=<いま選んでいる先生>（先生との親しさの、これまでの日数。本人の分だけ）
//   GET  /api/ranking?action=summary（ホームの1行。2026-12-15 ユーザー指示「みんなの頑張りをホームに」・競争をあおらない形）
//        → { status: "ineligible" } | { status: "joined", weekStart, entryYear, week, kyoto: { members, total, atLeast }, shukke }
//          | { status: "viewer", weekStart, myGrade, cohorts: [{ entryYear, grade, kyoto }] }（先生。自分の学校の1〜3年の代。myGrade＝先生の登録の学年）
//          week＝自分の今週の正解数。kyoto＝同じ学校・同じ入学年度の代（出家・先生が隠した人も含む）の登録者数・累計の正解数の
//          合計・「累計 k 問以上の人数」（京都の段階＝src/lib/kyoto.ts）。順位・ほかの人の数・名前は返さない
//   POST /api/ranking { action: "update", nickname?（null か空で匿名に戻す）, visible?, badge?（名前の横に出す称号。null＝おまかせ・"none"＝付けない） }
//   update の futatsuna?＝二つ名（{ mae, ato }。null で外す。言葉 = src/lib/rankingFutatsuna.ts）。board の people[].futatsuna・me.futatsunaChoice
//   board の people[].badge＝名前の横に出す称号、me.badges＝持っている称号、best＝この学年の人の1週間の最高、
//   records.week[].close＝名勝負の週（2026-12-30 生徒の要望・ユーザー決定。決まり = src/lib/rankingBadges.ts）
//        先生が外した名前（034 の nickname_reset_keys）と同じ名前は 409。board の me.nicknameReset＝先生が外し、まだ入れ直していない
//
// * 参加は自動（2026-12-09 ユーザー指示「基本全員参加。匿名で。ニックネームを入れたら名前が変わる」）：
//   登録した生徒は、board を開いた・progress を送った・update したときに行ができる（ensureMember）。
//   ニックネームが無い人の nickname は「匿名 N」（N = 同じ学校・学年で参加した順。rankingRules.ts の anonNumbers）で返す
//   POST /api/ranking { action: "progress", score, stageN, post, sugata?: "tenjo" | "miyazukae" | null, history?: [{ n, post, at }] }
//
// * 本人確認は Bearer トークン（ヘッダ、または POST のボディの _accessToken）。api/feedback.ts と同じ
// * 参加できるのは登録した生徒だけ（匿名ユーザー・profiles の無い人・学年の無い人は 403）
// * 比べる範囲は同じ学校・同じ学年。学校コードと学年は 参加・update・progress のたびに本人のプロフィールから取り直す（1行の復号）
// * 返すのは pid・ニックネーム・位・点数・官職・正解数だけ。user_id・メールは返さない。
//   組・番号は先生（viewer）の返事にだけ付ける（2026-12-11 ユーザー指示「教員は何組何番かわかるようにして」）。生徒の返事には付けない
// * 位階の点数は端末から届いた値を上限（ranking_score_cap）で切り詰め、最高値を保つ。段はサーバーで出し直す
// * 正解数は ranking_correct_counts を呼び、学校|学年ごとに60秒このインスタンスのメモリに覚える
// * エラー時にニックネームなどの中身はログへ出さない
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { isAnonymousUser } from "./_mergeTicket.js";
import { requireStaff } from "./_requireStaff.js";
import { isOwnerUser } from "./_ownerAccess.js";
import { staffCohortOf } from "./_staffAccess.js";
import { getEncryptionKey, decrypt } from "./_pii.js";
import { schoolCode, isTeacherEmail } from "../src/lib/schools.js";
import { bonusWeeks, weekBonusOf, weekStartJst, monthStartJst, prevMonthStartJst, jstDateKey, jstDateMs, recordPlaces, anonNumbers, displayName } from "../src/lib/rankingRules.js";
import {
  validateUpdate,
  isResetName,
  validateShugyo,
  mergeShugyo,
  startShugyo,
  validateProgress,
  planProgress,
  planPromotions,
  planReposts,
  tooSoon,
  defaultPostOf,
} from "./_rankingInput.js";
import { badgesByUser, bestWeek, meishobuWeeks, shownBadge, type Badge, type RecordIn } from "../src/lib/rankingBadges.js";
import { ATO_WORDS, MAE_WORDS, futatsunaText, ownsAto, ownsMae, parseFutatsuna, saveFutatsuna, type FutatsunaChoice } from "../src/lib/rankingFutatsuna.js";
import { effectiveStage, shugyoStageN } from "../src/lib/nobleData.js";
import { sunrises } from "../src/lib/jikoku.js";
import { KYOTO_EACH_THRESHOLDS, entryYearOf, gradeOfEntryYear, type KyotoTally } from "../src/lib/kyoto.js";
import { pastBondsOf, type AnswerRow } from "../src/lib/teacherBondDays.js";

/** 先生との親しさの日数を出すときに読む回答の上限（新しい順） */
const BOND_ROWS_MAX = 30000;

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
type Viewer = { kind: "student"; school: string; grade: number } | { kind: "teacher"; school: string; grade: number | null };

/**
 * ランキングでの立場：学年のある生徒＝参加者、先生（@spec.ed.jp かプロフィールの role が teacher）＝見るだけ。
 * 先生は学年を入れていても参加者にしない（2026-12-09 ユーザー決定「先生は見るだけで入れる」）。それ以外は null
 */
async function viewerOf(user: User): Promise<Viewer | null> {
  if (isAnonymousUser(user) || !user.email) return null;
  const { data, error } = await supabaseAdmin.from("profiles").select("profile_enc, cohort").eq("id", user.id).maybeSingle();
  if (error) throw new Error(`profiles: ${error.message}`);
  if (!data?.profile_enc) return null;
  const plain = await decrypt(data.profile_enc, await getEncryptionKey());
  if (!plain) return null;
  let o: { grade?: unknown; role?: unknown } = {};
  try {
    o = JSON.parse(plain) ?? {};
  } catch {
    return null;
  }
  const g = o.grade;
  const grade = typeof g === "number" && Number.isInteger(g) && g >= 1 && g <= 6 ? g : null;
  const school = schoolCode(data.cohort);
  if (o.role === "teacher" || isTeacherEmail(user.email)) return { kind: "teacher", school, grade };
  return grade === null ? null : { kind: "student", school, grade };
}

/**
 * 先生の画面に組・番号を出してよいか。出すのは、招待されて自分の学校を見る先生（表 staff_access）と、
 * 全校の管理者（表 staff_owners）、同じ端末で教員画面にログインしている人（Cookie）だけ。メールの形とプロフィールの role は、出す理由にしない
 */
async function maySeeClassNumbers(req: VercelRequest, user: User, school: string): Promise<boolean> {
  const owner = await requireStaff({ method: "GET", headers: { cookie: req.headers?.cookie } }).then(() => true, () => false);
  if (owner || (await isOwnerUser(user.id).catch(() => false))) return true;
  const cohort = await staffCohortOf(user.id).catch(() => null);
  return cohort !== null && schoolCode(cohort) === school;
}

/** 先生の画面に出す、生徒の組・番号（読めない人は入れない）。出ている人の分だけ復号する */
async function classNumbersOf(userIds: string[]): Promise<Map<string, { cls: number | null; num: number | null }>> {
  const out = new Map<string, { cls: number | null; num: number | null }>();
  if (userIds.length === 0) return out;
  const key = await getEncryptionKey();
  const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);
  for (let i = 0; i < userIds.length; i += 200) {
    const { data, error } = await supabaseAdmin.from("profiles").select("id, profile_enc").in("id", userIds.slice(i, i + 200));
    if (error) throw new Error(`profiles: ${error.message}`);
    for (const p of (data ?? []) as { id: string; profile_enc: string | null }[]) {
      if (!p.profile_enc) continue;
      const plain = await decrypt(p.profile_enc, key);
      if (!plain) continue;
      try {
        const o = JSON.parse(plain) ?? {};
        out.set(p.id, { cls: int(o.class), num: int(o.number) });
      } catch {
        // 読めない人は組・番号なしで出す
      }
    }
  }
  return out;
}

/** 参加できる生徒の学校・学年（先生・学年の無い人は null） */
async function schoolGradeOf(user: User): Promise<{ school: string; grade: number } | null> {
  const v = await viewerOf(user);
  return v?.kind === "student" ? { school: v.school, grade: v.grade } : null;
}

type MemberRow = {
  user_id: string;
  pid: string;
  nickname: string | null;
  nickname_key: string | null;
  visible: boolean;
  hidden_by_teacher: boolean;
  school: string;
  grade: number;
  /** 入学年度（030。京都＝src/lib/kyoto.ts の代）。流す前の行・古い行は null */
  entry_year: number | null;
  rank_score: number;
  stage_n: number;
  post: string | null;
  progress_at: string | null;
  created_at: string;
};

const MEMBER_COLS = "user_id, pid, nickname, nickname_key, visible, hidden_by_teacher, school, grade, entry_year, rank_score, stage_n, post, progress_at, created_at";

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

/** 参加の行を返す。まだ無ければ、登録した生徒なら匿名（ニックネームなし）で作る。参加できない人は null */
/**
 * 登録し直した学校・学年へ移す（2026-12-09 ユーザー指示「学年が上がったらもう一度学年を登録」＝登録の画面の「登録し直す」）。
 * 移った先の学年に同じニックネームの人がいれば、ニックネームを外して匿名で移す（元の学年には残さない）。
 * プロフィールが読めない・参加できない形になったときは、そのままにする
 */
async function followSchoolGrade(user: User, me: MemberRow): Promise<MemberRow> {
  const sg = await schoolGradeOf(user).catch(() => null);
  if (!sg || (sg.school === me.school && sg.grade === me.grade)) return me;
  // 学年が変わったら入学年度も決め直す（京都の代。進級で登録し直したときは同じ年度になる）
  let patch: Record<string, unknown> = { school: sg.school, grade: sg.grade, entry_year: entryYearOf(sg.grade), updated_at: new Date().toISOString() };
  let { error } = await supabaseAdmin.from("ranking_members").update(patch).eq("user_id", user.id);
  if (isUniqueViolation(error)) {
    patch = { ...patch, nickname: null, nickname_key: null };
    ({ error } = await supabaseAdmin.from("ranking_members").update(patch).eq("user_id", user.id));
  }
  if (error) throw new Error(`ranking_members: ${error.message}`);
  return { ...me, ...patch } as MemberRow;
}

async function ensureMember(user: User): Promise<MemberRow | null> {
  const me = await memberOf(user.id);
  if (me) return await followSchoolGrade(user, me);
  const sg = await schoolGradeOf(user);
  if (!sg) return null;
  const { error } = await supabaseAdmin
    .from("ranking_members")
    .insert({ user_id: user.id, school: sg.school, grade: sg.grade, entry_year: entryYearOf(sg.grade), post: defaultPostOf(1) });
  // 同時に2回作ろうとした（板と進みが同時に届いた）ときは、先にできた行を使う
  if (error && !isUniqueViolation(error)) throw new Error(`ranking_members: ${error.message}`);
  return await memberOf(user.id);
}

// ---- 正解数のキャッシュ（学校|学年|週の始まり → 60秒） -------------------------------
const COUNTS_TTL_MS = 60e3;
type Counts = { week: number; month: number; total: number };
const countsCache = new Map<string, { at: number; counts: Map<string, Counts> }>();

async function correctCounts(key: string, userIds: string[], weekStartIso: string, monthStartIso: string) {
  const hit = countsCache.get(key);
  // 60秒以内で、いまの参加者が全員入っていればそのまま（新しく参加した人がいれば数え直す）
  if (hit && Date.now() - hit.at < COUNTS_TTL_MS && userIds.every((u) => hit.counts.has(u))) return hit.counts;
  const counts = new Map<string, Counts>();
  for (const u of userIds) counts.set(u, { week: 0, month: 0, total: 0 });
  if (userIds.length > 0) {
    const { data, error } = await supabaseAdmin.rpc("ranking_correct_counts_v2", {
      p_users: userIds,
      p_week_start: weekStartIso,
      p_month_start: monthStartIso,
    });
    if (error) throw new Error(`ranking_correct_counts_v2: ${error.message}`);
    for (const r of (data ?? []) as { user_id: string; week: number; month: number; total: number }[]) {
      counts.set(r.user_id, { week: r.week ?? 0, month: r.month ?? 0, total: r.total ?? 0 });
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

/** 学校・学年の板（selfId の人は「出ない」・非表示でも入れる） */
// ---- 登録済みの生徒は全員並べる（2026-12-09 ユーザー指示「参加してなくても匿名のランキングを見せる」「参加を必要としない」） ----
// 学年は暗号化したプロフィールの中にしか無いので、全員分を復号して、同じ学校・学年の生徒で行の無い人に匿名の行を作る。
// 先生（role teacher・@spec.ed.jp）と学年の無い人は入れない。重いので学校|学年ごとに10分に1回（このインスタンスのメモリ）
const BACKFILL_TTL_MS = 10 * 60e3;
const backfilledAt = new Map<string, number>();

async function backfillMembers(): Promise<void> {
  // 速くするため（2026-12-09 ユーザー「ランキングの読み込みに時間がかかる」）：行がまだ無い人のプロフィールだけを復号し、
  // 学校・学年を問わず全員分の行を一度に作る。2回目からは行の無い人（新しく登録した人・学年の無い人・先生）だけを見る
  const key = "all";
  const last = backfilledAt.get(key) ?? 0;
  if (Date.now() - last < BACKFILL_TTL_MS) return;
  backfilledAt.set(key, Date.now());
  try {
    const have = new Set<string>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabaseAdmin.from("ranking_members").select("user_id").order("user_id", { ascending: true }).range(from, from + 999);
      if (error) throw new Error(`ranking_members: ${error.message}`);
      for (const r of (data ?? []) as { user_id: string }[]) have.add(r.user_id);
      if (!data || data.length < 1000) break;
    }
    const ids: { id: string; cohort: string | null }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabaseAdmin.from("profiles").select("id, cohort").not("profile_enc", "is", null).order("id", { ascending: true }).range(from, from + 999);
      if (error) throw new Error(`profiles: ${error.message}`);
      ids.push(...((data ?? []) as typeof ids));
      if (!data || data.length < 1000) break;
    }
    const missing = ids.filter((p) => !have.has(p.id));
    if (missing.length === 0) return;
    const encKey = await getEncryptionKey();
    const rows: { user_id: string; school: string; grade: number; entry_year: number; post: string }[] = [];
    for (let i = 0; i < missing.length; i += 200) {
      const { data, error } = await supabaseAdmin.from("profiles").select("id, profile_enc, cohort").in("id", missing.slice(i, i + 200).map((p) => p.id));
      if (error) throw new Error(`profiles: ${error.message}`);
      for (const pr of (data ?? []) as { id: string; profile_enc: string | null; cohort: string | null }[]) {
        if (!pr.profile_enc) continue;
        const plain = await decrypt(pr.profile_enc, encKey);
        if (!plain) continue;
        try {
          const o = JSON.parse(plain) as { grade?: unknown; role?: unknown; email?: unknown };
          if (o.role === "teacher" || (typeof o.email === "string" && isTeacherEmail(o.email))) continue;
          const g = typeof o.grade === "number" && Number.isInteger(o.grade) && o.grade >= 1 && o.grade <= 6 ? o.grade : null;
          if (g === null) continue;
          rows.push({ user_id: pr.id, school: schoolCode(pr.cohort), grade: g, entry_year: entryYearOf(g), post: defaultPostOf(1) });
        } catch {
          // 読めないプロフィールは飛ばす
        }
      }
    }
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const { error } = await supabaseAdmin.from("ranking_members").upsert(chunk, { onConflict: "user_id", ignoreDuplicates: true });
      if (!error) continue;
      // 1件でも入らない行（消えたアカウントのプロフィールなど）があると全部止まるので、1人ずつ入れ直して入る人だけ入れる
      for (const r of chunk) {
        const { error: e1 } = await supabaseAdmin.from("ranking_members").upsert(r, { onConflict: "user_id", ignoreDuplicates: true });
        if (e1) console.error("[ranking] backfill row", e1.message);
      }
    }
  } catch (e) {
    // 作れなくても板は出す（次の機会に作り直す）
    backfilledAt.delete(key);
    console.error("[ranking] backfill", e instanceof Error ? e.message : e);
  }
}

// ---- 週間・月間の上位10人の記録（2026-12-09 ユーザー指示「週間、月間単語上位10名は記録として残しておく」） ----
// 週・月が終わったあと、最初に板が読まれたときに決めて残す（同じ期間は1回だけ＝ranking_record_periods）。
// 板が読まれないまま何週か過ぎても取りこぼさないよう、直近 RECORD_LOOKBACK_* の期間のうち未決のものを決める。
// 数える人は、いまその学校・学年にいる参加者（出家した人・先生が非表示にした人も数え、見せるときに名前を伏せる）
const RECORDS_FROM_MS = jstDateMs("2026-11-01"); // これより前の期間は決めない（ランキングを始めた月）
const RECORD_LOOKBACK_WEEKS = 8;
const RECORD_LOOKBACK_MONTHS = 3;
const RECORD_SHOW_WEEKS = 8;
const RECORD_SHOW_MONTHS = 6;
const WEEK_MS = 7 * 864e5;
const recordsCheckedAt = new Map<string, string>(); // 学校|学年 → 決め終えた今の週|月

type Period = "week" | "month";

async function closeRecords(school: string, grade: number, userIds: string[], weekStartMs: number, monthStartMs: number) {
  const key = `${school}|${grade}`;
  const stamp = `${weekStartMs}|${monthStartMs}`;
  if (recordsCheckedAt.get(key) === stamp) return;
  // 新しい期間を決めるかもしれないので、称号の材料の控えを捨てる
  schoolRecordsCache.delete(school);
  try {
    // 決めるべき期間（終わったもの）
    const want: { period: Period; from: number; to: number }[] = [];
    for (let i = 1, to = weekStartMs; i <= RECORD_LOOKBACK_WEEKS; i++, to -= WEEK_MS) {
      const from = to - WEEK_MS;
      if (from < RECORDS_FROM_MS) break;
      want.push({ period: "week", from, to });
    }
    for (let i = 1, to = monthStartMs; i <= RECORD_LOOKBACK_MONTHS; i++) {
      const from = prevMonthStartJst(to);
      if (from < RECORDS_FROM_MS) break;
      want.push({ period: "month", from, to });
      to = from;
    }
    const { data: done, error } = await supabaseAdmin
      .from("ranking_record_periods")
      .select("period, period_start")
      .eq("school", school)
      .eq("grade", grade);
    if (error) throw new Error(`ranking_record_periods: ${error.message}`);
    const closed = new Set(((done ?? []) as { period: string; period_start: string }[]).map((r) => `${r.period}|${r.period_start}`));
    for (const w of want) {
      const start = jstDateKey(w.from);
      if (closed.has(`${w.period}|${start}`)) continue;
      // 先に期間の印を入れる。入らなかった（ほかのインスタンスが先に決めた）ら飛ばす
      const { data: claimed, error: e1 } = await supabaseAdmin
        .from("ranking_record_periods")
        .upsert({ school, grade, period: w.period, period_start: start }, { onConflict: "school,grade,period,period_start", ignoreDuplicates: true })
        .select("period_start");
      if (e1) throw new Error(`ranking_record_periods: ${e1.message}`);
      if (!claimed || claimed.length === 0) continue;
      if (userIds.length === 0) continue;
      const { data: rows, error: e2 } = await supabaseAdmin.rpc("ranking_window_counts", {
        p_users: userIds,
        p_from: new Date(w.from).toISOString(),
        p_to: new Date(w.to).toISOString(),
      });
      if (e2) {
        // 数えられなかったら印を外し、次の機会に決め直す
        await supabaseAdmin.from("ranking_record_periods").delete().match({ school, grade, period: w.period, period_start: start });
        throw new Error(`ranking_window_counts: ${e2.message}`);
      }
      const top = recordPlaces(((rows ?? []) as { user_id: string; n: number }[]).map((r) => ({ id: r.user_id, n: r.n })));
      if (top.length === 0) continue;
      const { error: e3 } = await supabaseAdmin.from("ranking_records").insert(
        top.map((r) => ({ school, grade, period: w.period, period_start: start, user_id: r.id, place: r.place, correct: r.n })),
      );
      if (e3) {
        await supabaseAdmin.from("ranking_record_periods").delete().match({ school, grade, period: w.period, period_start: start });
        throw new Error(`ranking_records: ${e3.message}`);
      }
    }
    recordsCheckedAt.set(key, stamp);
  } catch (e) {
    // 記録が決められなくても板は出す（次の機会に決め直す）
    console.error("[ranking] records", e instanceof Error ? e.message : e);
  }
}

type RecordRow = { place: number; name: string; correct: number; mine: boolean };
/** close＝名勝負の週（'tie' は1位が同じ数で並んだ週）。src/lib/rankingBadges.ts の meishobuWeeks */
type RecordPeriod = { start: string; rows: RecordRow[]; close?: "close" | "tie" };

// ---- 称号（バッジ）（2026-12-30 生徒の要望・ユーザー決定。決まり = src/lib/rankingBadges.ts） ----
// 材料は、その学校の上位10人の記録の全部（学年が上がる前の分も数えるので、学年では絞らない）。
// 記録は週・月が終わったときにしか増えないので、学校ごとに5分このインスタンスのメモリに覚える。
// 読めなかったら空（称号なしで板を出す）
const SCHOOL_RECORDS_TTL_MS = 5 * 60e3;
const schoolRecordsCache = new Map<string, { at: number; rows: RecordIn[] }>();

async function schoolRecords(school: string): Promise<RecordIn[]> {
  const hit = schoolRecordsCache.get(school);
  if (hit && Date.now() - hit.at < SCHOOL_RECORDS_TTL_MS) return hit.rows;
  try {
    const rows: RecordIn[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabaseAdmin
        .from("ranking_records")
        .select("grade, period, period_start, user_id, place, correct")
        .eq("school", school)
        .order("period_start", { ascending: true })
        .order("grade", { ascending: true })
        .order("period", { ascending: true })
        .order("user_id", { ascending: true })
        .range(from, from + 999);
      if (error) throw new Error(`ranking_records: ${error.message}`);
      for (const r of (data ?? []) as { grade: number; period: string; period_start: string; user_id: string; place: number; correct: number }[]) {
        rows.push({ school, grade: r.grade, period: r.period, start: r.period_start, userId: r.user_id, place: r.place, correct: r.correct });
      }
      if (!data || data.length < 1000) break;
    }
    schoolRecordsCache.set(school, { at: Date.now(), rows });
    return rows;
  } catch (e) {
    console.error("[ranking] badges", e instanceof Error ? e.message : e);
    return [];
  }
}

/**
 * 本人が選んだ称号（035 の列 badge）・二つ名（036 の列 futatsuna）。列がまだ無い（42703）・読めないときは、だれも選んでいないのと同じ
 * （称号は全員おまかせ、二つ名は出ない）。列ごとに別々に読む（片方の列だけ無いときに、もう片方まで読めなくならないように）
 */
async function memberChoices(school: string, grade: number, col: "badge" | "futatsuna"): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const { data, error } = await supabaseAdmin
    .from("ranking_members")
    .select(`user_id, ${col}`)
    .eq("school", school)
    .eq("grade", grade)
    .not(col, "is", null)
    .limit(5000);
  if (error) {
    if (error.code !== "42703") console.error(`[ranking] ${col} choice`, error.message);
    return out;
  }
  for (const r of (data ?? []) as unknown as Record<string, string | null>[]) {
    const v = r[col];
    if (v) out.set(r.user_id as string, v);
  }
  return out;
}

/** これまでの記録（新しい順）。名前は今のニックネーム、出家した人・先生が非表示にした人は伏せる */
async function readRecords(
  school: string,
  grade: number,
  selfId: string | null,
  anonNo: Map<string, number>,
): Promise<{ week: RecordPeriod[]; month: RecordPeriod[] }> {
  const out: { week: RecordPeriod[]; month: RecordPeriod[] } = { week: [], month: [] };
  try {
    await Promise.all((["week", "month"] as const).map(async (period) => {
      const limit = period === "week" ? RECORD_SHOW_WEEKS : RECORD_SHOW_MONTHS;
      const { data: ps, error } = await supabaseAdmin
        .from("ranking_record_periods")
        .select("period_start")
        .eq("school", school)
        .eq("grade", grade)
        .eq("period", period)
        .order("period_start", { ascending: false })
        .limit(limit);
      if (error) throw new Error(`ranking_record_periods: ${error.message}`);
      const starts = ((ps ?? []) as { period_start: string }[]).map((r) => r.period_start);
      if (starts.length === 0) return;
      const { data, error: e2 } = await supabaseAdmin
        .from("ranking_records")
        .select("period_start, place, correct, user_id, ranking_members(pid, nickname, visible, hidden_by_teacher)")
        .eq("school", school)
        .eq("grade", grade)
        .eq("period", period)
        .in("period_start", starts)
        .order("place", { ascending: true });
      if (e2) throw new Error(`ranking_records: ${e2.message}`);
      type Rec = {
        period_start: string;
        place: number;
        correct: number;
        user_id: string;
        ranking_members: { pid: string; nickname: string | null; visible: boolean; hidden_by_teacher: boolean } | null;
      };
      const by = new Map<string, RecordRow[]>();
      for (const r of (data ?? []) as unknown as Rec[]) {
        const m = r.ranking_members;
        const mine = r.user_id === selfId;
        let name: string;
        if (!m) name = "匿名";
        else if (mine) name = displayName(m.nickname, anonNo.get(m.pid));
        else if (m.hidden_by_teacher) name = displayName(null, anonNo.get(m.pid));
        else if (!m.visible) name = "出家した人";
        else name = displayName(m.nickname, anonNo.get(m.pid));
        const list = by.get(r.period_start) ?? [];
        list.push({ place: r.place, name: name === "匿名 0" ? "匿名" : name, correct: r.correct, mine });
        by.set(r.period_start, list);
      }
      out[period] = starts.map((start) => ({ start, rows: by.get(start) ?? [] }));
    }));
  } catch (e) {
    console.error("[ranking] read records", e instanceof Error ? e.message : e);
  }
  return out;
}

// ---- 位がまだ届いていない人の推定（2026-12-09 ユーザー指摘「人数少なくない？」→ おすすめを承認） ----
// 位の点数は端末が計算して送るので、アプリの新しい版を開くまで届かない。届いていない人（progress_at が null）だけ、
// DB の word_stats・srs_state から端末と同じ決まりで★を出して合計する（028 の ranking_estimate_scores。記述・多義語の
// 正解の回数は端末にしか無いので入らず、1語★5まで＝実際より低めに出ることがある）。本人が開けば端末の点数に置き換わる。
// 学校|学年ごとに10分に1回（このインスタンスのメモリ）。推定できなくても板は出す
const ESTIMATE_TTL_MS = 10 * 60e3;
const estimatedAt = new Map<string, number>();

async function estimateUnsynced(school: string, grade: number, members: MemberRow[]): Promise<void> {
  const key = `${school}|${grade}`;
  if (Date.now() - (estimatedAt.get(key) ?? 0) < ESTIMATE_TTL_MS) return;
  estimatedAt.set(key, Date.now());
  const unsynced = members.filter((m) => m.progress_at === null);
  if (unsynced.length === 0) return;
  try {
    const { data, error } = await supabaseAdmin.rpc("ranking_estimate_scores", { p_users: unsynced.map((m) => m.user_id) });
    if (error) throw new Error(`ranking_estimate_scores: ${error.message}`);
    const est = new Map(((data ?? []) as { user_id: string; score: number }[]).map((r) => [r.user_id, Math.max(0, Math.min(3960, r.score | 0))]));
    const changes: { user_id: string; rank_score: number; stage_n: number; post: string }[] = [];
    for (const m of unsynced) {
      const score = est.get(m.user_id) ?? 0;
      const stageN = effectiveStage(score).n;
      const post = defaultPostOf(stageN);
      if (m.rank_score === score && m.stage_n === stageN && (m.post ?? "") === post) continue;
      changes.push({ user_id: m.user_id, rank_score: score, stage_n: stageN, post });
    }
    if (changes.length === 0) return;
    const { error: e2 } = await supabaseAdmin.rpc("ranking_set_estimates", { p: changes });
    if (e2) throw new Error(`ranking_set_estimates: ${e2.message}`);
    // この板にもすぐ出す
    const byId = new Map(changes.map((c) => [c.user_id, c]));
    for (const m of members) {
      const c = byId.get(m.user_id);
      if (c && m.progress_at === null) {
        m.rank_score = c.rank_score;
        m.stage_n = c.stage_n;
        m.post = c.post;
      }
    }
  } catch (e) {
    estimatedAt.delete(key);
    console.error("[ranking] estimate", e instanceof Error ? e.message : e);
  }
}

async function readBoard(school: string, grade: number, selfId: string | null) {
  await backfillMembers();

  // 同じ学校・学年の参加者（1000行ずつ）
  const members: MemberRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("ranking_members")
      .select(MEMBER_COLS)
      .eq("school", school)
      .eq("grade", grade)
      .order("user_id", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`ranking_members: ${error.message}`);
    members.push(...((data ?? []) as MemberRow[]));
    if (!data || data.length < 1000) break;
  }
  // 位がまだ届いていない人の位を学習の記録から推定する（届いた人には触れない）
  await estimateUnsynced(school, grade, members);
  // 匿名の番号は、出ない人も含めた参加者全員で数える（ほかの人の設定で番号が変わらないように）
  const anonNo = anonNumbers(members.map((m) => ({ pid: m.pid, createdAt: m.created_at })));
  const shown = members.filter((m) => m.user_id === selfId || (m.visible && !m.hidden_by_teacher));
  const ids = shown.map((m) => m.user_id);

  const nowMs = Date.now();
  const weekStartMs = weekStartJst(nowMs);
  const monthStartMs = monthStartJst(nowMs);
  const weekStart = new Date(weekStartMs).toISOString();
  const monthStart = new Date(monthStartMs).toISOString();
  // 正解数・記録・昇進の記録は互いに関係しないので、同時に読む（2026-12-09 読み込みを速くする）
  const loadPromos = async () => {
    // 昇進の記録（同じ学校・学年の参加者の分。1000行ずつ）
    const promos = new Map<string, [number, string, string][]>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabaseAdmin
        .from("ranking_promotions")
        .select("user_id, stage_n, post, at, ranking_members!inner(school, grade)")
        .eq("ranking_members.school", school)
        .eq("ranking_members.grade", grade)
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
    return promos;
  };
  const loadRecords = async () => {
    // 終わった週・月の上位10人を決めて残し、これまでの記録を読む
    await closeRecords(school, grade, members.map((m) => m.user_id), weekStartMs, monthStartMs);
    const [records, all] = await Promise.all([readRecords(school, grade, selfId, anonNo), schoolRecords(school)]);
    return { records, all };
  };
  const [counts, { records, all }, promos, choices, names] = await Promise.all([
    correctCounts(`${school}|${grade}|${weekStart}|${monthStart}`, ids, weekStart, monthStart),
    loadRecords(),
    loadPromos(),
    memberChoices(school, grade, "badge"),
    memberChoices(school, grade, "futatsuna"),
  ]);

  // 称号（持っているもの・名前の横に出す1つ）と、名勝負の週の印、この学年の人の1週間の最高
  const badges = badgesByUser(all);
  const closeWeeks = meishobuWeeks(all);
  for (const p of records.week) {
    const c = closeWeeks.get(`${school}|${grade}|${p.start}`);
    if (c) p.close = c.kind;
  }
  const top = bestWeek(all, new Set(members.map((m) => m.user_id)));
  const topOf = top ? members.find((m) => m.user_id === top.userId) : undefined;
  const best =
    top && topOf
      ? {
          start: top.start,
          correct: top.correct,
          mine: top.userId === selfId,
          name:
            top.userId === selfId
              ? displayName(topOf.nickname, anonNo.get(topOf.pid))
              : topOf.hidden_by_teacher
                ? displayName(null, anonNo.get(topOf.pid))
                : !topOf.visible
                  ? "出家した人"
                  : displayName(topOf.nickname, anonNo.get(topOf.pid)),
        }
      : null;
  const myBadges = (userId: string): { badges: Badge[]; badgeChoice: string | null; futatsunaChoice: FutatsunaChoice | null } => ({
    badges: badges.get(userId) ?? [],
    badgeChoice: choices.get(userId) ?? null,
    futatsunaChoice: parseFutatsuna(names.get(userId)),
  });

  const view = (m: MemberRow) => ({
    pid: m.pid,
    nickname: displayName(m.nickname, anonNo.get(m.pid)),
    stageN: m.stage_n,
    score: m.rank_score,
    post: m.post ?? defaultPostOf(m.stage_n),
    week: counts.get(m.user_id)?.week ?? 0,
    month: counts.get(m.user_id)?.month ?? 0,
    total: counts.get(m.user_id)?.total ?? 0,
    promotions: promos.get(m.user_id) ?? [],
    /** 位階の点数がまだ一度も届いていない（アプリの新しい版をまだ開いていない）。位は学習の記録からの推定 */
    unsynced: m.progress_at === null,
    /** 名前の横に出す称号（無ければ null） */
    badge: shownBadge(badges.get(m.user_id), choices.get(m.user_id)),
    /** 名前の下に出す二つ名（選んでいない・言葉を持っていないときは null。src/lib/rankingFutatsuna.ts） */
    futatsuna: futatsunaText(parseFutatsuna(names.get(m.user_id)), badges.get(m.user_id), m.stage_n),
  });

  return { weekStart, monthStart, records, best, shown, view, myBadges };
}

/**
 * ホームの1行（2026-12-15 ユーザー指示「みんなの頑張りをホームに出すのはどうか？」→「競争をあおりすぎる？」→
 * 「みんなの頑張りで京都が発展していくことにしようか」「学年ごとのコホート作る」「人数も必要に」「登録者の割合で」）。
 * 自分の今週の正解数と、同じ学校・同じ入学年度の代（京都の単位）の集計だけを返す：登録者数・累計の正解数の合計・
 * 「累計 k 問以上の人数」（k は src/lib/kyoto.ts の KYOTO_EACH_THRESHOLDS）。順位・一人一人の数・名前は返さない。
 * 板（readBoard）と違って、記録・昇進・位の推定は読まない（ホームを開くたびに呼ばれるので軽くする）。
 */
// ---- 都の材木（昨日の日の出から今日の日の出まで・今日の日の出から）。代ごとに60秒 ----
const woodCache = new Map<string, { at: number; wood: NonNullable<KyotoTally["wood"]> }>();
/** 読めないときは undefined（画面は、全部使い終えた姿で出す） */
async function kyotoWood(key: string, ids: string[]): Promise<KyotoTally["wood"]> {
  const nowMs = Date.now();
  const { prev, last } = sunrises(nowMs);
  const hit = woodCache.get(key);
  if (hit && hit.wood.from === last && nowMs - hit.at < COUNTS_TTL_MS) return hit.wood;
  if (ids.length === 0) return undefined;
  const sum = async (from: number, to: number) => {
    const { data, error } = await supabaseAdmin.rpc("ranking_window_counts", {
      p_users: ids,
      p_from: new Date(from).toISOString(),
      p_to: new Date(to).toISOString(),
    });
    if (error) throw new Error(`ranking_window_counts: ${error.message}`);
    return ((data ?? []) as { n: number }[]).reduce((a, r) => a + r.n, 0);
  };
  try {
    const [yesterday, since] = await Promise.all([sum(prev, last), sum(last, nowMs)]);
    const wood = { from: last, yesterday, since };
    woodCache.set(key, { at: nowMs, wood });
    return wood;
  } catch (e) {
    console.error("kyoto wood", e);
    return undefined;
  }
}

/** 代（学校×入学年度）の京都の集計。ids は代の登録者 */
function kyotoTallyOf(ids: string[], counts: Map<string, Counts>): KyotoTally {
  let total = 0;
  const atLeast: Record<number, number> = {};
  for (const k of KYOTO_EACH_THRESHOLDS) atLeast[k] = 0;
  for (const u of ids) {
    const t = counts.get(u)?.total ?? 0;
    total += t;
    for (const k of KYOTO_EACH_THRESHOLDS) if (t >= k) atLeast[k]++;
  }
  return { members: ids.length, total, atLeast };
}

/**
 * 先生のホーム（2026-12-15 ユーザー「先生には見えない？」「みたい。」）：自分の学校の代ごとの京都（1〜3年。今の学年の代だけ）。
 * 一人一人の数・名前は返さない
 */
async function teacherSummary(school: string, myGrade: number | null, res: VercelResponse) {
  await backfillMembers();
  const byYear = new Map<number, string[]>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("ranking_members")
      .select("user_id, grade, entry_year")
      .eq("school", school)
      .order("user_id", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`ranking_members: ${error.message}`);
    for (const r of (data ?? []) as { user_id: string; grade: number; entry_year: number | null }[]) {
      const y = r.entry_year ?? entryYearOf(r.grade);
      const list = byYear.get(y) ?? [];
      list.push(r.user_id);
      byYear.set(y, list);
    }
    if (!data || data.length < 1000) break;
  }
  const nowMs = Date.now();
  const weekStart = new Date(weekStartJst(nowMs)).toISOString();
  const monthStart = new Date(monthStartJst(nowMs)).toISOString();
  const years = [...byYear.keys()].filter((y) => {
    const g = gradeOfEntryYear(y, nowMs);
    return g >= 1 && g <= 3;
  }).sort((a, b) => b - a);
  const cohorts = await Promise.all(
    years.map(async (y) => {
      const ids = byYear.get(y)!;
      const [counts, wood] = await Promise.all([
        correctCounts(`${school}|y${y}|${weekStart}|${monthStart}`, ids, weekStart, monthStart),
        kyotoWood(`${school}|y${y}`, ids),
      ]);
      return { entryYear: y, grade: gradeOfEntryYear(y, nowMs), kyoto: { ...kyotoTallyOf(ids, counts), wood } };
    }),
  );
  return res.status(200).json({ status: "viewer", weekStart, myGrade, cohorts });
}

/**
 * 先生との親しさ（口調の段）のこれまでの日数。本人の回答の時刻と、そのときの先生だけを読む（端末ごとに1回。src/lib/teacherBond.ts）。
 * 読解テスト（readq）は教材の先生が答えるので、端末と同じく先生の印があるときだけ数える
 */
async function bond(user: User, req: VercelRequest, res: VercelResponse) {
  if (isAnonymousUser(user)) return res.status(403).json({ error: "登録した人だけ" });
  const rows: AnswerRow[] = [];
  for (let from = 0; from < BOND_ROWS_MAX; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("learning_events")
      .select("at, target_type, teacher:ctx->>teacher")
      .eq("user_id", user.id)
      .eq("action", "answer")
      .order("at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + 999);
    if (error) throw new Error(`learning_events: ${error.message}`);
    const page = (data ?? []) as unknown as (AnswerRow & { target_type: string })[];
    for (const r of page) if (r.target_type !== "readq" || r.teacher) rows.push({ at: r.at, teacher: r.teacher });
    if (page.length < 1000) break;
  }
  const t = req.query?.teacher;
  const fallback = typeof t === "string" && /^[a-z]{2,24}$/.test(t) ? t : "sei";
  return res.status(200).json({ bonds: pastBondsOf(rows, fallback, Date.now()) });
}

/** 修行の控えを作る（まだ無いときだけ。列（031）が無くても投げない） */
async function beginShugyo(userId: string, mae: number) {
  const first = startShugyo(mae);
  const { error } = await supabaseAdmin
    .from("ranking_members")
    .update({ shugyo: first, shugyo_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("shugyo", null);
  if (error) console.error("[ranking] shugyo", error.message);
  return first;
}

/**
 * 本人の修行の控え。控えの無いまま出家している人＝この仕組みより前からの人は、点数で上がっていた段の分（mae）を、ここで1度だけ決める
 * （段が下がらないように）。読めなかったときは「無い」と取り違えないよう投げる（列が無い 42703 だけは無いのと同じ）
 */
async function shugyoOf(me: MemberRow): Promise<unknown> {
  const { data, error } = await supabaseAdmin.from("ranking_members").select("shugyo").eq("user_id", me.user_id).maybeSingle();
  if (error && error.code !== "42703") throw new Error(`ranking_members: ${error.message}`);
  const saved = (data as { shugyo?: unknown } | null)?.shugyo ?? null;
  return saved ?? (await beginShugyo(me.user_id, me.visible ? 0 : shugyoStageN(me.rank_score) - 1));
}

/**
 * 先生がニックネームを外した控え（034 の列）。at＝外した時刻（本人が入れ直したら null）・keys＝外した名前の鍵。
 * 列がまだ無い（42703）ときは「外されていない」と同じ。ほかの読み取りの失敗は、strict なら投げる
 * （名前を入れる側は、控えを読めないまま通さない）。板は strict にせず、読めなくても出す
 */
async function nicknameResetOf(userId: string, strict = false): Promise<{ at: string | null; keys: string[] }> {
  const { data, error } = await supabaseAdmin
    .from("ranking_members")
    .select("nickname_reset_at, nickname_reset_keys")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    if (error.code !== "42703") {
      if (strict) throw new Error(`ranking_members: ${error.message}`);
      console.error("[ranking] nickname reset", error.message);
    }
    return { at: null, keys: [] };
  }
  const r = data as { nickname_reset_at?: string | null; nickname_reset_keys?: unknown } | null;
  const keys = Array.isArray(r?.nickname_reset_keys) ? r.nickname_reset_keys.filter((k): k is string => typeof k === "string") : [];
  return { at: r?.nickname_reset_at ?? null, keys };
}

/**
 * 本人の週のボーナス得点（rankingRules.ts の WEEK_BONUS）。from＝端末がまだ数え終えていない週（それより前は端末が覚えている）。
 * 読めないときは null（ホームのほかの集計は返す）
 */
async function weekBonus(userId: string, from: unknown) {
  const nowMs = Date.now();
  const weeks = bonusWeeks(from, nowMs);
  if (weeks.length === 0) return null;
  try {
    const points = await Promise.all(
      weeks.map(async (w, i) => {
        const { data, error } = await supabaseAdmin.rpc("ranking_window_counts", {
          p_users: [userId],
          p_from: new Date(w).toISOString(),
          p_to: new Date(weeks[i + 1] ?? nowMs).toISOString(),
        });
        if (error) throw new Error(`ranking_window_counts: ${error.message}`);
        return weekBonusOf(((data ?? []) as { n: number }[])[0]?.n ?? 0);
      }),
    );
    const week = points.pop() ?? 0;
    return { from: new Date(weeks[0]).toISOString(), next: new Date(weeks[weeks.length - 1]).toISOString(), closed: points.reduce((a, b) => a + b, 0), week };
  } catch (e) {
    console.error("[ranking] week bonus", e instanceof Error ? e.message : e);
    return null;
  }
}

async function summary(user: User, req: VercelRequest, res: VercelResponse) {
  const me = await ensureMember(user);
  if (!me) {
    const v = await viewerOf(user);
    if (v?.kind === "teacher") return await teacherSummary(v.school, v.grade, res);
    return res.status(200).json({ status: "ineligible" });
  }
  await backfillMembers();
  const entryYear = me.entry_year ?? entryYearOf(me.grade);
  const ids: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("ranking_members")
      .select("user_id")
      .eq("school", me.school)
      .eq("entry_year", entryYear)
      .order("user_id", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`ranking_members: ${error.message}`);
    ids.push(...((data ?? []) as { user_id: string }[]).map((r) => r.user_id));
    if (!data || data.length < 1000) break;
  }
  if (!ids.includes(me.user_id)) ids.push(me.user_id);
  const nowMs = Date.now();
  const weekStart = new Date(weekStartJst(nowMs)).toISOString();
  const monthStart = new Date(monthStartJst(nowMs)).toISOString();
  const [counts, wood, saved, bonus] = await Promise.all([
    correctCounts(`${me.school}|y${entryYear}|${weekStart}|${monthStart}`, ids, weekStart, monthStart),
    kyotoWood(`${me.school}|y${entryYear}`, ids),
    me.visible ? null : shugyoOf(me),
    weekBonus(user.id, req.query?.bonusFrom),
  ]);
  return res.status(200).json({
    status: "joined",
    weekStart,
    entryYear,
    week: counts.get(me.user_id)?.week ?? 0,
    kyoto: { ...kyotoTallyOf(ids, counts), wood },
    shukke: !me.visible,
    shugyo: saved,
    bonus,
  });
}

async function board(user: User, req: VercelRequest, res: VercelResponse) {
  const me = await ensureMember(user);
  if (me) {
    const [{ weekStart, monthStart, records, best, shown, view, myBadges }, saved, reset] = await Promise.all([
      readBoard(me.school, me.grade, me.user_id),
      me.visible ? null : shugyoOf(me),
      // ニックネームのある人は問い合わせない（外されていれば nickname は null）
      me.nickname ? null : nicknameResetOf(me.user_id),
    ]);
    return res.status(200).json({
      status: "joined",
      weekStart,
      monthStart,
      records,
      best,
      me: {
        ...view(me),
        ...myBadges(me.user_id),
        named: !!me.nickname,
        visible: me.visible,
        hiddenByTeacher: me.hidden_by_teacher,
        // 先生がニックネームを外し、まだ入れ直していない（画面に「入れ直せます」と出す）
        nicknameReset: !!reset?.at,
        shugyo: saved,
      },
      people: shown.map(view),
    });
  }
  const v = await viewerOf(user);
  if (v?.kind !== "teacher") return res.status(200).json({ status: "ineligible" });

  // 先生：自分の学校の、参加者のいる学年から選んで見る（並ばない）。?grade= が無ければ自分の学年→いちばん下の学年
  const { data, error } = await supabaseAdmin.from("ranking_members").select("grade").eq("school", v.school).limit(5000);
  if (error) throw new Error(`ranking_members: ${error.message}`);
  // 1〜3年はいつも選べる（行はその学年を開いたときに作られる）。ほかに行のある学年があれば足す
  const grades = [...new Set([1, 2, 3, ...((data ?? []) as { grade: number }[]).map((r) => r.grade)])].sort((x, y) => x - y);
  const q = Number(Array.isArray(req.query?.grade) ? req.query.grade[0] : req.query?.grade);
  const grade =
    Number.isInteger(q) && q >= 1 && q <= 6 ? q : v.grade !== null && grades.includes(v.grade) ? v.grade : grades[0] ?? v.grade ?? 1;
  const { weekStart, monthStart, records, best, shown, view } = await readBoard(v.school, grade, null);
  // 権限のある先生には組・番号も出す（読めなくても板は返す）
  let cn = new Map<string, { cls: number | null; num: number | null }>();
  try {
    if (await maySeeClassNumbers(req, user, v.school)) cn = await classNumbersOf(shown.map((m) => m.user_id));
  } catch (e) {
    console.error("[ranking] class numbers", e instanceof Error ? e.message : e);
  }
  const people = shown.map((m) => ({ ...view(m), cls: cn.get(m.user_id)?.cls ?? null, num: cn.get(m.user_id)?.num ?? null }));
  return res.status(200).json({ status: "viewer", school: v.school, grade, grades, weekStart, monthStart, records, best, people });
}

// ---- 書き込み ------------------------------------------------------------------------

async function update(user: User, body: unknown, res: VercelResponse) {
  const v = validateUpdate(body);
  if (!v.ok) return res.status(400).json({ error: v.error });
  const me = await ensureMember(user);
  const sg = me ? await schoolGradeOf(user) : null;
  if (!me || !sg) return res.status(403).json({ error: "登録した生徒だけが参加できます" });
  const patch: Record<string, unknown> = { school: sg.school, grade: sg.grade, updated_at: new Date().toISOString() };
  const key = v.value.key !== undefined ? v.value.key : me.nickname_key;
  if (v.value.nickname !== undefined) {
    patch.nickname = v.value.nickname;
    patch.nickname_key = v.value.key ?? null;
  }
  if (v.value.visible !== undefined) patch.visible = v.value.visible;
  if (v.value.nickname && v.value.key) {
    // 先生が外した名前は、同じ名前（かな・カナ・記号のちがいを含む）で入れ直せない。ほかの名前を入れたら、外された印を消す
    const reset = await nicknameResetOf(user.id, true);
    if (isResetName(v.value.key, reset.keys)) {
      return res.status(409).json({ error: "その名前は先生が外しました。ほかの名前にしてください" });
    }
    if (reset.at) patch.nickname_reset_at = null;
  }
  if (key && (await nicknameTaken(sg.school, sg.grade, key, user.id))) {
    return res.status(409).json({ error: "そのニックネームはもう使われています" });
  }
  // 新しく出家する人の修行は1段目から（先に控えを作り、控えの無い「前からの人」と見分ける）
  if (v.value.badge !== undefined || v.value.futatsuna) {
    const mine = badgesByUser(await schoolRecords(sg.school)).get(user.id) ?? [];
    if (v.value.badge !== undefined) {
      // 持っていない称号は選べない（おまかせ・付けないは、いつでも選べる）
      const b = v.value.badge;
      if (b !== null && b !== "none" && !mine.some((x) => x.kind === b)) return res.status(400).json({ error: "その称号は、まだ持っていません" });
      patch.badge = b;
    }
    if (v.value.futatsuna) {
      // 持っていない言葉は選べない（前の言葉＝称号、後ろの言葉＝位）
      const c = v.value.futatsuna;
      const mae = MAE_WORDS.find((w) => w.id === c.mae);
      const ato = ATO_WORDS.find((w) => w.id === c.ato);
      if (!mae || !ato || !ownsMae(mae, mine) || !ownsAto(ato, me.stage_n)) return res.status(400).json({ error: "その言葉は、まだ持っていません" });
      patch.futatsuna = saveFutatsuna(c);
    }
  }
  if (v.value.futatsuna === null) patch.futatsuna = null;
  if (v.value.visible === false && me.visible) await beginShugyo(user.id, 0);
  const { error } = await supabaseAdmin.from("ranking_members").update(patch).eq("user_id", user.id);
  // 称号・二つ名を選ぶ列（035・036）がまだ無い
  if (error?.code === "42703" || error?.code === "PGRST204") return res.status(503).json({ error: "称号・二つ名の選び直しは、まだ使えません" });
  if (isUniqueViolation(error)) return res.status(409).json({ error: "そのニックネームはもう使われています" });
  if (error) throw new Error(`ranking_members: ${error.message}`);
  return res.status(200).json({ ok: true });
}

async function progress(user: User, body: unknown, res: VercelResponse) {
  const nowMs = Date.now();
  const v = validateProgress(body, nowMs);
  if (!v.ok) return res.status(400).json({ error: v.error });
  const me = await ensureMember(user);
  if (!me) return res.status(403).json({ error: "登録した生徒だけが参加できます" });
  if (tooSoon(me.progress_at, nowMs)) return res.status(429).json({ error: "少し時間をおいてください" });

  const { data: capRaw, error: capErr } = await supabaseAdmin.rpc("ranking_score_cap", { p_user: user.id });
  if (capErr) throw new Error(`ranking_score_cap: ${capErr.message}`);
  const cap = typeof capRaw === "number" ? capRaw : Number(capRaw ?? 0) || 0;

  const plan = planProgress({ score: me.rank_score, stageN: me.stage_n, post: me.post }, { score: v.value.score, post: v.value.post, sugata: v.value.sugata }, cap);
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
  const rows = planPromotions(existing, plan.stageN, plan.post, v.value.history, nowMs, plan.sugata);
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
  // 端末で姿を選んでいて記録も届いたとき（姿を替えた・はじめて送る）は、前の段の官職ももう一方の姿の名から直す（時刻は変えない）
  if (v.value.sugata && v.value.history) {
    const reposts = [...planReposts(doneRows, plan.stageN, plan.sugata, v.value.history)];
    const results = await Promise.all(
      reposts.map(([post, stages]) =>
        supabaseAdmin.from("ranking_promotions").update({ post }).eq("user_id", user.id).in("stage_n", stages),
      ),
    );
    const bad = results.find((r) => r.error);
    if (bad?.error) throw new Error(`ranking_promotions: ${bad.error.message}`);
  }
  // post は、姿を選んでいない端末が宮仕えの道を引き継ぐのに使う（src/lib/ranking.ts）
  return res.status(200).json({ ok: true, score: plan.score, stageN: plan.stageN, post: plan.post, capped: plan.capped });
}

// 修行の進み（2026-12-17 ユーザー指示「だれがどんな修行をしているかは教員側で見たい」）。出家した人の端末が、変わったときだけ送る。
// 使う所＝教員の画面（_teacher_ranking.ts）と、本人のほかの端末（board・summary の shugyo。続きから始める）
async function shugyo(user: User, body: unknown, res: VercelResponse) {
  const v = validateShugyo(body);
  if (!v.ok) return res.status(400).json({ error: v.error });
  const me = await ensureMember(user);
  if (!me) return res.status(403).json({ error: "登録した生徒だけが参加できます" });
  const next = mergeShugyo(await shugyoOf(me), v.value);
  const { error } = await supabaseAdmin
    .from("ranking_members")
    .update({ shugyo: next, shugyo_at: new Date().toISOString() })
    .eq("user_id", user.id);
  if (error) throw new Error(`ranking_members: ${error.message}`);
  return res.status(200).json({ ok: true, shugyo: next });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const action =
      (typeof req.query?.action === "string" ? req.query.action : undefined) ??
      (req.method === "POST" ? (req.body as { action?: string } | undefined)?.action : undefined);

    if (req.method === "GET") {
      if (action !== "board" && action !== "summary" && action !== "bond") return res.status(400).json({ error: "unknown action" });
    } else if (req.method === "POST") {
      if (action !== "update" && action !== "progress" && action !== "shugyo") return res.status(400).json({ error: "unknown action" });
    } else {
      return res.status(405).json({ error: "Method Not Allowed" });
    }

    const user = await userFromRequest(req);
    if (!user) return res.status(401).json({ error: "unauthorized" });

    if (action === "board") return await board(user, req, res);
    if (action === "summary") return await summary(user, req, res);
    if (action === "bond") return await bond(user, req, res);
    if (action === "update") return await update(user, req.body, res);
    if (action === "shugyo") return await shugyo(user, req.body, res);
    return await progress(user, req.body, res);
  } catch (e) {
    // ニックネームなどの中身は出さない（エラーの種類だけ）
    console.error("ranking failed:", e instanceof Error ? e.message.slice(0, 200) : "unknown");
    return res.status(500).json({ error: "server error" });
  }
}
