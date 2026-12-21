import { useCallback, useEffect, useMemo, useState } from "react";
import { gyoNowOf, savedDone, shugyoStepOf } from "@/lib/shugyo";
import { GYO, GYO_KINDS, type GyoKind, type GyoSaved } from "@/lib/gyo";

// 教員画面「ランキング」タブ（2026-12-09）。ランキング（出世争い）に参加した生徒の一覧と、ふさわしくないニックネームの非表示。
// API = /api/teacher の listRankingMembers・setRankingHidden（api/_teacher_ranking.ts）。
// 出家した生徒（visible=false）は「出家」の表で、修行の段・いまの修行・やり遂げた修行を見る（2026-12-17 ユーザー指示「だれがどんな修行をしているかは教員側で見たい」）。
// 還俗は本人だけができる（先生は戻さない）。設計 = docs/ranking-design.md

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
  /** 先生がニックネームを外した時刻（本人が入れ直すまで） */
  nicknameResetAt?: string | null;
  /** 修行の進み（出家した生徒の端末が送る。まだ届いていなければ null） */
  shugyo?: GyoSaved | null;
  shugyoAt?: string | null;
  createdAt: string;
  updatedAt: string;
};
type CallAPI = (path: string, body?: unknown) => Promise<any>;

/** 生徒の画面に出ている名前（ニックネームが無ければ「匿名 N」） */
const shownName = (r: Row) => r.nickname ?? `匿名 ${r.anonNo ?? "?"}`;
/** API の失敗の文（callAPI は返事の本文をそのまま投げるので、{"error":"…"} の中身を取り出す） */
const apiMessage = (e: unknown): string => {
  const raw = e instanceof Error ? e.message : String(e);
  try {
    const j = JSON.parse(raw) as { error?: unknown };
    return typeof j.error === "string" ? j.error : raw;
  } catch {
    return raw;
  }
};
/** 外した日（JST の 月/日） */
const resetDay = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return Number.isNaN(d.getTime()) ? "" : `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};
/** 本人が出家した（先生の非表示とは別） */
const isShukke = (r: Row) => !r.visible;

type Filter = "all" | "shown" | "shukke" | "hidden";
const FILTERS: { value: Filter; label: string; match: (r: Row) => boolean }[] = [
  { value: "all", label: "すべて", match: () => true },
  { value: "shown", label: "出ている", match: (r) => r.visible && !r.hiddenByTeacher },
  { value: "shukke", label: "出家", match: isShukke },
  { value: "hidden", label: "先生が非表示", match: (r) => r.hiddenByTeacher },
];

const shukkeStepOf = (r: Row) => shugyoStepOf(r.score, savedDone(r.shugyo));
/** 挑んでいる修行が無いときの中身 */
const REST = { none: "選んでいない", wait: "済んだ（点数待ち）", top: "きわめた", unsent: "まだ届いていない" };
const REST_KEYS = ["none", "wait", "top", "unsent"] as const;
const gyoNow = (r: Row) => gyoNowOf(r.score, r.shugyo);
const mdOf = (iso: string | null | undefined) => {
  const t = iso ? new Date(iso) : null;
  return t && !Number.isNaN(t.getTime()) ? `${t.getMonth() + 1}/${t.getDate()}` : "";
};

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

  const resetNickname = async (r: Row) => {
    if (!r.nickname) return;
    if (!confirm(`${who(r)} のニックネーム「${r.nickname}」を外して、匿名に戻しますか？\n\n・この生徒は「匿名 ${r.anonNo ?? "?"}」になります（一覧には残ります）。\n・本人の画面に、先生がニックネームを外したことと、ほかの名前を入れ直せることが出ます。\n・本人は、同じ名前を入れ直せません。\n・この操作は取り消せません。`)) return;
    setBusy(r.pid);
    setErr(null);
    try {
      await callAPI("/api/teacher", { action: "resetRankingNickname", pid: r.pid, nickname: r.nickname });
      await load();
    } catch (e) {
      setErr(apiMessage(e));
      // 本人が名前を変えていたときなどに、いまの一覧を出し直す
      void load();
    } finally {
      setBusy(null);
    }
  };

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    const { match } = FILTERS.find((f) => f.value === filter)!;
    return (rows ?? []).filter((r) => match(r) && (!k || shownName(r).toLowerCase().includes(k) || who(r).toLowerCase().includes(k)));
  }, [rows, filter, q]);

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h2 className="text-lg font-bold text-slate-800 mb-1">みんなの頑張り</h2>
      <p className="text-sm text-slate-600">登録した生徒の全員です。ふさわしくないニックネームは「匿名に戻す」で外せます（本人に、ほかの名前を入れ直す案内が出ます）。くり返すときは「非表示にする」で、ほかの生徒の画面から外せます。</p>
      <details className="mb-3 text-xs leading-relaxed text-slate-500">
        <summary className="cursor-pointer py-1 font-medium">くわしい説明</summary>
        <p>
          今週・今月・累計の正解数と出世争いに、全員が「匿名 N」で並びます。ニックネームを入れた生徒は、その名前で並びます。生徒どうしに見えるのは、名前・位・点数・正解数だけです。
        </p>
        <p className="mt-1">「匿名に戻す」は、ニックネームだけを外します。生徒は「匿名 N」として一覧に残り、本人はほかの名前を入れ直せます。外した名前と同じ名前（かな・カナ・記号のちがいを含む）は、本人は入れ直せません。字を足した名前や言い換えは通るので、くり返すときは「非表示にする」を使ってください。外した名前は画面に残らず、取り消しもできません。</p>
        <p className="mt-1">「非表示にする」は、その生徒を、ほかの生徒の画面の一覧から外します。何度もふさわしくない名前を入れる生徒に使います。非表示にしても、本人の画面には残り、外されたことが出ます。</p>
        <p className="mt-1">「出家」は、生徒が自分でみんなの頑張りから外れ、修行の段を進んでいる人です。還俗（みんなの頑張りに戻る）は、本人が自分の画面で行います。</p>
      </details>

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
            {rows && <span className="ml-1 tabular-nums opacity-80">{rows.filter(f.match).length}</span>}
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

      {shown.length > 0 && filter === "shukke" && <ShukkeTable rows={shown} />}
      {shown.length > 0 && filter !== "shukke" && (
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
                        {shukkeStepOf(r).name}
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
                    {isShukke(r) && <span className="block text-purple-700">出家</span>}
                    {r.hiddenByTeacher && <span className="block text-amber-700">先生が非表示</span>}
                    {!r.nickname && r.nicknameResetAt && <span className="block text-amber-700">匿名に戻した（{resetDay(r.nicknameResetAt)}）</span>}
                    {r.visible && !r.hiddenByTeacher && <span className="text-green-700">出ている</span>}
                  </td>
                  <td className="py-1.5 whitespace-nowrap">
                    {r.nickname && (
                      <button
                        disabled={busy === r.pid}
                        onClick={() => void resetNickname(r)}
                        className="mr-1.5 px-2.5 py-1 rounded border border-amber-400 text-xs text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                      >
                        匿名に戻す
                      </button>
                    )}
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

const TH = "py-1.5 pr-4 font-medium whitespace-nowrap";

/** 出家した生徒の表：だれが、どの段で、どんな修行をしているか */
function ShukkeTable({ rows }: { rows: Row[] }) {
  const now = [...GYO_KINDS.map((k) => [k, GYO[k].name] as const), ...REST_KEYS.map((k) => [k, REST[k]] as const)]
    .map(([k, name]) => ({ name, n: rows.filter((r) => gyoNow(r) === k).length }))
    .filter((x) => x.n > 0);
  return (
    <>
      <p className="mb-2 text-sm text-slate-700">
        いまの修行：{now.map((x) => `${x.name} ${x.n}人`).join("・")}
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className={TH}>生徒</th>
              <th className={TH}>修行の段</th>
              <th className={TH}>いまの修行</th>
              <th className={TH}>やり遂げた修行</th>
              <th className={`${TH} text-right`}>点数</th>
              <th className={TH}>更新</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 align-top text-slate-700">
            {rows.map((r) => {
              const step = shukkeStepOf(r);
              const done = r.shugyo?.done;
              const kinds = GYO_KINDS.filter((k) => (done?.[k] ?? 0) > 0).map((k) => `${GYO[k].name} ${done?.[k]}`);
              return (
                <tr key={r.pid}>
                  <td className="whitespace-nowrap py-2 pr-4">
                    {who(r)}
                    {r.nickname && <span className="block text-xs text-slate-500">{r.nickname}</span>}
                  </td>
                  <td className="whitespace-nowrap py-2 pr-4">
                    <span className="font-medium text-slate-800">{step.name}</span>
                    <span className="block text-xs text-slate-500">{step.n}段目</span>
                  </td>
                  <td className="whitespace-nowrap py-2 pr-4">
                    <NowGyo r={r} />
                  </td>
                  <td className="min-w-[9rem] py-2 pr-4">
                    {kinds.length > 0 ? kinds.join("・") : r.shugyo && <span className="text-slate-400">まだ</span>}
                    {(done?.mae ?? 0) > 0 && <span className="block text-xs text-slate-500">ほかに、修行が始まる前に上がった段 {done?.mae}</span>}
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums">{r.score}</td>
                  <td className="whitespace-nowrap py-2 text-xs text-slate-500">{mdOf(r.shugyoAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="mt-3 text-xs leading-relaxed text-slate-500">
        <summary className="cursor-pointer py-1 font-medium">修行の種類</summary>
        <p>段は、単語の点数と、やり遂げた修行の数の両方で上がります。どの修行にするかは、生徒が自分で選びます。</p>
        <ul className="mt-1 list-disc pl-5">
          {GYO_KINDS.map((k) => (
            <li key={k}>
              <span className="font-medium text-slate-700">
                {GYO[k].name}（{GYO[k].yomi}）
              </span>
              　{GYO[k].how}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

/** いまの修行と進み */
function NowGyo({ r }: { r: Row }) {
  const k = gyoNow(r);
  if (k in REST) return <span className={k === "wait" || k === "top" ? "text-slate-600" : "text-slate-400"}>{REST[k as keyof typeof REST]}</span>;
  const { name, unit } = GYO[k as GyoKind];
  const n = r.shugyo?.prog ?? 0;
  const goal = r.shugyo?.goal || 1;
  return (
    <>
      <span className="font-medium text-slate-800">{name}</span>{" "}
      <span className="tabular-nums">
        {n}/{goal}
        {unit}
      </span>
      <span className="mt-1 block h-1.5 w-24 overflow-hidden rounded-full bg-purple-100" aria-hidden>
        <span className="block h-full rounded-full bg-purple-600" style={{ width: `${Math.min(100, (n / goal) * 100)}%` }} />
      </span>
    </>
  );
}
