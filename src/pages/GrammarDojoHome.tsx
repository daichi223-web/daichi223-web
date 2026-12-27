import { useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { LayerId, TopicProgress } from "@/lib/kobun/types";
import { fetchTopicMetas, topicMetaFromIndex } from "@/lib/kobun/grammarTopicMeta";
import { fetchDojoTopicLevels, fetchDrillIndex, getAllTopicProgressOrThrow } from "@/lib/kobun/dojoData";
import { computeDojoLevel } from "@/lib/kobun/dojoLevel";
import { CURRICULUM, orderIndex } from "@/lib/kobun/curriculum";
import { OVERVIEW_TOPICS } from "@/lib/kobun/overviewTopics";
import { topicStatus, type TopicState } from "@/lib/kobun/topicStatus";
import { readDojoLastTopic, readDojoRange, readDojoStartPoint, writeDojoRange } from "@/lib/kobun/dojoLocal";
import { DOJO_QUIZ_PATH, DOJO_RANGE_TOPICS, fieldBlocks } from "@/lib/kobun/dojoRange";
import { listTextScopes, loadTodayGrammarPlan } from "@/lib/kobun/todayGrammarData";
import type { TodayGrammarRangePlan } from "@/lib/kobun/todayGrammar";
import { auxKeyInfo } from "@/lib/kobun/auxKeys";
import { loadLearningSnapshot } from "@/lib/learningSnapshot";
import {
  DOJO_HOME_TEXT as T,
  dojoListQuizLine,
  dojoListRecheck,
  dojoListRows,
  quizReturnMode,
  recordedQidsOf,
  recordedTopicsOf,
  type DojoHomeRow,
} from "@/lib/kobun/dojoHomeView";
import { TextScopeSheet } from "@/components/grammar/TextScopeSheet";
import { TamawariGift } from "@/components/tamawari/TamawariGift";
import { grantGrammarFieldItems } from "@/lib/kobun/tamawariGrammar";
import type { TamawariId } from "@/lib/tamawari";

type Category = "用言" | "助動詞" | "助詞" | "敬語" | "識別";

interface Unit {
  id: string;
  title: string;
  summary: string;
  layer: LayerId;
  category: string;
}

/**
 * カテゴリの表示順・見出し。添え書きの文は lib/kobun/dojoHomeView.ts の DOJO_HOME_TEXT.categoryDesc。
 * 「単語」の単元（vocab-*）はここに出さない（2026-11-06）。単語道場 /tango-dojo と同じ中身のため、入口はそちらに一本化した。
 */
const CATEGORY_ORDER: Category[] = ["用言", "助動詞", "助詞", "敬語", "識別"];
/** ?cat=（読解のホーム・旧リファレンスのリンク）で最初から開いておく分野 */
const CAT_PARAM: Record<string, Category> = { yougen: "用言", jodoshi: "助動詞", joshi: "助詞", keigo: "敬語" };
const CATEGORY_EMOJI: Record<Category, string> = { 用言: "✍️", 助動詞: "⚙️", 助詞: "🔗", 敬語: "👑", 識別: "🔍" };

/** 分野の開閉を覚える鍵（今までと同じ。覚えた値が無いときは全部閉じて始める） */
const OPEN_KEY = "kobun-dojo-cats-v1";

/** 札の色（言葉と状態の決め方は lib/kobun/topicStatus.ts。単語道場と共通） */
const STATE_STYLE: Record<TopicState, { cls: string; dot: string }> = {
  new: { cls: "text-rw-ink-soft", dot: "bg-rw-rule" },
  learning: { cls: "text-rw-primary", dot: "bg-rw-primary" },
  clear: { cls: "text-rw-accent", dot: "bg-rw-accent" },
};

/**
 * 小さな行（単語のホームの「🔁 苦手復習」「🧭 学び始め」の1行と同じ見た目）。
 * 文字は 14px（2026-12-14 X3：主ボタン「▶ 問題を解く」より弱く読めるよう、16px から下げた）
 */
const ROW_CLASS = "w-full flex items-center gap-3 rounded-2xl px-4 py-3 border transition-colors text-left text-sm";
const ROW_QUIET = "bg-rw-paper border-rw-rule text-rw-ink hover:border-rw-ink-soft";

/** 「調べる」の下のリンク（今の例文事典のカードの控えめな見た目） */
function LookupLink({ to, title, desc }: { to: string; title: string; desc?: string }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-2xl px-4 py-3 border-2 bg-rw-paper border-rw-rule text-rw-ink-soft hover:border-rw-ink-soft transition-colors"
    >
      <div className="flex-1 min-w-0">
        <h3 className="text-sm font-black leading-snug text-rw-ink">{title}</h3>
        {desc && <p className="text-[11px] mt-0.5 leading-relaxed text-rw-ink-soft">{desc}</p>}
      </div>
      <span className="text-sm flex-shrink-0 text-rw-ink-soft">→</span>
    </Link>
  );
}

