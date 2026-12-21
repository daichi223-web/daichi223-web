// ほかの学校の先生が、自分の古文単アカウントで管理画面に入るための呼び出し（2026-12-18。設計 = docs/staff-access-design.md）。
// 権限はサーバーが表 staff_access で決める（api/_staffAccess.ts）。ここは画面の出し分けと、トークンを付けるだけ。
import { getAccountStatus } from './auth';
import { accessToken } from './profile';
import { isTeacherEmail } from './schools';
import type { StaffStatus } from './teacherEntry';

export type { StaffStatus, TeacherEntry } from './teacherEntry';
export { teacherEntryOf } from './teacherEntry';

const INVITE_KEY = 'kobun.staffInvite';

/** 学校の先生として呼ぶときのヘッダ（サーバーはこれがあると、その学校の分だけを返す） */
export async function staffHeaders(): Promise<Record<string, string>> {
  return { 'x-staff-token': await accessToken() };
}

async function call<T>(action: string, body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`/api/teacher?action=${action}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...(await staffHeaders()), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new Error(json.error || `サーバエラー（${res.status}）`);
  return json;
}

export async function fetchStaffStatus(): Promise<StaffStatus> {
  let st: Awaited<ReturnType<typeof getAccountStatus>>;
  try {
    st = await getAccountStatus();
  } catch {
    return { teacher: false, cohort: null, email: null, failed: true };
  }
  const email = st.email ?? null;
  if (st.isAnonymous || !isTeacherEmail(email ?? '')) return { teacher: false, cohort: null, email };
  try {
    return { teacher: true, cohort: (await call<{ cohort: string | null }>('staffMe')).cohort, email };
  } catch {
    return { teacher: true, cohort: null, email, failed: true };
  }
}

/** ログイン中の先生が扱える学校（cohort）。権限が無い・先生のアカウントでないときは null */
export async function fetchStaffCohort(): Promise<string | null> {
  const st = await fetchStaffStatus();
  if (st.failed) throw new Error('staff status failed');
  return st.cohort;
}

/** 招待を使う。扱えるようになった学校（cohort）を返す */
export async function acceptStaffInvite(token: string): Promise<string> {
  return (await call<{ cohort: string }>('acceptStaffInvite', { token })).cohort;
}

/** 招待リンク。トークンは # の後ろに置く（サーバーの記録や参照元に残らない） */
export const inviteUrl = (token: string) => `${window.location.origin}/account#invite=${token}`;

/** 開いた招待リンクのトークン。アドレスからは消し、ログインし終わるまでこのタブで覚えておく */
export function readInvite(): string | null {
  const m = /^#invite=([A-Za-z0-9_-]+)$/.exec(window.location.hash);
  try {
    if (m) sessionStorage.setItem(INVITE_KEY, m[1]);
    if (m) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    return m?.[1] ?? sessionStorage.getItem(INVITE_KEY);
  } catch {
    return m?.[1] ?? null;
  }
}

export function clearInvite(): void {
  try {
    sessionStorage.removeItem(INVITE_KEY);
  } catch {
    // 消せなくても、使った招待はサーバーが断る
  }
}
