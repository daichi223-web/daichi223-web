// 宿題の決まり（2026-12-21。表と集計 = supabase/migrations/033_homework.sql）。
// 教員画面（components/teacher/HomeworkTab.tsx）・生徒のホーム（components/HomeHomework.tsx）・API（api/_teacher_homework.ts）で共用する。
// 通信しない純関数だけを置く。API からも読むので、ここから別の自作モジュールを import するときは .js を付ける。

/**
 * 宿題の単語で数える出題形式（learning_events.format）。選択式と記述。○×は入れない。
 * 誤答の書き出し（api/_wordRange.ts の CHOICE_WORD_FORMATS＋WRITING_WORD_FORMATS）と同じ。テストで一致を固定。
 */
export const HOMEWORK_WORD_FORMATS = [
  "word-meaning",
  "word-reverse",
  "sentence-meaning",
  "blank-fill",
  "example-comprehension",
  "meaning-writing",
  "context-writing",
];

export type Homework = {
  id: string;
  cohort: string;
  title: string;
  grade: number | null;
  wordFrom: number | null;
  wordTo: number | null;
  topics: string[];
  startDate: string; // YYYY-MM-DD（JST）
  dueDate: string; // YYYY-MM-DD（JST）
  note: string | null;
  active: boolean;
  updatedAt?: string | null;
};

/** DB の行 → Homework */
export function homeworkFromRow(r: Record<string, any>): Homework {
  return {
    id: String(r.id),
    cohort: String(r.cohort ?? "default"),
    title: String(r.title ?? ""),
    grade: r.grade ?? null,
    wordFrom: r.word_from ?? null,
    wordTo: r.word_to ?? null,
    topics: Array.isArray(r.topics) ? r.topics.map(String) : [],
    startDate: String(r.start_date ?? ""),
    dueDate: String(r.due_date ?? ""),
    note: r.note ?? null,
    active: r.active !== false,
    updatedAt: r.updated_at ?? null,
  };
}

/** 範囲の意味（qid）。番号が from〜to の qid を、データの並びのまま返す */
export function qidsInRange(qids: Iterable<string>, from: number | null, to: number | null): string[] {
  if (from == null || to == null) return [];
  const out: string[] = [];
  for (const q of qids) {
    const m = /^(\d+)-\d+$/.exec(q);
    if (!m) continue;
    const n = Number(m[1]);
    if (n >= from && n <= to) out.push(q);
  }
  return out;
}

export type HomeworkStatus = "done" | "doing" | "none";
export const STATUS_LABEL: Record<HomeworkStatus, string> = { done: "済み", doing: "途中", none: "未着手" };

/** 生徒1人の数（教員画面の1行） */
export type StudentProgress = {
  /** 範囲の意味のうち、期間内に1回でも答えた数・1回でも正解した数・2回以上間違えた数 */
  wordAnswered: number;
  wordCorrect: number;
  wordWrong2: number;
  /** 単元 → 答えた問題の数・正解した問題の数 */
  topics: Record<string, { answered: number; correct: number }>;
  last: string | null;
};

export const emptyProgress = (): StudentProgress => ({ wordAnswered: 0, wordCorrect: 0, wordWrong2: 0, topics: {}, last: null });

/**
 * 済み・途中・未着手。
 *   済み   … 範囲の意味をすべて1回は正解 かつ 単元ごとに問題をすべて1回は正解
 *   未着手 … 期間内に宿題の中身へ1問も答えていない
 *   途中   … それ以外
 * 分母が 0 の部分（範囲に意味が無い・単元に問題が無い）は、済みの判定から外す。
 */
export function homeworkStatus(
  p: StudentProgress,
  wordTotal: number,
  topicTotals: Record<string, number>,
  topics: string[],
): HomeworkStatus {
  const anyAnswer = p.wordAnswered > 0 || topics.some((t) => (p.topics[t]?.answered ?? 0) > 0);
  if (!anyAnswer) return "none";
  const wordsDone = wordTotal === 0 || p.wordCorrect >= wordTotal;
  const topicsDone = topics.every((t) => (topicTotals[t] ?? 0) === 0 || (p.topics[t]?.correct ?? 0) >= (topicTotals[t] ?? 0));
  return wordsDone && topicsDone ? "done" : "doing";
}