/** 見出し「── 単元から選ぶ ──」「── 調べる ──」 */
function SectionHead({ id, children }: { id?: string; children: string }) {
  return (
    <h2 id={id} className="flex items-center gap-2 text-xs font-black text-rw-ink-soft tracking-wider mt-5 mb-2 scroll-mt-4">
      <span className="w-4 h-px bg-rw-rule" aria-hidden />
      <span>{children}</span>
      <span className="flex-1 h-px bg-rw-rule" aria-hidden />
    </h2>
  );
}

/**
 * 文法道場・単元の一覧（/read/grammar/list。2026-12-14 入口の改訂 S2 の X3。設計 = S2_sugu-mondai-sekkei.md 3.10）。
 * 入口（/read/grammar）は問題の画面（GrammarToday）になった。ここは問題の画面の「≡ 一覧」から来る、調べる・選ぶための画面。
 * 上から：上の帯（← 問題へ・道場 Lv）→「▶ 問題を解く」（範囲・いま）→ 小さな行（復習だけ・教材で絞る・学び始め）
 * → 単元から選ぶ（前に開いた単元・5分野の開閉）→ 調べる（解説・例文事典・確かめ直す）。
 * 「▶ 問題を解く」「← 問題へ」は、問題の画面から来たときは履歴を1つ戻り、それ以外は問題の画面へ進む（quizReturnMode）。
 * 行の出し方と文言は lib/kobun/dojoHomeView.ts（dojoListRows・dojoListQuizLine・DOJO_HOME_TEXT）。ここは描くだけ。
 * （コンポーネントとファイルの名前は、経路の登録（main.tsx）に合わせて今のまま）
 */
