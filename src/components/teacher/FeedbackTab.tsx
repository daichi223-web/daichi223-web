import { useCallback, useEffect, useState } from "react";
import { describeContext } from "../../lib/feedback";

// 教員画面「要望」タブ（2026-12-07）。生徒が全ページ下部の「まちがい・要望を送る」から送ったものの一覧。
// API = /api/teacher の listFeedback・setFeedbackStatus（api/_teacher_feedback.ts）。本文はプレーンテキストで出す。

type Row = {
  id: string;
  created_at: string;
  kind: "mistake" | "request" | "other";
  body: string;
  page: string;
  context: Record<string, string | number>;
  status: "open" | "done";
  handled_at: string | null;
  sender: string;
};
type Filter = "open" | "done" | "all";
type CallAPI = (path: string, body?: unknown) => Promise<any>;

const KIND_LABEL: Record<Row["kind"], string> = { mistake: "まちがい", request: "ほしい機能", other: "その他" };
const FILTERS: { value: Filter; label: string }[] = [
  { value: "open", label: "未対応" },
  { value: "done", label: "対応済み" },
  { value: "all", label: "すべて" },
];

const fmt = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function FeedbackTab({ callAPI }: { callAPI: CallAPI }) {
  const [filter, setFilter] = useState<Filter>("open");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const data = await callAPI(`/api/teacher?action=listFeedback&status=${filter}`);
      setRows(data?.rows ?? []);
    } catch (e) {
      setRows([]);
      setErr(e instanceof Error ? e.message : String(e));
    }
  }, [callAPI, filter]);

  useEffect(() => {
    setRows(null);
    void load();
  }, [load]);

  const setStatus = async (id: string, status: "open" | "done") => {
    setBusy(id);
    setErr(null);
    try {
      await callAPI("/api/teacher", { action: "setFeedbackStatus", id, status });
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h2 className="text-lg font-bold text-slate-800 mb-1">要望</h2>
      <p className="text-xs text-slate-500 mb-3">生徒が各ページの下の「まちがい・要望を送る」から送ったものです（新しい順・最大200件）。</p>

      <div className="flex gap-2 mb-3">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`px-3 py-1 rounded-full text-sm border ${
              filter === f.value ? "bg-blue-600 text-white border-blue-600" : "text-slate-600 border-slate-300 hover:bg-slate-50"
            }`}
          >
            {f.label}
          </button>
        ))}
        <button onClick={() => void load()} className="ml-auto px-3 py-1 rounded-full text-sm border border-slate-300 text-slate-600 hover:bg-slate-50">
          更新
        </button>
      </div>

      {err && <p className="text-sm text-red-600 mb-2">{err}</p>}
      {rows === null && <p className="text-sm text-slate-500">読み込み中…</p>}
      {rows && rows.length === 0 && !err && <p className="text-sm text-slate-500">該当するものはありません。</p>}

      <ul className="divide-y divide-slate-200">
        {rows?.map((r) => {
          const ctx = describeContext(r.context ?? {});
          return (
            <li key={r.id} className="py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mb-1">
                <span>{fmt(r.created_at)}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">{KIND_LABEL[r.kind] ?? r.kind}</span>
                <span>{r.sender}</span>
                <span className={r.status === "done" ? "text-green-700" : "text-amber-700"}>{r.status === "done" ? "対応済み" : "未対応"}</span>
              </div>
              <p className="text-sm text-slate-800 whitespace-pre-wrap break-words">{r.body}</p>
              <div className="mt-1 text-xs text-slate-500 break-all">
                ページ：
                {r.page.startsWith("/") ? (
                  <a href={r.page} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">{r.page}</a>
                ) : (
                  <span>{r.page}</span>
                )}
              </div>
              {ctx && <div className="text-xs text-slate-500 break-words">添えられた情報：{ctx}</div>}
              <div className="mt-2">
                {r.status === "open" ? (
                  <button disabled={busy === r.id} onClick={() => void setStatus(r.id, "done")}
                    className="px-3 py-1 rounded border border-slate-300 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                    対応済みにする
                  </button>
                ) : (
                  <button disabled={busy === r.id} onClick={() => void setStatus(r.id, "open")}
                    className="px-3 py-1 rounded border border-slate-300 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                    未対応に戻す
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
