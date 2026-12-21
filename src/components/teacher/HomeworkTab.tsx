import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import bundledKobunQ from "@/data/kobunQ.v2.slim.json";
import indexJson from "@/data/grammarTopicIndex.json";
import { CURRICULUM, orderIndex } from "@/lib/kobun/curriculum";
import { topicMetaFromIndex } from "@/lib/kobun/grammarTopicMeta";
import { SCHOOLS, schoolLabel } from "@/lib/schools";
import {
  STATUS_LABEL,
  contentLine,
  formatJst,
  homeworkCsv,
  homeworkInputError,
  homeworkStatus,
  isOpenForStudent,
  jstDay,
  overallRatio,
  qidsInRange,
  type Homework,
  type HomeworkStatus,
  type StudentProgress,
} from "@/lib/homeworkRules";

// 教員画面「宿題」タブ（2026-12-21）。学校（cohort）ごとに宿題を出し、生徒ごとの進み具合を見る。
// API = /api/teacher の listHomeworks・setHomework・homeworkProgress（api/_teacher_homework.ts）。
// 判定の決まり = src/lib/homeworkRules.ts、表と集計 = supabase/migrations/033_homework.sql。
// 個人の表示は「学校コード＋年-組-番号」だけ（氏名・メールは出さない）。

type CallAPI = (path: string, body?: unknown) => Promise<any>;

type Student = StudentProgress & { school: string; grade: number | null; cls: number | null; num: number | null };

type Progress = {
  homework: Homework;
  filter: { grade: number | null; cls: number | null; late: boolean };
  grades: number[];
  classes: number[];
  topicTotals: Record<string, number>;
  students: Student[];
  piiDecrypted: boolean;
  generatedAt: string;
};

/** 単語の qid（単語データの並びのまま） */
const ALL_QIDS: string[] = (bundledKobunQ as Array<{ qid: string }>).map((q) => q.qid);

const topicTitle = (id: string) => topicMetaFromIndex(id)?.title ?? id;

/**
 * 宿題に選べる文法の単元。文法道場の並び（CURRICULUM）にあり、単語の単元（vocab-）でないもの。
 * 表現のクイズ（慣用表現・複合表現・表現別文法）は grammar_drills に問題が無く数えられないので出さない。
 */
const TOPIC_GROUPS: { category: string; ids: string[] }[] = (() => {
  const index = indexJson as unknown as Record<string, { category: string }>;
  const ids = CURRICULUM.filter((id) => !id.startsWith("vocab-") && Object.prototype.hasOwnProperty.call(index, id));
  ids.sort((a, b) => orderIndex(a) - orderIndex(b));
  const groups: { category: string; ids: string[] }[] = [];
  for (const id of ids) {
    const cat = index[id].category || "その他";
    let g = groups.find((x) => x.category === cat);
    if (!g) groups.push((g = { category: cat, ids: [] }));
    g.ids.push(id);
  }
  return groups;
})();

/** API のエラーの本文（{"error": "..."}）から文だけを取り出す */
function errText(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  try {
    const j = JSON.parse(raw);
    if (j && typeof j.error === "string") return j.error === "unauthorized" ? "この操作をする権限がありません。" : j.error;
  } catch {
    /* JSON でなければそのまま */
  }
  return raw;
}

type ListState = "open" | "waiting" | "past" | "withdrawn";
function listState(h: Homework, today: string): ListState {
  if (!h.active) return "withdrawn";
  if (isOpenForStudent(h)) return "open";
  if (h.dueDate < today) return "past";
  return "waiting";
}
const LIST_STATE: Record<ListState, { label: string; cls: string }> = {
  open: { label: "生徒に出ている", cls: "bg-green-100 text-green-800" },
  waiting: { label: "出す日の前", cls: "bg-sky-100 text-sky-800" },
  past: { label: "締切を過ぎた", cls: "bg-slate-200 text-slate-700" },
  withdrawn: { label: "取り下げ済み", cls: "bg-amber-100 text-amber-800" },
};

const STATUS_BADGE: Record<HomeworkStatus, string> = {
  done: "bg-green-600 text-white",
  doing: "bg-amber-100 text-amber-800 border border-amber-300",
  none: "bg-slate-100 text-slate-600 border border-slate-300",
};

