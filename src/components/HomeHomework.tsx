/**
 * ホームの宿題カード（2026-12-21、ユーザー指示「宿題に出したいので、進捗をこまかく確認できるようにしたい。コホートごとに」）。
 *
 * 自分の学校（getCohort）の有効な宿題のうち、出した日になっていて締切日を過ぎていないものを、締切の近い順に3件まで出す。
 * 進み具合は my_homework_progress（supabase/migrations/033_homework.sql。本人が期間内に正解した qid と問題 id）から数える。
 *   単語 … 範囲の意味（qid）のうち正解した数／範囲の意味の数（分母は単語データ kobunQ.v2.slim.json から数える）
 *   文法 … 単元ごとに、正解した問題の数／単元の問題の数（topicTotals）
 * 関数は問題 id しか返さないので、単元が2つ以上の宿題だけ grammar_drills（誰でも読める）から id と単元を引いて分ける。
 * 単元が1つなら、返ってきた問題はすべてその単元のもの（関数が単元で絞っている）なので引かない。
 *
 * 出さない：お試しの端末・ログインしていない端末（匿名のまま）・表や関数が無い・通信の失敗（ホームを壊さない）。
 * 答えた記録（learning_events）は10件か5秒ごとにまとめて送られるので、読む前に flushEvents で送り切る。
 * 学習の記録が書かれたら読み直す（useLearningVersion）。
 * 決まりと共用の関数 = src/lib/homeworkRules.ts、数え方のテスト = src/tests/homeworkHome.test.ts。
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import bundledKobunQ from "@/data/kobunQ.v2.slim.json";
import { supabase } from "@/lib/supabase";
import { getCohort } from "@/lib/cohort";
import { isGuest } from "@/lib/guest";
import { getAccountStatus } from "@/lib/auth";
import { cachedProfile } from "@/lib/profile";
import { flushEvents } from "@/lib/learningEvents";
import { topicMetaFromIndex } from "@/lib/kobun/grammarTopicMeta";
import { useLearningVersion } from "@/hooks/useLearningVersion";
import {
  HOMEWORK_WORD_FORMATS,
  daysLeft,
  homeworkFromRow,
  isOpenForStudent,
  qidsInRange,
  type Homework,
} from "@/lib/homeworkRules";

// ---- 数え方（純関数） ------------------------------------------------------------------------

/** my_homework_progress の返り値 */
export type MyHomeworkResult = {
  words: string[];
  drills: string[];
  topicTotals: Record<string, number>;
};

/** 関数の返り値を確かめて読む。null（期間外・取り下げ・未ログイン）や形の違うものは null */
export function parseMyProgress(data: unknown): MyHomeworkResult | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const strs = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  const totals: Record<string, number> = {};
  if (d.topicTotals && typeof d.topicTotals === "object") {
    for (const [k, v] of Object.entries(d.topicTotals as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n)) totals[k] = n;
    }
  }
  return { words: strs(d.words), drills: strs(d.drills), topicTotals: totals };
}

/**
 * ホームに出す宿題。生徒に開いているもの（isOpenForStudent）を締切の近い順に max 件。
 * 学年の決まった宿題は、端末のプロフィールの学年が分かっていて違うときだけ外す（先生の登録は外さない）。
 */
export function pickHomeHomeworks(
  list: Homework[],
  me: { grade?: number | null; isTeacher?: boolean } = {},
  now: Date = new Date(),
  max = 3,
): Homework[] {
  return list
    .filter((h) => isOpenForStudent(h, now))
    .filter((h) => me.isTeacher || h.grade == null || me.grade == null || h.grade === me.grade)
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        a.startDate.localeCompare(b.startDate) ||
        a.title.localeCompare(b.title, "ja"),
    )
    .slice(0, max);
}

/** 単元の短い名前。「助動詞「き」」→「き」。索引に無い単元は id のまま */
export function shortTopicLabel(title: string | null | undefined, id: string): string {
  if (!title) return id;
  const m = /^助動詞「(.+)」$/.exec(title);
  return m ? m[1] : title;
}

export type CardPart =
  | { kind: "word"; label: string; done: number; total: number; remaining: string[] }
  | { kind: "topic"; id: string; label: string; done: number; total: number }
  /** 単元ごとに分けられなかったとき（問題と単元の対応が読めなかった）の、文法のまとめ */
  | { kind: "grammar"; label: string; done: number; total: number };

export type CardProgress = { parts: CardPart[]; complete: boolean };

