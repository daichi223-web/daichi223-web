import { useCallback, useEffect, useMemo, useState } from "react";
import { shugyoStepOf } from "@/lib/shugyo";

// 教員画面「ランキング」タブ（2026-12-09）。ランキング（出世争い）に参加した生徒の一覧と、ふさわしくないニックネームの非表示。
// API = /api/teacher の listRankingMembers・setRankingHidden（api/_teacher_ranking.ts）。
// 出家した生徒（visible=false）は「出家」で絞り込め、修行の段を出す（2026-12-17 ユーザー指示）。還俗は本人だけができる（先生は戻さない）。設計 = docs/ranking-design.md

type Row = {
  pid: string;
  school: string;
  grade: number;
  cls: number | null;
  num: number | null;
  nickname: string | null;
  /** 生徒の画面の「匿名 N」の N（ニックネームが無い人はこの名前で出る） */
  anonNo: number | null;
  stageN: number;
  rank: string;
  post: string | null;
  score: number;
  visible: boolean;
  hiddenByTeacher: boolean;
  createdAt: string;
  updatedAt: string;
};
type CallAPI = (path: string, body?: unknown) => Promise<any>;

/** 生徒の画面に出ている名前（ニックネームが無ければ「匿名 N」） */
const shownName = (r: Row) => r.nickname ?? `匿名 ${r.anonNo ?? "?"}`;
type Filter = "all" | "shown" | "shukke" | "hidden";
/** 本人が出家した（先生の非表示とは別） */
const isShukke = (r: Row) => !r.visible;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "すべて" },
  { value: "shown", label: "出ている" },
  { value: "shukke", label: "出家" },
  { value: "hidden", label: "先生が非表示" },
];

const who = (r: Row) => `${r.school} ${r.grade}年${r.cls != null ? `${r.cls}組` : ""}${r.num != null ? `${r.num}番` : ""}`;

export default function RankingTab({ callAPI }: { callAPI: CallAPI }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    setErr(null);
    try {
      const data = await callAPI("/api/teacher?action=listRankingMembers");
      setRows(data?.rows ?? []);
    } catch (e) {
      setRows([]);
      setErr(e instanceof Error ? e.message : String(e));
    }
  }, [callAPI]);

  useEffect(() => {
    void load();
  }, [load]);

  const setHidden = async (pid: string, hidden: boolean) => {
    setBusy(pid);
    setErr(null);
    try {
      await callAPI("/api/teacher", { action: "setRankingHidden", pid, hidden });
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      if (filter === "shown" && (r.hiddenByTeacher || !r.visible)) return false;
      if (filter === "shukke" && !isShukke(r)) return false;
      if (filter === "hidden" && !r.hiddenByTeacher) return false;
      return !k || shownName(r).toLowerCase().includes(k) || who(r).toLowerCase().includes(k);
    });
  }, [rows, filter, q]);

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h2 className="text-lg font-bold text-slate-800 mb-1">みんなの頑張り</h2>
      <p className="text-xs text-slate-500 mb-3">
        みんなの頑張り（今週・今月・累計の正解数と出世争い）に並んでいる生徒です。登録した生徒は全員が「匿名 N」で並び、ニックネームを入れた生徒は名前を出して参加しています。生徒どうしには 名前（ニックネームか匿名 N）・位・点数・正解数だけが見えます。
        ふさわしくないニックネームは「非表示にする」で、ほかの生徒の画面から外せます（本人の画面には残り、外されたことが表示されます）。
        「出家」は、生徒が自分でみんなの頑張りから外れ、修行の段を進んでいる人です。還俗（みんなの頑張りに戻る）は本人が自分の画面で行います。
      </p>

      <div className="flex flex-wrap items-center gap-2 mb-3">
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
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ニックネーム・組で探す"
          className="px-2 py-1 text-sm border border-slate-300 rounded w-44"
        />
        <button onClick={() => void load()} className="ml-auto px-3 py-1 rounded-full text-sm border border-slate-300 text-slate-600 hover:bg-slate-50">
          更新
        </button>
      </div>

      {err && <p className="text-sm text-red-600 mb-2">{err}</p>}
      {rows === null && <p className="text-sm text-slate-500">読み込み中…</p>}
      {rows && shown.length === 0 && !err && <p className="text-sm text-slate-500">該当する生徒はいません。</p>}
      {rows && rows.length > 0 && (
        <p className="text-xs text-slate-500 mb-1">
          参加 {rows.length}人（出家 {rows.filter(isShukke).length}人・表示 {shown.length}人）
        </p>
      )}

      {shown.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-1.5 pr-3 font-medium">生徒</th>
                <th className="py-1.5 pr-3 font-medium">ニックネーム</th>
                <th className="py-1.5 pr-3 font-medium">位・官職</th>
                <th className="py-1.5 pr-3 font-medium text-right">点数</th>
                <th className="py-1.5 pr-3 font-medium">状態</th>
                <th className="py-1.5 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((r) => (
                <tr key={r.pid} className={r.hiddenByTeacher ? "bg-amber-50" : undefined}>
                  <td className="py-1.5 pr-3 whitespace-nowrap text-slate-700">{who(r)}</td>
                  <td className="py-1.5 pr-3 font-medium break-all">
                    {r.nickname ? <span className="text-slate-800">{r.nickname}</span> : <span className="text-slate-400">{shownName(r)}（ニックネームなし）</span>}
                  </td>
                  <td className="py-1.5 pr-3 whitespace-nowrap text-slate-700">
                    {isShukke(r) ? (
                      <>
                        {shugyoStepOf(r.score).name}
                        <span className="text-slate-500">（修行の段）</span>
                      </>
                    ) : (
                      <>
                        {r.rank}
                        {r.post && <span className="text-slate-500">・{r.post}</span>}
                      </>
                    )}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-slate-700">{r.score}</td>
                  <td className="py-1.5 pr-3 whitespace-nowrap text-xs">
                    {r.hiddenByTeacher ? (
                      <span className="text-amber-700">先生が非表示</span>
                    ) : r.visible ? (
                      <span className="text-green-700">出ている</span>
                    ) : (
                      <span className="text-purple-700">出家（修行中）</span>
                    )}
                    {r.hiddenByTeacher && isShukke(r) && <span className="block text-purple-700">出家（修行中）</span>}
                  </td>
                  <td className="py-1.5 whitespace-nowrap">
                    <button
                      disabled={busy === r.pid}
                      onClick={() => void setHidden(r.pid, !r.hiddenByTeacher)}
                      className="px-2.5 py-1 rounded border border-slate-300 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {r.hiddenByTeacher ? "表示に戻す" : "非表示にする"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