const gradeLabel = (g: number | null) => (g == null ? "全学年" : `${g}年`);
const BTN = "px-3 py-1.5 rounded border border-slate-300 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const BTN_MAIN = "px-4 py-2 rounded bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50";
const INPUT = "mt-1 w-full border border-slate-300 rounded px-3 py-2";

type View = { kind: "list" } | { kind: "form"; hw: Homework | null } | { kind: "progress"; id: string };

export default function HomeworkTab({ callAPI, own }: { callAPI: CallAPI; own?: string }) {
  const [cohort, setCohort] = useState(own ?? "default");
  const [rows, setRows] = useState<Homework[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [view, setView] = useState<View>({ kind: "list" });
  // 学校を続けて切り替えたとき、遅れて届いた前の学校の一覧で上書きしない（最後に頼んだ分だけ使う）
  const listSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++listSeq.current;
    setErr(null);
    setRows(null);
    try {
      const data = await callAPI(`/api/teacher?action=listHomeworks&cohort=${encodeURIComponent(cohort)}`);
      if (seq !== listSeq.current) return;
      setRows(Array.isArray(data?.rows) ? data.rows : []);
    } catch (e) {
      if (seq !== listSeq.current) return;
      setRows([]);
      setErr(errText(e));
    }
  }, [callAPI, cohort]);

  useEffect(() => {
    void load();
  }, [load]);

  const schoolSelect = !own && (
    <label className="flex items-center gap-2 text-sm">
      <span className="font-medium text-slate-700">学校</span>
      <select
        value={cohort}
        onChange={(e) => {
          setCohort(e.target.value);
          setView({ kind: "list" });
          setMsg(null);
        }}
        className="border border-slate-300 rounded px-2 py-1.5"
      >
        {Object.entries(SCHOOLS).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );

  if (view.kind === "form")
    return (
      <HomeworkForm
        callAPI={callAPI}
        cohort={cohort}
        sendCohort={!own}
        hw={view.hw}
        onCancel={() => setView(view.hw ? { kind: "progress", id: view.hw.id } : { kind: "list" })}
        onSaved={(text) => {
          setMsg(text);
          setView({ kind: "list" });
          void load();
        }}
      />
    );

  if (view.kind === "progress")
    return (
      <ProgressView
        callAPI={callAPI}
        id={view.id}
        onBack={() => setView({ kind: "list" })}
        onEdit={(hw) => setView({ kind: "form", hw })}
      />
    );

  const today = jstDay();
  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h2 className="text-lg font-bold text-slate-800 mb-1">宿題</h2>
      <p className="text-sm text-slate-600 mb-3">
        {own ? `${schoolLabel(own)}の` : "学校ごとに"}
        宿題を出し、生徒ごとの進み具合を見ます。宿題の行を押すと、進み具合が開きます。
      </p>
      <details className="mb-3 text-xs leading-relaxed text-slate-500">
        <summary className="cursor-pointer py-1 font-medium">くわしい説明</summary>
        <p>宿題の中身は、単語の番号の範囲と文法道場の単元です。どちらか一方だけでも出せます。</p>
        <p className="mt-1">
          「済み」は、範囲の意味をすべて1回は正解し、単元の問題もすべて1回は正解した状態です。期間内に1問も答えていない生徒は「未着手」、それ以外は「途中」です。
        </p>
        <p className="mt-1">
          数える期間は、出した日の0時から締切日の終わりまでです。単語は選択式と記述の形式だけを数えます。○×と、間違えた問題の「もう一度」は数えません。
        </p>
      </details>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        {schoolSelect}
        <button onClick={() => setView({ kind: "form", hw: null })} className={BTN_MAIN}>
          新しい宿題を出す
        </button>
        <button onClick={() => void load()} className={`${BTN} ml-auto`}>
          更新
        </button>
      </div>

      {msg && <p className="text-sm text-green-700 mb-2">{msg}</p>}
      {err && <p className="text-sm text-red-600 mb-2">{err}</p>}
      {rows === null && <p className="text-sm text-slate-500">読み込み中…</p>}
      {rows && rows.length === 0 && !err && <p className="text-sm text-slate-500">まだ宿題はありません。</p>}

      {rows && rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-1.5 pr-3 font-medium">名前</th>
                <th className="py-1.5 pr-3 font-medium">中身</th>
                <th className="py-1.5 pr-3 font-medium whitespace-nowrap">期間</th>
                <th className="py-1.5 pr-3 font-medium whitespace-nowrap">対象</th>
                <th className="py-1.5 font-medium">状態</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...rows]
                .sort((a, b) => (a.dueDate < b.dueDate ? 1 : a.dueDate > b.dueDate ? -1 : 0))
                .map((h) => {
                  const st = LIST_STATE[listState(h, today)];
                  return (
                    <tr
                      key={h.id}
                      onClick={() => setView({ kind: "progress", id: h.id })}
                      className={`cursor-pointer hover:bg-blue-50 ${h.active ? "" : "text-slate-400"}`}
                    >
                      <td className="py-2 pr-3 font-medium text-blue-700 underline underline-offset-2">{h.title}</td>
                      <td className="py-2 pr-3 min-w-[10rem]">{contentLine(h, topicTitle)}</td>
                      <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
                        {h.startDate}〜{h.dueDate}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">{gradeLabel(h.grade)}</td>
                      <td className="py-2 whitespace-nowrap">
                        <span className={`inline-block px-2 py-0.5 rounded text-xs ${st.cls}`}>{st.label}</span>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---- 作る・直す ---------------------------------------------------------------------------

function HomeworkForm({
  callAPI,
  cohort,
  sendCohort,
  hw,
  onCancel,
  onSaved,
}: {
  callAPI: CallAPI;
  cohort: string;
  /** 全校の人のときだけ、作るときに学校を送る（学校の先生はサーバーが自分の学校に決める） */
  sendCohort: boolean;
  hw: Homework | null;
  onCancel: () => void;
  onSaved: (msg: string) => void;
}) {
  const [title, setTitle] = useState(hw?.title ?? "");
  const [grade, setGrade] = useState(hw?.grade != null ? String(hw.grade) : "");
  const [wordFrom, setWordFrom] = useState(hw?.wordFrom != null ? String(hw.wordFrom) : "");
  const [wordTo, setWordTo] = useState(hw?.wordTo != null ? String(hw.wordTo) : "");
  const [topics, setTopics] = useState<string[]>(hw?.topics ?? []);
  const [startDate, setStartDate] = useState(hw?.startDate ?? jstDay());
  const [dueDate, setDueDate] = useState(hw?.dueDate ?? "");
  const [note, setNote] = useState(hw?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** 開いたときに選んである単元の分野だけ、最初から開いておく（選び直しで閉じないよう、初めの1回だけ決める） */
  const [openAtStart] = useState(() => new Set(TOPIC_GROUPS.filter((g) => g.ids.some((id) => topics.includes(id))).map((g) => g.category)));

  const num = (s: string) => (s.trim() === "" ? null : Number(s.trim()));
  const input = {
    title: title.trim(),
    grade: grade === "" ? null : Number(grade),
    wordFrom: num(wordFrom),
    wordTo: num(wordTo),
    topics,
    startDate,
    dueDate,
  };
  const wordTotal = useMemo(
    () => (input.wordFrom != null && input.wordTo != null && input.wordFrom <= input.wordTo ? qidsInRange(ALL_QIDS, input.wordFrom, input.wordTo).length : 0),
    [input.wordFrom, input.wordTo],
  );

  const toggle = (id: string) => setTopics((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id].sort((a, b) => orderIndex(a) - orderIndex(b))));

  const save = async () => {
    const bad = homeworkInputError(input);
    if (bad) return setErr(bad);
    // 単語データは No.368 まで。範囲に意味が1つも無いと、生徒には何も出ず全員が未着手のままになる
    if (input.wordFrom != null && wordTotal === 0) return setErr("この範囲には単語がありません。番号を確かめてください。");
    setBusy(true);
    setErr(null);
    try {
      const body: Record<string, unknown> = { action: "setHomework", ...input, note: note.trim() };
      if (hw) body.id = hw.id;
      else if (sendCohort) body.cohort = cohort;
      await callAPI("/api/teacher", body);
      // 取り下げてある宿題は、中身を保存したうえで出し直す（ボタンの名前どおり生徒に出す）
      if (hw && !hw.active) await callAPI("/api/teacher", { action: "setHomework", id: hw.id, active: true });
      onSaved(hw ? `「${input.title}」を保存しました。` : `「${input.title}」を保存しました。出した日から生徒のホームに出ます。`);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const setActive = async (active: boolean) => {
    if (!hw) return;
    setBusy(true);
    setErr(null);
    try {
      await callAPI("/api/teacher", { action: "setHomework", id: hw.id, active });
      onSaved(active ? `「${hw.title}」を出し直しました。` : `「${hw.title}」を取り下げました。生徒のホームから消えます。`);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-4 sm:p-6 max-w-3xl">
      <button onClick={onCancel} className="text-sm text-blue-700 underline mb-2">
        ← 戻る
      </button>
      <h2 className="text-lg font-bold text-slate-800 mb-1">{hw ? "宿題を直す" : "新しい宿題"}</h2>
      <p className="text-sm text-slate-600 mb-4">{schoolLabel(hw?.cohort ?? cohort)}の宿題です。</p>
      {hw && !hw.active && <p className="text-sm text-amber-700 mb-3">この宿題は取り下げてあります。生徒のホームには出ていません。</p>}

      <div className="grid grid-cols-2 gap-4">
        <label className="block col-span-2">
          <span className="text-sm font-bold text-slate-700">名前</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="冬休みの宿題" className={INPUT} />
        </label>

        <label className="block col-span-2 sm:col-span-1">
          <span className="text-sm font-bold text-slate-700">対象の学年</span>
          <select value={grade} onChange={(e) => setGrade(e.target.value)} className={INPUT}>
            <option value="">指定なし</option>
            <option value="1">1年</option>
            <option value="2">2年</option>
            <option value="3">3年</option>
          </select>
        </label>
        <div className="hidden sm:block" />

        <label className="block">
          <span className="text-sm font-bold text-slate-700">単語の範囲（から）</span>
          <input type="number" inputMode="numeric" value={wordFrom} onChange={(e) => setWordFrom(e.target.value)} placeholder="101" className={INPUT} />
        </label>
        <label className="block">
          <span className="text-sm font-bold text-slate-700">単語の範囲（まで）</span>
          <input type="number" inputMode="numeric" value={wordTo} onChange={(e) => setWordTo(e.target.value)} placeholder="150" className={INPUT} />
        </label>
        <p className="col-span-2 -mt-2 text-xs text-slate-500">
          単語を出さないときは、両方を空にします。
          {wordTotal > 0 && ` この範囲の意味の数は ${wordTotal} です。`}
          {wordTotal === 0 && input.wordFrom != null && input.wordTo != null && input.wordFrom <= input.wordTo && (
            <span className="text-amber-700"> この範囲には単語がありません。</span>
          )}
        </p>

        <fieldset className="col-span-2">
          <legend className="text-sm font-bold text-slate-700">
            文法の単元<span className="ml-2 font-normal text-slate-500">{topics.length > 0 ? `${topics.length}つ選んでいます` : "選ばなくてもよい"}</span>
          </legend>
          <div className="mt-1 space-y-2">
            {TOPIC_GROUPS.map((g) => {
              const n = g.ids.filter((id) => topics.includes(id)).length;
              return (
                <details key={g.category} open={openAtStart.has(g.category) || undefined} className="border border-slate-200 rounded">
                  <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-slate-700">
                    {g.category}
                    {n > 0 && <span className="ml-2 text-blue-700">{n}つ</span>}
                  </summary>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 px-3 pb-3">
                    {g.ids.map((id) => (
                      <label key={id} className="flex items-center gap-2 text-sm text-slate-700 min-h-[32px]">
                        <input type="checkbox" checked={topics.includes(id)} onChange={() => toggle(id)} className="h-4 w-4" />
                        {topicTitle(id)}
                      </label>
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
        </fieldset>

        <label className="block">
          <span className="text-sm font-bold text-slate-700">出した日</span>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={INPUT} />
        </label>
        <label className="block">
          <span className="text-sm font-bold text-slate-700">締切</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={INPUT} />
        </label>

        <label className="block col-span-2">
          <span className="text-sm font-bold text-slate-700">ひとこと（任意）</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="締切の日の朝に小テストをします" className={INPUT} />
        </label>
      </div>

      {err && <p className="text-sm text-red-600 mt-4">{err}</p>}

      <div className="flex flex-wrap items-center gap-2 mt-5">
        <button onClick={() => void save()} disabled={busy} className={BTN_MAIN}>
          保存して生徒に出す
        </button>
        {hw &&
          (hw.active ? (
            <button onClick={() => void setActive(false)} disabled={busy} className={`${BTN} border-amber-400 text-amber-800`}>
              取り下げる
            </button>
          ) : (
            <button onClick={() => void setActive(true)} disabled={busy} className={BTN}>
              出し直す
            </button>
          ))}
        <button onClick={onCancel} disabled={busy} className={BTN}>
          やめる
        </button>
      </div>
    </div>
  );
}

// ---- 進み具合 ------------------------------------------------------------------------------

type StatusFilter = "all" | HomeworkStatus;
const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "全員" },
  { value: "done", label: STATUS_LABEL.done },
  { value: "doing", label: STATUS_LABEL.doing },
  { value: "none", label: STATUS_LABEL.none },
];

const who = (s: Student) => `${s.school} ${s.grade ?? "?"}-${s.cls ?? "?"}-${s.num ?? "?"}`;
const pctOf = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 100));
const TH = "py-1.5 pr-3 font-medium whitespace-nowrap";
const TD = "py-1.5 pr-3 whitespace-nowrap tabular-nums";

function ProgressView({
  callAPI,
  id,
  onBack,
  onEdit,
}: {
  callAPI: CallAPI;
  id: string;
  onBack: () => void;
  onEdit: (hw: Homework) => void;
}) {
  /** 学年は "" で「宿題の対象の学年（サーバーが決める）」 */
  const [grade, setGrade] = useState("");
  const [cls, setCls] = useState("");
  const [late, setLate] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [data, setData] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  // 絞り込みを続けて変えたとき、遅れて届いた前の条件の応答で上書きしない（最後に頼んだ分だけ使う）
  const progressSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++progressSeq.current;
    setLoading(true);
    setErr(null);
    try {
      const q = new URLSearchParams({ action: "homeworkProgress", id });
      if (grade !== "" && grade !== "all") q.set("grade", grade);
      if (cls !== "") q.set("cls", cls);
      if (late) q.set("late", "1");
      const next = await callAPI(`/api/teacher?${q.toString()}`);
      if (seq !== progressSeq.current) return;
      setData(next);
    } catch (e) {
      if (seq !== progressSeq.current) return;
      setErr(errText(e));
    } finally {
      if (seq === progressSeq.current) setLoading(false);
    }
  }, [callAPI, id, grade, cls, late]);

  useEffect(() => {
    void load();
  }, [load]);

  const hw = data?.homework ?? null;
  const topics = hw?.topics ?? [];
  const topicTotals = data?.topicTotals ?? {};
  const wordTotal = useMemo(() => (hw ? qidsInRange(ALL_QIDS, hw.wordFrom, hw.wordTo).length : 0), [hw]);
  const hasWords = hw?.wordFrom != null && hw?.wordTo != null;

  const judged = useMemo(
    () =>
      (data?.students ?? [])
        .map((s) => ({ s, status: homeworkStatus(s, wordTotal, topicTotals, topics), ratio: overallRatio(s, wordTotal, topicTotals, topics) }))
        .sort(
          (a, b) =>
            (a.s.grade ?? 99) - (b.s.grade ?? 99) || (a.s.cls ?? 99) - (b.s.cls ?? 99) || (a.s.num ?? 999) - (b.s.num ?? 999),
        ),
    [data, wordTotal, topicTotals, topics],
  );
  const shown = statusFilter === "all" ? judged : judged.filter((x) => x.status === statusFilter);

  /** 組ごとのまとめ（学年が全学年なら「年-組」で分ける） */
  const byClass = useMemo(() => {
    const m = new Map<string, { label: string; n: number; done: number; doing: number; none: number; order: number }>();
    for (const { s, status } of judged) {
      const key = `${s.grade ?? "?"}-${s.cls ?? "?"}`;
      let r = m.get(key);
      if (!r) {
        const label = s.cls == null ? `${s.grade ?? "?"}年（組なし）` : `${s.grade ?? "?"}年${s.cls}組`;
        m.set(key, (r = { label, n: 0, done: 0, doing: 0, none: 0, order: (s.grade ?? 99) * 1000 + (s.cls ?? 999) }));
      }
      r.n++;
      r[status]++;
    }
    return [...m.values()].sort((a, b) => a.order - b.order);
  }, [judged]);
  const total = useMemo(
    () => judged.reduce((t, { status }) => ({ ...t, n: t.n + 1, [status]: t[status] + 1 }), { n: 0, done: 0, doing: 0, none: 0 }),
    [judged],
  );

  const currentGrade = data?.filter.grade ?? null;
  const currentCls = data?.filter.cls ?? null;

  const downloadCsv = () => {
    if (!hw || !data) return;
    const csv = homeworkCsv(
      judged.map(({ s, status }) => ({ school: s.school, grade: s.grade, cls: s.cls, num: s.num, status, p: s })),
      wordTotal,
      topics,
      topicTotals,
      topicTitle,
    );
    const safe = hw.title.replace(/[\\/:*?"<>|\s]+/g, "_");
    const scope = `${currentGrade == null ? "全学年" : `${currentGrade}年`}${currentCls == null ? "" : `${currentCls}組`}`;
    const url = URL.createObjectURL(new Blob([String.fromCharCode(0xfeff) + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `宿題_${safe}_${scope}_${jstDay()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <button onClick={onBack} className="text-sm text-blue-700 underline mb-2">
        ← 宿題の一覧へ
      </button>

      {hw && (
        <div className="mb-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-lg font-bold text-slate-800">{hw.title}</h2>
            <span className="text-sm text-slate-500">{schoolLabel(hw.cohort)}</span>
            {!hw.active && <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800">取り下げ済み</span>}
            <button onClick={() => onEdit(hw)} className={`${BTN} ml-auto`}>
              中身を直す
            </button>
          </div>
          <p className="text-sm text-slate-700 mt-1">{contentLine(hw, topicTitle)}</p>
          <p className="text-sm text-slate-600 tabular-nums">
            期間 {hw.startDate}〜{hw.dueDate}・対象 {gradeLabel(hw.grade)}
          </p>
          {hw.note && <p className="text-sm text-slate-600">ひとこと：{hw.note}</p>}
          <p className="text-xs text-slate-500 mt-1">
            全体の数 = {hasWords ? `単語の意味 ${wordTotal}` : ""}
            {hasWords && topics.length > 0 ? "・" : ""}
            {topics.map((t) => `${topicTitle(t)} ${topicTotals[t] ?? 0}問`).join("・")}
          </p>
        </div>
      )}

      {data && (
        <div className="flex flex-wrap items-center gap-3 mb-3 text-sm">
          <label className="flex items-center gap-1">
            <span className="font-medium text-slate-700">学年</span>
            <select
              value={currentGrade == null ? "all" : String(currentGrade)}
              onChange={(e) => {
                setGrade(e.target.value);
                setCls("");
              }}
              className="border border-slate-300 rounded px-2 py-1"
            >
              {hw?.grade == null && <option value="all">全学年</option>}
              {[...new Set([...(data.grades ?? []), ...(currentGrade != null ? [currentGrade] : [])])]
                .sort((a, b) => a - b)
                .map((g) => (
                  <option key={g} value={String(g)}>
                    {g}年
                  </option>
                ))}
            </select>
          </label>
          <label className="flex items-center gap-1">
            <span className="font-medium text-slate-700">組</span>
            <select value={currentCls == null ? "" : String(currentCls)} onChange={(e) => setCls(e.target.value)} className="border border-slate-300 rounded px-2 py-1">
              <option value="">全組</option>
              {(data.classes ?? []).map((c) => (
                <option key={c} value={String(c)}>
                  {c}組
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 min-h-[32px]">
            <input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} className="h-4 w-4" />
            <span className="text-slate-700">締切のあとの分も含める</span>
          </label>
          <button onClick={() => void load()} disabled={loading} className={`${BTN} ml-auto`}>
            更新
          </button>
        </div>
      )}

      {err && <p className="text-sm text-red-600 mb-2">{err}</p>}
      {loading && <p className="text-sm text-slate-500 mb-2">読み込み中…</p>}
      {data && !data.piiDecrypted && <p className="text-sm text-amber-700 mb-2">年・組・番号を読めませんでした。</p>}

      {data && !loading && judged.length === 0 && <p className="text-sm text-slate-500">該当する生徒はいません。</p>}

      {data && judged.length > 0 && (
        <>
          <h3 className="text-base font-semibold text-slate-800 mt-2 mb-1">組ごとのまとめ</h3>
          <div className="overflow-x-auto mb-4">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                  <th className={TH}>組</th>
                  <th className={`${TH} text-right`}>人数</th>
                  <th className={`${TH} text-right`}>済み</th>
                  <th className={`${TH} text-right`}>途中</th>
                  <th className={`${TH} text-right`}>未着手</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {[...byClass, ...(byClass.length > 1 ? [{ label: "全体", ...total, order: 1e9 }] : [])].map((r) => (
                  <tr key={r.label} className={r.label === "全体" ? "font-medium bg-slate-50" : undefined}>
                    <td className={TD}>{r.label}</td>
                    <td className={`${TD} text-right`}>{r.n}</td>
                    {(["done", "doing", "none"] as const).map((k) => (
                      <td key={k} className={`${TD} text-right`}>
                        {r[k]}人<span className="ml-1 text-xs text-slate-500">（{pctOf(r[k], r.n)}%）</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-2">
            <h3 className="text-base font-semibold text-slate-800 mr-2">生徒ごとの進み具合</h3>
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => setStatusFilter(f.value)}
                className={`px-3 py-1 rounded-full text-sm border ${
                  statusFilter === f.value ? "bg-blue-600 text-white border-blue-600" : "text-slate-600 border-slate-300 hover:bg-slate-50"
                }`}
              >
                {f.label}
                <span className="ml-1 tabular-nums opacity-80">{f.value === "all" ? total.n : total[f.value]}</span>
              </button>
            ))}
            <button onClick={downloadCsv} className={`${BTN} ml-auto`}>
              CSV に書き出す
            </button>
          </div>
          <p className="text-xs text-slate-500 mb-2">CSV には、状態の絞り込みにかかわらず、この学年・組の全員が入ります。</p>

          {shown.length === 0 ? (
            <p className="text-sm text-slate-500">該当する生徒はいません。</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                    <th className={TH}>生徒</th>
                    <th className={TH}>状態</th>
                    <th className={TH}>全体の進み</th>
                    {hasWords && (
                      <>
                        <th className={`${TH} text-right`}>単語 正解/全体</th>
                        <th className={`${TH} text-right`}>答えた</th>
                        <th className={`${TH} text-right`}>2回以上間違えた</th>
                      </>
                    )}
                    {topics.map((t) => (
                      <th key={t} className={`${TH} text-right`}>
                        {topicTitle(t)}
                      </th>
                    ))}
                    <th className={TH}>最後に解いた日時</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {shown.map(({ s, status, ratio }, i) => (
                    <tr key={`${who(s)}-${i}`}>
                      <td className={TD}>{who(s)}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">
                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${STATUS_BADGE[status]}`}>{STATUS_LABEL[status]}</span>
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">
                        <span className="tabular-nums">{ratio.pct}%</span>
                        <span className="mt-1 block h-1.5 w-24 overflow-hidden rounded-full bg-slate-200" aria-hidden>
                          <span
                            className={`block h-full rounded-full ${status === "done" ? "bg-green-600" : "bg-blue-500"}`}
                            style={{ width: `${Math.min(100, ratio.pct)}%` }}
                          />
                        </span>
                      </td>
                      {hasWords && (
                        <>
                          <td className={`${TD} text-right`}>
                            {s.wordCorrect}/{wordTotal}
                          </td>
                          <td className={`${TD} text-right`}>{s.wordAnswered}</td>
                          <td className={`${TD} text-right`}>{s.wordWrong2}</td>
                        </>
                      )}
                      {topics.map((t) => (
                        <td key={t} className={`${TD} text-right`}>
                          {(topicTotals[t] ?? 0) === 0 ? "—" : `${s.topics[t]?.correct ?? 0}/${topicTotals[t]}`}
                        </td>
                      ))}
                      <td className={`${TD} text-slate-500`}>{s.last ? formatJst(s.last) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {topics.some((t) => (topicTotals[t] ?? 0) === 0) && (
            <p className="mt-2 text-xs text-slate-500">「—」の単元は問題がまだ無いので、済みの判定に入れていません。</p>
          )}
          <p className="mt-2 text-xs text-slate-400">集計 {data.generatedAt ? formatJst(data.generatedAt) : ""}</p>
        </>
      )}
    </div>
  );
}