/**
 * 宿題1件の進み。
 * rangeQids = 範囲の意味（qidsInRange の結果）。drillTopic = 問題 id → 単元（単元が1つのときは null でよい）。
 * 分母が 0 の部分（範囲に意味が無い・単元に問題が無い）は出さず、済みの判定からも外す（homeworkStatus と同じ）。
 */
export function homeworkCardProgress(
  h: Pick<Homework, "topics">,
  rangeQids: string[],
  res: MyHomeworkResult,
  drillTopic: ReadonlyMap<string, string> | null,
  topicTitle: (id: string) => string,
): CardProgress {
  const parts: CardPart[] = [];

  if (rangeQids.length > 0) {
    const correct = new Set(res.words);
    const remaining = rangeQids.filter((q) => !correct.has(q));
    parts.push({ kind: "word", label: "単語", done: rangeQids.length - remaining.length, total: rangeQids.length, remaining });
  }

  const topics = h.topics.filter((t) => (res.topicTotals[t] ?? 0) > 0);
  const drills = [...new Set(res.drills)];
  // 問題を単元に分ける。正解が無い・単元が1つ（関数が単元で絞っているので、返ってきた問題はすべてその単元のもの）なら対応表は要らない
  let count: Record<string, number> | null = null;
  if (drills.length === 0) count = {};
  else if (h.topics.length === 1) count = { [h.topics[0]]: drills.length };
  else if (drillTopic) {
    count = {};
    for (const d of drills) {
      const t = drillTopic.get(d);
      if (t) count[t] = (count[t] ?? 0) + 1;
    }
  }
  if (topics.length > 0 && count) {
    for (const t of topics) {
      const total = res.topicTotals[t];
      parts.push({ kind: "topic", id: t, label: topicTitle(t), done: Math.min(count[t] ?? 0, total), total });
    }
  } else if (topics.length > 0) {
    const total = topics.reduce((s, t) => s + res.topicTotals[t], 0);
    parts.push({ kind: "grammar", label: "文法", done: Math.min(drills.length, total), total });
  }

  return { parts, complete: parts.length > 0 && parts.every((p) => p.done >= p.total) };
}

/** 2行目の文。「単語 40/93・き 10/17」 */
export function progressLine(p: CardProgress): string {
  return p.parts.map((x) => `${x.label} ${x.done}/${x.total}`).join("・");
}

/** 締切の言い方。当日は「今日が締切」、それより前は「あと N 日」 */
export function dueLabel(dueDate: string, now: Date = new Date()): string {
  const d = daysLeft(dueDate, now);
  return d <= 0 ? "今日が締切" : `あと${d}日`;
}

// ---- 読み込み -------------------------------------------------------------------------------

let allQidsCache: string[] | null = null;
function allQids(): string[] {
  if (!allQidsCache) allQidsCache = (bundledKobunQ as unknown as { qid: string }[]).map((q) => q.qid);
  return allQidsCache;
}

function topicTitle(id: string): string {
  return shortTopicLabel(topicMetaFromIndex(id)?.title, id);
}

/** 問題 id → 単元。単元ごとに一度だけ読み、覚えておく（問題の単元は変わらない） */
const drillTopicCache = new Map<string, string>();
const loadedTopics = new Set<string>();
const PAGE = 1000;

async function drillTopicsFor(topics: string[]): Promise<ReadonlyMap<string, string> | null> {
  const need = topics.filter((t) => !loadedTopics.has(t));
  if (need.length > 0) {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("grammar_drills")
        .select("id, topic_id")
        .in("topic_id", need)
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error || !data) return null;
      for (const r of data as { id: string; topic_id: string }[]) drillTopicCache.set(String(r.id), String(r.topic_id));
      if (data.length < PAGE) break;
    }
    for (const t of need) loadedTopics.add(t);
  }
  return drillTopicCache;
}

type Card = { h: Homework; p: CardProgress };