export default function GrammarDojoHome() {
  const location = useLocation();
  const navigate = useNavigate();
  const [units, setUnits] = useState<Unit[]>([]);
  // 単元ID → その単元にあるレベル（単元の状態の判定に使う）
  const [levels, setLevels] = useState<Record<string, number[]>>({});
  const [progress, setProgress] = useState<Record<string, TopicProgress>>({});
  const [loading, setLoading] = useState(true);
  // 通信の失敗は「準備中」と出さず、読み込めなかったと伝える
  const [loadError, setLoadError] = useState(false);
  /** 分野をすべてクリアして新しく賜った物（lib/kobun/tamawariGrammar） */
  const [gifts, setGifts] = useState<TamawariId[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  // 保存した範囲で組んだ1回分（範囲の「いま」・今日の復習の数・記録の有無に使う）。届く前・読めなかったときは null
  const [plan, setPlan] = useState<TodayGrammarRangePlan | null>(null);
  // 範囲が教材のときの教材の題名（目録から。取れなければ null）
  const [textTitle, setTextTitle] = useState<string | null>(null);
  // 学習の記録（srs_state・word_stats）がある単元。今日の文法は到達度に書かないので、札の「学習中」に足す
  const [recordedTopics, setRecordedTopics] = useState<Set<string>>(() => new Set());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const cat = CAT_PARAM[new URLSearchParams(location.search).get("cat") ?? ""];
    if (cat) return { [cat]: true }; // 分野を指して来たときは、そこだけ開く
    try {
      const raw = localStorage.getItem(OPEN_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* ignore */
    }
    return {}; // 初回は全部閉じる
  });

  // 道しるべ（端末に覚えたもの）: 最後にドリルを始めた単元／学び始めの判定が決めた出発点／問題の範囲
  const lastTopic = useMemo(() => readDojoLastTopic(), []);
  const startPoint = useMemo(() => readDojoStartPoint(), []);
  const range = useMemo(() => readDojoRange(), []);

  // 単元の一覧・レベル・到達度
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    (async () => {
      try {
        const [lv, prog] = await Promise.all([fetchDojoTopicLevels(), getAllTopicProgressOrThrow()]);
        const ids = Object.keys(lv);
        // 題名・要約・分野は同梱の索引から（通信なし）。索引に無い単元だけ単元の JSON を取りに行く。
        // 題名を取れなかった単元は一覧に出さない（英字の ID のまま並べない）
        const list: Unit[] = await fetchTopicMetas(ids);
        if (cancelled) return;
        // 単元はあるのに題名が1つも取れない＝通信の失敗（「準備中」ではない）
        if (ids.length > 0 && list.length === 0) throw new Error("grammar topics: no title loaded");
        setUnits(list);
        setLevels(lv);
        setProgress(prog);
        // 賜り物：前に分野をすべてクリアしていた人にも、ここで渡す（新しくもらった物だけ札を出す）
        setGifts(grantGrammarFieldItems(lv, prog));
        setLoading(false);
      } catch (e) {
        console.warn("[dojo] list load failed:", e);
        if (cancelled) return;
        setLoadError(true);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // 保存した範囲の1回分（60秒覚える。問題の画面と同じ決め方）。読めなくても「▶ 問題を解く」は押せる（向こうで組み直す）
  useEffect(() => {
    let cancelled = false;
    loadTodayGrammarPlan({ range })
      .then((p) => {
        if (!cancelled) setPlan(p);
      })
      .catch((e) => {
        console.warn("[dojo] range plan load failed:", e);
        if (!cancelled) setPlan(null);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, range]);

  // 範囲が教材なら、その題名（目録は覚えてあるので、教材で絞るシートと取り合いにならない）
  useEffect(() => {
    if (range.kind !== "text") return;
    let cancelled = false;
    listTextScopes()
      .then((l) => {
        if (!cancelled) setTextTitle(l.find((x) => x.textId === range.textId)?.title ?? null);
      })
      .catch((e) => console.warn("[dojo] text scopes load failed:", e));
    return () => {
      cancelled = true;
    };
  }, [range]);

  // 記録のある単元（札の「学習中」に足す。取れなければ足さないだけ）
  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchDrillIndex(), loadLearningSnapshot()])
      .then(([index, snapshot]) => {
        if (cancelled) return;
        const drillTopic = new Map(index.map((r) => [r.id, r.topicId] as const));
        setRecordedTopics(recordedTopicsOf(recordedQidsOf(snapshot), drillTopic, (k) => auxKeyInfo(k)?.topicId));
      })
      .catch((e) => console.warn("[dojo] records load failed:", e));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);
  const closeSheet = useCallback(() => setSheetOpen(false), []);

  /** 「▶ 問題を解く」「← 問題へ」：問題の画面から来たなら履歴を1つ戻る（リンクの行き先は問題の画面のまま） */
  const toQuiz = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (quizReturnMode(location.state) !== "back") return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // 別のタブで開くときは普通のリンク
      e.preventDefault();
      navigate(-1);
    },
    [location.state, navigate],
  );

  /** カテゴリ → 単元（教育的順序） */
  const grouped = useMemo(() => {
    const g: Record<string, Unit[]> = {};
    for (const u of units) (g[u.category] ||= []).push(u);
    for (const k of Object.keys(g))
      g[k].sort((a, b) => orderIndex(a.id) - orderIndex(b.id) || a.layer - b.layer || a.id.localeCompare(b.id));
    return g;
  }, [units]);

  // 単元の題名（同梱の索引から。通信を待たない）
  const topicTitles = useMemo(() => {
    const out: Record<string, string> = {};
    for (const id of CURRICULUM) {
      const m = topicMetaFromIndex(id);
      if (m) out[id] = m.title;
    }
    for (const u of units) out[u.id] = u.title;
    return out;
  }, [units]);

  // 主ボタンの2行目（範囲・いま・ひととおり済み）
  const quizLine = useMemo(() => {
    const categoryOf = (id: string) => topicMetaFromIndex(id)?.category;
    return dojoListQuizLine({
      range,
      plan,
      titleOf: (id) => topicTitles[id],
      fieldLists: [fieldBlocks(DOJO_RANGE_TOPICS, categoryOf), ...(plan ? [fieldBlocks(plan.topics, categoryOf)] : [])],
      textTitle,
    });
  }, [range, plan, topicTitles, textTitle]);

  /** 教材で絞る：選んだ教材を範囲として端末に書き、問題の画面へ（問題の画面から来たなら1つ戻る。設計 5.2 の X3 の行） */
  const pickText = useCallback(
    (s: { textId: string }) => {
      writeDojoRange({ kind: "text", textId: s.textId });
      if (quizReturnMode(location.state) === "back") navigate(-1);
      else navigate(DOJO_QUIZ_PATH);
    },
    [location.state, navigate],
  );

  // 小さな行と「確かめ直す」（記録の有無は計画から。届く前・読めないときは分からない＝null）
  const hasRecords = plan ? plan.hasRecords : null;
  const rows = dojoListRows({ dueToday: plan?.dueToday ?? 0, hasRecords, startPoint: !!startPoint });
  const recheck = dojoListRecheck({ hasRecords, startPoint: !!startPoint });

  const toggle = (c: Category) =>
    setOpen((prev) => {
      const next = { ...prev, [c]: !prev[c] };
      try {
        localStorage.setItem(OPEN_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });

  const statusOf = (id: string) => topicStatus(id, levels[id] ?? [], progress, recordedTopics.has(id));
  const unitOf = (id: string | undefined) => (id ? units.find((u) => u.id === id) : undefined);

  // 前に開いた単元：最後にドリルを始めた単元（一覧に無い単元なら出さない）。単元ページへ
  const lastUnit = unitOf(lastTopic?.topicId);
  // 学び始めの出発点の印（単元の行の「🧭 ここから」）。その単元をクリアしたら出さない
  const startUnit = (() => {
    const u = unitOf(startPoint?.topicId);
    return u && statusOf(u.id).state !== "clear" ? u : undefined;
  })();
  const ready = !loading && !loadError;

  // 問題の画面の結果の「単元の一覧へ」（/read/grammar/list#units）から来たら、見出しまで送る
  useEffect(() => {
    if (location.hash !== "#units" || !ready) return;
    document.getElementById("units")?.scrollIntoView({ block: "start" });
  }, [location.hash, ready]);

  const renderRow = (row: DojoHomeRow) => {
    if (row === "review")
      return (
        <Link key={row} to="/read/grammar/review" className={`${ROW_CLASS} ${ROW_QUIET}`}>
          <span className="flex-1 min-w-0 font-black tracking-tight">{T.rowReview}</span>
          <span className="text-[11px] font-bold whitespace-nowrap text-rw-ink-soft">{T.rowReviewCount(plan?.dueToday ?? 0)}</span>
          <span className="text-sm text-rw-ink-soft">▸</span>
        </Link>
      );
    if (row === "text")
      return (
        <button key={row} type="button" onClick={() => setSheetOpen(true)} aria-haspopup="dialog" className={`${ROW_CLASS} ${ROW_QUIET}`}>
          <span className="flex-1 min-w-0 font-black tracking-tight">{T.rowText}</span>
          <span className="text-sm text-rw-ink-soft">▸</span>
        </button>
      );
    return (
      <Link key={row} to="/manabinaoshi" className={`${ROW_CLASS} ${ROW_QUIET}`}>
        <span className="flex-1 min-w-0 font-black tracking-tight leading-snug">{T.rowManabi}</span>
        <span className="text-[11px] font-bold text-rw-ink-soft whitespace-nowrap">{T.rowManabiCount}</span>
        <span className="text-sm text-rw-ink-soft">▸</span>
      </Link>
    );
  };

  return (
    <div className="min-h-dvh bg-rw-bg">
      <div className="max-w-2xl mx-auto p-6">
        {gifts.length > 0 && <div className="mb-6"><TamawariGift ids={gifts} /></div>}
        <div className="flex items-center gap-4 mb-4">
          <Link
            to={DOJO_QUIZ_PATH}
            onClick={toQuiz}
            className="shrink-0 whitespace-nowrap text-sm font-bold text-rw-ink-soft hover:text-rw-ink transition-colors"
          >
            {T.toQuiz}
          </Link>
          <h1 className="text-[22px] sm:text-2xl font-black text-rw-ink tracking-tight">⚔️ 文法道場</h1>
          {ready &&
            (() => {
              const lv = computeDojoLevel(progress);
              return (
                <span className="ml-auto flex flex-col items-end gap-1">
                  {/* 単元ページの難しさの Lv と区別するため「道場 Lv」と書く */}
                  <span className="text-sm font-black text-rw-primary leading-none whitespace-nowrap">道場 Lv.{lv.level}</span>
                  <span className="w-16 h-1.5 rounded-full bg-rw-rule overflow-hidden">
                    <span
                      className="block h-full bg-rw-primary"
                      style={{ width: `${Math.round((lv.xpInto / lv.xpForNext) * 100)}%` }}
                    />
                  </span>
                </span>
              );
            })()}
        </div>

        {/* 問題の画面へ戻る主の行き先（1つだけ主の色）。2行目は範囲・いま。届く前も行の高さを取っておく */}
        <Link
          to={DOJO_QUIZ_PATH}
          onClick={toQuiz}
          data-testid="dojo-list-solve"
          className="block w-full text-left rounded-2xl px-4 py-3 border-2 bg-rw-primary border-rw-ink text-rw-paper hover:opacity-95 transition-opacity"
          style={{ boxShadow: "0 4px 0 var(--rw-ink)" }}
        >
          <span className="block text-base font-black tracking-tight leading-tight">{T.solve}</span>
          <span className="flex items-center gap-2 h-4 mt-1 text-[11px] font-bold leading-none opacity-90 min-w-0">
            {quizLine.range && <span className="truncate shrink min-w-0">{quizLine.range}</span>}
            {quizLine.current && (
              <span className="truncate shrink min-w-0">
                {quizLine.current.label} <span className="font-mono font-black">{quizLine.current.count}</span>
              </span>
            )}
            {quizLine.done && <span className="whitespace-nowrap shrink-0">{T.rangeDone}</span>}
          </span>
        </Link>

        {/* 小さな行：復習だけ（今日の復習があるときだけ）・教材で絞る・学び始め（記録も出発点も無い生徒だけ） */}
        <div className="flex flex-col gap-2 mt-4">{rows.map(renderRow)}</div>

        <SectionHead id="units">{T.headUnits}</SectionHead>

        {/* 前に開いた単元（今の「つづきから」をたたんだ行。単元ページへ） */}
        {ready && lastUnit && (
          <Link
            to={`/read/grammar/${lastUnit.id}`}
            className="flex items-center gap-3 bg-rw-paper border border-rw-rule rounded-2xl px-4 py-2.5 mb-2 hover:border-rw-ink-soft transition-colors"
          >
            <span className="flex-1 min-w-0 text-sm font-bold text-rw-ink truncate">
              {T.lastOpened(lastUnit.title, (levels[lastUnit.id]?.length ?? 0) > 1 && lastTopic ? lastTopic.level : null)}
            </span>
            <span className="text-sm text-rw-ink-soft">▸</span>
          </Link>
        )}

        {loading ? (
          <p className="text-rw-ink-soft">{T.loading}</p>
        ) : loadError ? (
          <div className="text-center bg-rw-paper border-2 border-rw-rule rounded-2xl p-8">
            <p className="text-sm font-black text-rw-ink">{T.loadError}</p>
            <p className="text-xs text-rw-ink-soft mt-1">{T.loadErrorSub}</p>
            <button
              onClick={retry}
              className="mt-4 px-4 py-2.5 border-2 border-rw-ink rounded-xl text-[14px] font-black text-rw-ink"
            >
              {T.retry}
            </button>
          </div>
        ) : units.length === 0 ? (
          <div className="text-center bg-rw-paper border-2 border-rw-rule rounded-2xl p-8">
            <div className="text-4xl mb-2">🛠️</div>
            <p className="text-sm font-black text-rw-ink">{T.preparing}</p>
            <p className="text-xs text-rw-ink-soft mt-1">{T.preparingSub}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {CATEGORY_ORDER.filter((c) => grouped[c]?.length).map((cat) => {
              const list = grouped[cat]!;
              const isOpen = !!open[cat];
              const cleared = list.filter((u) => statusOf(u.id).state === "clear").length;
              const pct = Math.round((cleared / list.length) * 100);
              return (
                <div key={cat}>
                  {/* カテゴリ見出し（トグル）。2026-12-14 X3：黒い太枠と影をやめ、小さな行と同じ細い罫に（開いているときだけ濃い罫） */}
                  <button
                    onClick={() => toggle(cat)}
                    aria-expanded={isOpen}
                    className={`w-full flex items-center gap-3 bg-rw-paper border rounded-2xl px-4 py-3 hover:border-rw-ink-soft transition-colors ${
                      isOpen ? "border-rw-ink-soft" : "border-rw-rule"
                    }`}
                  >
                    <span className="text-xl flex-shrink-0">{CATEGORY_EMOJI[cat]}</span>
                    <div className="flex-1 min-w-0 text-left">
                      <h2 className="text-sm font-black text-rw-ink leading-snug">
                        {cat}
                        <span className="text-[11px] font-bold text-rw-ink-soft ml-1.5">{list.length}単元</span>
                      </h2>
                      {/* 説明は2行まで（助動詞の説明が1行で切れていた。B-2） */}
                      <p className="text-[10px] text-rw-ink-soft mt-0.5 leading-snug line-clamp-2">{T.categoryDesc[cat]}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      <span className="text-[10px] font-black text-rw-ink-soft">クリア {cleared}/{list.length}</span>
                      <span className="w-14 h-1.5 rounded-full bg-rw-rule overflow-hidden">
                        <span className="block h-full bg-rw-accent" style={{ width: `${pct}%` }} />
                      </span>
                    </div>
                    <span className="text-rw-ink-soft text-sm font-black w-3 text-center flex-shrink-0">
                      {isOpen ? "▾" : "▸"}
                    </span>
                  </button>

                  {/* 単元一覧（今のまま。単元ページへ） */}
                  {isOpen && (
                    <div className="flex flex-col gap-1.5 mt-1.5 mb-1 pl-2">
                      {list.map((u) => {
                        const st = statusOf(u.id);
                        const style = STATE_STYLE[st.state];
                        return (
                          <Link
                            key={u.id}
                            to={`/read/grammar/${u.id}`}
                            className="group flex items-start gap-3 bg-rw-paper border-2 border-rw-rule rounded-xl px-3.5 py-2.5 hover:border-rw-ink transition-colors"
                          >
                            <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1.5 ${style.dot}`} />
                            <div className="flex-1 min-w-0">
                              <h3 className="text-sm font-extrabold leading-snug text-rw-ink">
                                {u.title}
                                {/* 学び始めの判定で決まった出発点の印 */}
                                {startUnit?.id === u.id && (
                                  <span className="text-[11px] font-bold text-rw-primary ml-1.5 whitespace-nowrap">🧭 ここから</span>
                                )}
                              </h3>
                              {u.summary && (
                                <p className="text-[11px] text-rw-ink-soft mt-0.5 leading-relaxed line-clamp-2">{u.summary}</p>
                              )}
                            </div>
                            <span className={`text-[11px] font-black flex-shrink-0 ${style.cls}`}>{st.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 調べる：解説・例文事典・学び始め（記録がある人・出発点がある人向け。初めての生徒は上の小さな行にある） */}
        <SectionHead>{T.headLookup}</SectionHead>
        <div className="flex flex-col gap-2">
          {Object.keys(OVERVIEW_TOPICS).map((id) => {
            const m = topicMetaFromIndex(id);
            return m && <LookupLink key={id} to={`/read/grammar/${id}`} title={T.lookupOverview(m.title)} desc={m.summary} />;
          })}
          <LookupLink to="/read/affixes" title={T.lookupAffixes} />
          <LookupLink to="/read/grammar/reibun" title={T.lookupReibun} desc={T.lookupReibunDesc} />
          {recheck && <LookupLink to="/manabinaoshi" title={T.lookupManabi} />}
        </div>
      </div>

      {/* 教材で絞る：教材を選ぶと範囲を教材にして問題の画面へ */}
      <TextScopeSheet open={sheetOpen} onClose={closeSheet} onPick={pickText} />
    </div>
  );
}
