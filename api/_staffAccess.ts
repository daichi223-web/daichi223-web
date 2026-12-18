// 管理画面の権限（2026-12-18。設計 = docs/staff-access-design.md）。
//
//   全校（owner）   … 共通の ID・パスワードで入った人。今までの requireStaff のまま
//   学校の先生      … 自分の古文単アカウント（@spec.ed.jp）で入り、表 staff_access に有効な行がある人。自分の学校だけ
//
// 学校の先生の端末は、ヘッダ x-staff-token に自分のアクセストークンを付けて呼ぶ
// （Authorization は cron と共用で、落とすブラウザ拡張もあるので使わない）。
// このヘッダがあるときは、同じ端末に全校のログインが残っていても、学校の先生としてだけ扱う（広いほうへは倒さない）。
// 学校の先生が使える操作は api/teacher.ts の SCHOOL_ACTIONS にあるものだけ。
//
// 権限は表 staff_access だけで決める。メール（登録時に確認していない）と profiles.cohort（本人が変えられる）では決めない。
import type { VercelRequest } from "@vercel/node";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { requireStaff } from "./_requireStaff.js";
import { DEFAULT_SCHOOL, SCHOOLS, isTeacherEmail, schoolCode } from "../src/lib/schools.js";

export type StaffScope = {
  /** 記録（updated_by など）に残す名前 */
  actor: string;
  /** 扱える学校。null は全校 */
  cohort: string | null;
  /** 集計・ランキングで使う学校コード（KU/UW）。null は全校 */
  school: string | null;
};

/** 先生を招待できる学校。default（浦和高校）は全校共通の教材を兼ねるので入れない */
export const isInvitableSchool = (cohort: unknown): cohort is string =>
  typeof cohort === "string" && cohort !== DEFAULT_SCHOOL && Object.keys(SCHOOLS).includes(cohort);

function staffToken(req: VercelRequest): string {
  const h = req.headers?.["x-staff-token"];
  return (Array.isArray(h) ? h[0] : h ?? "").toString();
}

/** 学校の先生として呼ばれたか（トークンが正しいかは見ない） */
export const isSchoolCall = (req: VercelRequest): boolean => req.headers?.["x-staff-token"] !== undefined;

/** x-staff-token の本人。匿名・先生でないアカウントは null */
export async function teacherUserOf(req: VercelRequest): Promise<User | null> {
  const token = staffToken(req);
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  const u = data.user;
  return !u.is_anonymous && isTeacherEmail(u.email ?? "") ? u : null;
}

/** その人が扱える学校。権限が無い・止められているなら null */
export async function staffCohortOf(userId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.from("staff_access").select("cohort, active").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`staff_access: ${error.message}`);
  return data && data.active === true && isInvitableSchool(data.cohort) ? data.cohort : null;
}

/** 全校の人か、学校の先生。どちらでもなければ PERMISSION_DENIED */
export async function requireScope(req: VercelRequest): Promise<StaffScope> {
  if (!isSchoolCall(req)) {
    const { actor } = await requireStaff(req);
    return { actor, cohort: null, school: null };
  }
  const user = await teacherUserOf(req);
  const cohort = user ? await staffCohortOf(user.id) : null;
  if (!user || !cohort) throw new Error("PERMISSION_DENIED");
  return { actor: `staff:${user.id.slice(0, 8)}`, cohort, school: schoolCode(cohort) };
}