async function loadCards(): Promise<Card[]> {
  if (isGuest()) return [];
  const account = await getAccountStatus();
  if (!account.uid || account.isAnonymous) return [];

  const { data, error } = await supabase
    .from("homeworks")
    .select("id, cohort, title, grade, word_from, word_to, topics, start_date, due_date, note, active, updated_at")
    .eq("active", true)
    .eq("cohort", getCohort());
  if (error || !data) return [];

  const profile = cachedProfile();
  const list = pickHomeHomeworks((data as Record<string, unknown>[]).map(homeworkFromRow), {
    grade: profile?.grade ?? null,
    isTeacher: profile?.role === "teacher",
  });
  if (list.length === 0) return [];

  // 送られていない答えがあれば先に送る（10件か5秒ごとのまとめ送り。ホームに戻った直後の数が遅れないように）
  await flushEvents().catch(() => undefined);

  const cards = await Promise.all(
    list.map(async (h): Promise<Card | null> => {
      const { data: raw, error: rpcError } = await supabase.rpc("my_homework_progress", {
        p_id: h.id,
        p_word_formats: HOMEWORK_WORD_FORMATS,
      });
      if (rpcError) return null;
      const res = parseMyProgress(raw);
      if (!res) return null;
      const multi = h.topics.length > 1 && res.drills.length > 0;
      const map = multi ? await drillTopicsFor(h.topics).catch(() => null) : null;
      const p = homeworkCardProgress(h, qidsInRange(allQids(), h.wordFrom, h.wordTo), res, map, topicTitle);
      return p.parts.length > 0 ? { h, p } : null;
    }),
  );
  return cards.filter((c): c is Card => c !== null);
}

// ---- 画面 -----------------------------------------------------------------------------------

/**
 * 「単語の残りを解く」のボタンの字。1回に出すのは単語クイズの問題数（既定10）までで、残りを一度に全部は出さない
 * （2026-12-22 ユーザー「一度に全部出すときつくない？」）。解いたらホームのカードの数が減り、続けて押せば残りから出る。
 */
export function wordButtonLabel(remaining: number, batchSize = 10): string {
  const size = Math.max(1, Math.floor(batchSize) || 10);
  return remaining <= size ? `単語の残り${remaining}問を解く ▶` : `単語の残りから${size}問 ▶`;
}

export function HomeHomework({
  onStartQidQuiz,
  batchSize,
}: {
  onStartQidQuiz?: (qids: string[], title?: string) => void;
  batchSize?: number;
}) {
  const version = useLearningVersion();
  const [cards, setCards] = useState<Card[]>([]);

  useEffect(() => {
    let alive = true;
    loadCards()
      .then((c) => {
        if (alive) setCards(c);
      })
      .catch(() => {
        if (alive) setCards([]);
      });
    return () => {
      alive = false;
    };
  }, [version]);

  if (cards.length === 0) return null;

  return (
    <div data-testid="home-homework">
      {cards.map(({ h, p }) => {
        const word = p.parts.find((x): x is Extract<CardPart, { kind: "word" }> => x.kind === "word");
        const openTopics = p.parts.filter(
          (x): x is Extract<CardPart, { kind: "topic" }> => x.kind === "topic" && x.done < x.total,
        );
        const canSolveWords = !!onStartQidQuiz && !!word && word.remaining.length > 0;
        return (
          <div
            key={h.id}
            className={`mb-2.5 px-4 py-3 rounded-2xl border-2 text-rw-ink ${
              p.complete ? "border-rw-rule bg-rw-primary-soft" : "border-rw-ink bg-rw-paper"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-xl" aria-hidden>
                📝
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[13px] font-black tracking-tight truncate">宿題：{h.title}</span>
                <span className="block text-[11px] font-bold text-rw-ink-soft">{progressLine(p)}</span>
                {h.note && <span className="block text-[11px] font-bold text-rw-ink-soft truncate">{h.note}</span>}
              </span>
              {p.complete ? (
                <span
                  className="shrink-0 text-xs font-black px-2.5 py-1 rounded-full"
                  style={{ background: "var(--rw-ok)", color: "var(--rw-paper)" }}
                >
                  ✓ 済み
                </span>
              ) : (
                <span className="shrink-0 text-xs font-black">{dueLabel(h.dueDate)}</span>
              )}
            </div>
            {!p.complete && (canSolveWords || openTopics.length > 0) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {canSolveWords && (
                  <button
                    type="button"
                    onClick={() => onStartQidQuiz!(word!.remaining, h.title)}
                    className="min-h-[36px] px-3 py-1.5 rounded-full border-2 border-rw-ink bg-rw-pop text-[12px] font-black text-rw-ink hover:-translate-y-0.5 transition-transform"
                  >
                    {wordButtonLabel(word!.remaining.length, batchSize)}
                  </button>
                )}
                {openTopics.map((t) => (
                  <Link
                    key={t.id}
                    to={`/read/grammar/${t.id}`}
                    className="min-h-[36px] inline-flex items-center px-3 py-1.5 rounded-full border border-rw-rule bg-rw-paper text-[12px] font-black text-rw-ink no-underline hover:border-rw-ink-soft transition"
                    style={{ textDecoration: "none" }}
                  >
                    {topicMetaFromIndex(t.id)?.title ?? t.label}の問題 ▸
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default HomeHomework;