/** 宿題全体の進み（正解した数／全体の数）。単語の意味と単元の問題を合わせて数える */
export function overallRatio(p: StudentProgress, wordTotal: number, topicTotals: Record<string, number>, topics: string[]) {
  let done = Math.min(p.wordCorrect, wordTotal);
  let total = wordTotal;
  for (const t of topics) {
    const n = topicTotals[t] ?? 0;
    total += n;
    done += Math.min(p.topics[t]?.correct ?? 0, n);
  }
  return { done, total, pct: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/** 締切までの日数（JST の日付どうし。当日は 0、過ぎたら負） */
export function daysLeft(dueDate: string, now: Date = new Date()): number {
  const today = jstDay(now);
  return Math.round((Date.parse(dueDate + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 864e5);
}

/** JST の今日 "YYYY-MM-DD" */
export function jstDay(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
}

/** 生徒のホームに出すか（有効・出した日になった・締切日を過ぎていない） */
export function isOpenForStudent(h: Pick<Homework, "active" | "startDate" | "dueDate">, now: Date = new Date()): boolean {
  const today = jstDay(now);
  return h.active && h.startDate <= today && today <= h.dueDate;
}

/** 範囲の表記 「単語 101〜150」「単語 101〜150・き・けり」 */
export function contentLine(h: Pick<Homework, "wordFrom" | "wordTo" | "topics">, topicTitle: (id: string) => string): string {
  const parts: string[] = [];
  if (h.wordFrom != null && h.wordTo != null) parts.push(`単語 ${h.wordFrom}〜${h.wordTo}`);
  for (const t of h.topics) parts.push(topicTitle(t));
  return parts.join("・");
}

/** 入力の検査（API と画面で同じ）。だめならその理由、よければ null */
export function homeworkInputError(x: {
  title: string;
  wordFrom: number | null;
  wordTo: number | null;
  topics: string[];
  startDate: string;
  dueDate: string;
  grade: number | null;
}): string | null {
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  if (!x.title.trim()) return "名前を入れてください";
  if (x.title.trim().length > 60) return "名前は60字までです";
  const hasWords = x.wordFrom != null || x.wordTo != null;
  if (hasWords) {
    if (!Number.isInteger(x.wordFrom) || !Number.isInteger(x.wordTo)) return "単語の範囲は整数で入れてください";
    if ((x.wordFrom as number) < 1 || (x.wordTo as number) < (x.wordFrom as number) || (x.wordTo as number) > 999)
      return "単語の範囲は「から ≦ まで」で入れてください";
  }
  if (x.topics.length > 20) return "文法の単元は20までです";
  if (!hasWords && x.topics.length === 0) return "単語の範囲か文法の単元を選んでください";
  // 形だけでなく、実在する日付か（2026-02-31 などは DB で断られ 500 になるので、ここで止める）
  const realDay = (d: string) => {
    if (!DAY.test(d)) return false;
    const t = Date.parse(d + "T00:00:00Z");
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
  };
  if (!realDay(x.startDate) || !realDay(x.dueDate)) return "出した日と締切を入れてください";
  if (x.dueDate < x.startDate) return "締切は出した日より後にしてください";
  if (x.grade != null && ![1, 2, 3].includes(x.grade)) return "学年は1〜3です";
  return null;
}

// ---- CSV ---------------------------------------------------------------------------------

export type CsvRow = {
  school: string;
  grade: number | null;
  cls: number | null;
  num: number | null;
  status: HomeworkStatus;
  p: StudentProgress;
};

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** 教員画面の書き出し（BOM は呼び出し側で付ける）。個人は 学校・年・組・番号 だけ */
export function homeworkCsv(
  rows: CsvRow[],
  wordTotal: number,
  topics: string[],
  topicTotals: Record<string, number>,
  topicTitle: (id: string) => string,
): string {
  const head = ["学校", "年", "組", "番号", "状態", "進み(%)"];
  if (wordTotal > 0) head.push(`単語 正解(/${wordTotal})`, "単語 答えた", "単語 2回以上間違えた");
  for (const t of topics) head.push(`${topicTitle(t)} 正解(/${topicTotals[t] ?? 0})`);
  head.push("最後に解いた日時");
  const lines = [head.map(cell).join(",")];
  for (const r of rows) {
    const ratio = overallRatio(r.p, wordTotal, topicTotals, topics);
    const line: unknown[] = [r.school, r.grade, r.cls, r.num, STATUS_LABEL[r.status], ratio.pct];
    if (wordTotal > 0) line.push(r.p.wordCorrect, r.p.wordAnswered, r.p.wordWrong2);
    for (const t of topics) line.push(r.p.topics[t]?.correct ?? 0);
    line.push(r.p.last ? formatJst(r.p.last) : "");
    lines.push(line.map(cell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

/** ISO → "2026-12-21 18:05"（JST） */
export function formatJst(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Date(t + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
}
