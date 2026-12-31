// 全校の管理者を、本人の古文単アカウントで確かめる（2026-12-31。設計 = docs/staff-access-design.md）。
// 端末は、ヘッダ x-owner-token に自分のアクセストークンを付けて呼ぶ。権限は表 staff_owners だけで決める。
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "./_supabaseAdmin.js";
import { isTeacherEmail } from "../src/lib/schools.js";

/** アクセストークンの本人。匿名・先生でないアカウント・切れたトークンは null */
export async function teacherUserByToken(token: string): Promise<User | null> {
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  const u = data.user;
  return !u.is_anonymous && isTeacherEmail(u.email ?? "") ? u : null;
}

/** 全校の管理者か */
export async function isOwnerUser(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("staff_owners").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`staff_owners: ${error.message}`);
  return data?.user_id === userId;
}

/** x-owner-token の本人が全校の管理者なら、記録に残す名前。違えば null */
export async function ownerActorOf(token: string): Promise<string | null> {
  const user = await teacherUserByToken(token);
  return user && (await isOwnerUser(user.id)) ? `owner:${user.id.slice(0, 8)}` : null;
}
