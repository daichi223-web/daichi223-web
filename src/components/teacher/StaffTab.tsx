import { useCallback, useEffect, useState } from "react";
import { schoolLabel } from "@/lib/schools";
import { inviteUrl } from "@/lib/staffAccess";

// 教員画面「先生」タブ（2026-12-18）。ほかの学校の先生の招待・一覧・停止。全校の人だけに出す。
// API = /api/teacher の listStaff・createStaffInvite・revokeStaffInvite・setStaffActive（api/_teacher_staff.ts）。設計 = docs/staff-access-design.md

type CallAPI = (path: string, body?: unknown) => Promise<any>;
type Staff = { id: string; cohort: string; email: string; active: boolean; createdAt: string };
type Invite = { id: string; cohort: string; createdAt: string; expiresAt: string };
type Data = { schools: string[]; staff: Staff[]; invites: Invite[] };

const at = (iso: string) => new Date(iso).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const BTN = "px-3 py-1.5 rounded border border-slate-300 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap";
const errorText = (e: unknown) => {
  const msg = e instanceof Error ? e.message : String(e);
  try {
    return String(JSON.parse(msg).error ?? msg);
  } catch {
    return msg;
  }
};

export default function StaffTab({ callAPI }: { callAPI: CallAPI }) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<{ cohort: string; url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => setData(await callAPI("/api/teacher?action=listStaff")), [callAPI]);
  const run = useCallback(
    async (fn?: () => Promise<void>) => {
      setBusy(true);
      setErr(null);
      try {
        await fn?.();
        await load();
      } catch (e) {
        setErr(errorText(e));
      }
      setBusy(false);
    },
    [load],
  );
  useEffect(() => {
    void run();
  }, [run]);

  const invite = (cohort: string) =>
    run(async () => {
      const r = await callAPI("/api/teacher", { action: "createStaffInvite", cohort });
      setMade({ cohort, url: inviteUrl(r.token), expiresAt: r.expiresAt });
      setCopied(false);
    });
  const revoke = (i: Invite) => {
    if (!confirm(`${at(i.createdAt)} に作った${schoolLabel(i.cohort)}の招待を取り消しますか？`)) return;
    void run(async () => {
      await callAPI("/api/teacher", { action: "revokeStaffInvite", id: i.id });
      setMade(null);
    });
  };
  const setActive = (s: Staff, active: boolean) => {
    if (!active && !confirm(`${s.email} が管理画面を使えないようにしますか？`)) return;
    void run(() => callAPI("/api/teacher", { action: "setStaffActive", id: s.id, active }));
  };
  const copy = async () => {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(made.url);
      setCopied(true);
    } catch {
      setErr("コピーできませんでした。リンクを選んでコピーしてください。");
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-4 sm:p-6 max-w-3xl space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-800 mb-1">ほかの学校の先生</h2>
        <p className="text-sm text-slate-600">
          招待リンクを本人に直接渡してください。リンクは1回だけ使え、7日で切れます。招待した先生が見られるのは、その学校の生徒の分だけです。
        </p>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}

      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {data?.schools.map((c) => (
            <button key={c} onClick={() => void invite(c)} disabled={busy} className="px-4 py-2 rounded bg-blue-600 text-white font-bold disabled:opacity-50">
              {schoolLabel(c)}の招待リンクを作る
            </button>
          ))}
        </div>
        {made && (
          <div className="rounded border border-blue-200 bg-blue-50 p-3 text-sm">
            <div className="font-bold text-slate-800">
              {schoolLabel(made.cohort)}の招待リンク（{at(made.expiresAt)} まで）
            </div>
            <div className="my-2 font-mono text-xs break-all text-slate-800 select-all">{made.url}</div>
            <button onClick={() => void copy()} className={`${BTN} bg-white`}>{copied ? "コピーしました" : "コピー"}</button>
            <p className="mt-2 text-xs text-slate-600">このリンクは、この画面を離れるともう表示できません。</p>
          </div>
        )}
      </div>

      {data && data.invites.length > 0 && (
        <div>
          <h3 className="font-bold text-slate-700 mb-1">まだ使われていない招待</h3>
          <ul className="divide-y divide-slate-100 text-sm">
            {data.invites.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                <span className="text-slate-700">{schoolLabel(i.cohort)}・{at(i.createdAt)} に作成・{at(i.expiresAt)} まで</span>
                <button onClick={() => revoke(i)} disabled={busy} className={BTN}>取り消す</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="font-bold text-slate-700 mb-1">管理画面を使える先生</h3>
        {!data && !err && <p className="text-sm text-slate-500">読み込み中…</p>}
        {data?.staff.length === 0 && <p className="text-sm text-slate-500">まだいません。</p>}
        <ul className="divide-y divide-slate-100 text-sm">
          {data?.staff.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2">
              <span className={s.active ? "text-slate-800" : "text-slate-400"}>
                <span className="font-medium break-all">{s.email}</span>
                <span className="block text-xs">{schoolLabel(s.cohort)}・{at(s.createdAt)} から{s.active ? "" : "・停止中"}</span>
              </span>
              <button onClick={() => setActive(s, !s.active)} disabled={busy} className={BTN}>{s.active ? "停止する" : "再開する"}</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
