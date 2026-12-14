import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { GrammarDrill } from "@/lib/kobun/types";
import { fetchTopicMetas } from "@/lib/kobun/grammarTopicMeta";
import { fetchDojoTopicLevels, fetchDrillsForTopics } from "@/lib/kobun/dojoData";
import {
  STAGES,
  isCorrect,
  judgePlacement,
  judgeQuickCheck,
  limitChoices,
  pickPlacementDrills,
  pickQuickCheck,
  quickCheckContinues,
  shouldStop,
  stageStyle,
  type PlacementItem,
  type QuickQ,
  type Stage,
  type StageId,
  type StageStyle,
  type TermCard,
} from "@/lib/kobun/manabinaoshi";
import { logEvent, markQuestionShown } from "@/lib/learningEvents";
import { orderIndex } from "@/lib/kobun/curriculum";
import { TEACHER_VOICE_ENABLED } from "@/lib/teachers";
import { TeacherGuide } from "@/components/quiz/TeacherGuide";
import { manabiIntroGuide, manabiResultGuide, manabiStageGuide } from "@/lib/kobun/teacherGuide";
import { splitGloss, type GlossEntry } from "@/lib/kobun/glossary";
import { writeDojoStartPoint } from "@/lib/kobun/dojoLocal";
// 「文法道場で好きな単元へ」の行き先は単元の一覧（2026-12-14 入口の改訂 S2 の X3）
import { DOJO_LIST_PATH } from "@/lib/kobun/dojoRange";
import { TERM_GROUPS, ALL_TERM_CARDS, groupDone, readTermProgress, resumeIndex, writeTermProgress, type TermProgress } from "@/lib/kobun/grammarTerms";

/** 単元ページから「← 学び始め」で戻れるように、戻り先を付けて渡す */
const topicLink = (topicId: string) => `/read/grammar/${topicId}?back=${encodeURIComponent("/manabinaoshi")}`;

/** 段の短い名前（「形の変わり方（用言）」→「用言」。かっこが無ければそのまま） */
const shortTitle = (s: Stage) => s.title.match(/（(.+)）$/)?.[1] ?? s.title;

/** 例文の【】（問われている語）を太字に、《》（手がかり）は印だけ外す */
function renderContext(text: string) {
  return text.split(/(【[^】]*】)/).map((p, i) =>
    p.startsWith("【") ? (
      <span key={i} className="font-black text-rw-primary border-b-4" style={{ borderColor: "var(--rw-primary)" }}>
        {p.slice(1, -1)}
      </span>
    ) : (
      <span key={i}>{p.replace(/[《》]/g, "")}</span>
    )
  );
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function ChoiceButtons({
  choices,
  answer,
  selected,
  onSelect,
}: {
  choices: string[];
  answer: string | string[];
  selected: string | null;
  onSelect: (c: string) => void;
}) {
  const answered = selected !== null;
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {choices.map((c) => {
        let cls = "bg-rw-paper border-rw-rule text-rw-ink hover:border-rw-accent";
        if (answered) {
          if (isCorrect(answer, c)) cls = "bg-rw-accent border-rw-accent text-rw-paper";
          else if (selected === c) cls = "bg-rw-primary border-rw-primary text-rw-paper";
          else cls = "bg-rw-paper border-rw-rule text-rw-ink-soft opacity-60";
        }
        return (
          <button
            key={c}
            onClick={() => !answered && onSelect(c)}
            disabled={answered}
            className={`w-full text-left px-4 py-2.5 rounded-xl border-2 text-[15px] font-bold transition ${cls}`}
          >
            {c}
          </button>
        );
      })}
    </div>
  );
}

/** 用語をタップしたら下から「〜とは」を出す */
const GlossContext = createContext<(e: GlossEntry) => void>(() => {});

/** 文の中の用語に点線を引き、タップで「〜とは」を開く（1つの文につき各語の最初の1回だけ） */
function GlossText({ text, exclude }: { text: string; exclude?: string[] }) {
  const open = useContext(GlossContext);
  return (
    <>
      {splitGloss(text, exclude).map((p, i) =>
        p.entry ? (
          <button
            key={i}
            type="button"
            onClick={(ev) => {
              ev.stopPropagation();
              open(p.entry!);
            }}
            className="inline p-0 m-0 bg-transparent border-0 font-[inherit] text-[inherit] text-rw-ink underline decoration-dotted decoration-2 underline-offset-4 decoration-rw-accent cursor-help"
          >
            {p.text}
          </button>
        ) : (
          <span key={i}>{p.text}</span>
        )
      )}
    </>
  );
}

function GlossSheet({ entry, onClose }: { entry: GlossEntry | null; onClose: () => void }) {
  if (!entry) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30" onClick={onClose} role="dialog" aria-label={`${entry.term}とは`}>
      <div
        className="w-full max-w-2xl bg-rw-paper border-t-2 border-rw-ink rounded-t-3xl p-5 pb-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <span className="text-lg font-black text-rw-ink tracking-tight flex-1">📘 {entry.term}とは</span>
          <button onClick={onClose} className="text-sm font-black text-rw-ink-soft px-2 py-1" aria-label="閉じる">
            ✕
          </button>
        </div>
        <p className="text-[15px] text-rw-ink leading-relaxed mt-2">
          <GlossText text={entry.body} exclude={[entry.term]} />
        </p>
      </div>
    </div>
  );
}

/** 用語カードの説明＋例 */
function TermExplain({ card }: { card: TermCard }) {
  return (
    <>
      <p className="text-[14px] text-rw-ink leading-relaxed mt-1">
        <GlossText text={card.plain} exclude={[card.term]} />
      </p>
      <div className="mt-2 space-y-1">
        {card.examples.map((ex, i) =>
          Array.isArray(ex) ? (
            <div key={i} className="flex gap-2 text-[13px] leading-snug">
              <span className="font-black text-rw-ink shrink-0 min-w-[7em]">
                <GlossText text={ex[0]} exclude={[card.term]} />
              </span>
              <span className="text-rw-ink font-serif">
                <GlossText text={ex[1]} exclude={[card.term]} />
              </span>
            </div>
          ) : (
            <div key={i} className="text-[13px] text-rw-ink font-serif leading-snug">
              <GlossText text={ex} exclude={[card.term]} />
            </div>
          )
        )}
      </div>
    </>
  );
}

/**
 * 用語カード。
 * questionFirst（下の段）: まず問いに答える。説明は「ヒントを見る」で開けて、答えたら自動で出る
 *   ＝読む気がなくても、やっているうちに説明が入ってくる。
 * それ以外（上の段）: 説明を読んでから答える。
 * retry なら間違えたあと同じ問いに答え直す（正誤の記録は最初の1回）。
 */
function TermCardView({
  card,
  stage,
  style,
  onAnswered,
  onSolved,
  ctxMode = "manabinaoshi",
}: {
  card: TermCard;
  stage: StageId;
  style: StageStyle;
  onAnswered: (id: string, ok: boolean) => void;
  onSolved: (id: string) => void;
  /** 学習の記録の ctx.mode（「文法用語になれる」は manabinaoshi-terms） */
  ctxMode?: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [hint, setHint] = useState(false);
  const choices = useMemo(
    () => shuffle(limitChoices(card.check.choices, card.check.answer, style.maxChoices)),
    [card.id, attempt, style.maxChoices]
  );
  const ok = selected !== null && selected === card.check.answer;
  const showExplain = !style.questionFirst || hint || selected !== null || attempt > 0;
  return (
    <div className="bg-rw-paper border-2 border-rw-ink rounded-2xl p-4">
      {style.questionFirst && <div className="text-[11px] font-black text-rw-ink-soft tracking-wider">きょうの言葉</div>}
      <div className="text-lg font-black text-rw-ink tracking-tight">{card.term}</div>
      {!style.questionFirst && <TermExplain card={card} />}

      <div className={style.questionFirst ? "mt-2" : "border-t border-rw-rule mt-3 pt-3"}>
        <p className="text-[14px] font-black text-rw-ink mb-2">
          ✅ <GlossText text={card.check.prompt} />
        </p>
        <ChoiceButtons
          choices={choices}
          answer={card.check.answer}
          selected={selected}
          onSelect={(c) => {
            setSelected(c);
            const good = c === card.check.answer;
            logEvent({
              area: "grammar", action: "answer", targetType: "term", targetId: card.id,
              correct: good, chosen: c, format: "term-check",
              ctx: { mode: ctxMode, stage, attempt, hint },
            });
            if (attempt === 0) onAnswered(card.id, good);
            if (good || !style.retry) onSolved(card.id);
          }}
        />
        {style.questionFirst && selected === null && !hint && attempt === 0 && (
          <button onClick={() => setHint(true)} className="mt-2 text-[13px] font-black text-rw-accent underline">
            わからない → ヒントを見る
          </button>
        )}
        {selected !== null && (
          <p className={`text-[14px] mt-2 leading-relaxed ${ok ? "text-rw-accent" : "text-rw-primary"}`}>
            <span className="font-black">{ok ? (attempt === 0 ? "◯ せいかい！ " : "◯ できた！ ") : "× "}</span>
            <GlossText text={card.check.explanation} />
          </p>
        )}
        {selected !== null && !ok && style.retry && (
          <button
            onClick={() => {
              setSelected(null);
              setAttempt((a) => a + 1);
            }}
            className="mt-2 w-full px-4 py-2.5 border-2 border-rw-ink rounded-xl text-[14px] font-black text-rw-ink"
          >
            {style.questionFirst ? "下の説明を見て、もう一度答える" : "説明を読んだら、もう一度答える"}
          </button>
        )}
      </div>

      {style.questionFirst && showExplain && (
        <div className="border-t border-rw-rule mt-3 pt-3">
          <div className="text-[11px] font-black text-rw-ink-soft tracking-wider">{card.term}って？</div>
          <TermExplain card={card} />
        </div>
      )}
    </div>
  );
}

interface TopicMeta {
  id: string;
  title: string;
  category: string;
}

// intro → check → checkResult が既定の道（2026-11-15。自分で段を選ばせず、確認から始める）。
// choose（段を自分で選ぶ）と stage・quiz・result（段ごとの用語カードと判定）は、結果の画面から行ける形で残す
type Phase = "intro" | "check" | "checkResult" | "choose" | "stage" | "quiz" | "result" | "terms";

export default function Manabinaoshi() {
  const [phase, setPhase] = useState<Phase>("intro");
  // 段の画面の「← 戻る」の行き先（どこから段に入ったか）
  const [stageBack, setStageBack] = useState<Phase>("choose");
  // 「文法用語になれる」（段0の中の入口。2026-11-08）：開いているグループと、端末に覚えた進み具合
  const [termGroupIdx, setTermGroupIdx] = useState<number | null>(null);
  const [termProgress, setTermProgress] = useState<TermProgress>(() => readTermProgress());
  const [gtCardIdx, setGtCardIdx] = useState(0);
  const updateTermProgress = (f: (p: TermProgress) => TermProgress) =>
    setTermProgress((p) => {
      const next = f(p);
      writeTermProgress(next);
      return next;
    });
  const openTermGroup = (i: number) => {
    setTermGroupIdx(i);
    setGtCardIdx(resumeIndex(TERM_GROUPS[i], termProgress));
    window.scrollTo(0, 0);
  };
  const termsDoneAll = ALL_TERM_CARDS.filter((c) => termProgress.solved.includes(c.id)).length;
  // タップした用語の「〜とは」
  const [gloss, setGloss] = useState<GlossEntry | null>(null);
  const [stageId, setStageId] = useState<StageId>(0);
  const stage: Stage = STAGES[stageId];
  const style = stageStyle(stageId);

  // 用語カードの正誤（段ごとにリセット）
  const [termResults, setTermResults] = useState<Record<string, boolean>>({});
  const [solved, setSolved] = useState<Record<string, boolean>>({});
  const [cardIdx, setCardIdx] = useState(0);

  // 単元の一覧（道場の単元＝ドリルがあるもの）
  const [topics, setTopics] = useState<TopicMeta[] | null>(null);
  const [drills, setDrills] = useState<GrammarDrill[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  // 判定
  const [qIdx, setQIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [items, setItems] = useState<PlacementItem[]>([]);
  // 途中で止めたあと「続けて確かめる」を選んだら、残りは止めずに最後まで
  const [noStop, setNoStop] = useState(false);

  // はじめの確認：段1〜4のドリル（段ごとに取る。1回の取得は1,000行で切られるので分ける）
  const [checkDrills, setCheckDrills] = useState<Partial<Record<StageId, GrammarDrill[]>> | null>(null);
  const [quickQs, setQuickQs] = useState<QuickQ[]>([]);
  const [quickAnswers, setQuickAnswers] = useState<boolean[]>([]);
  const [quickSel, setQuickSel] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 単元の一覧は道場ホームと同じ索引（1,000行の上限を越えても続きを取る・覚えてある）。失敗は今までどおり「空」
      let ids: string[] = [];
      try {
        ids = Object.keys(await fetchDojoTopicLevels());
      } catch (e) {
        console.warn("[dojo] topic list failed:", e);
      }
      // 題名・分野は同梱の索引から（通信なし）。索引に無い単元だけ単元の JSON を取りに行く
      const metas = await fetchTopicMetas(ids);
      if (cancelled) return;
      const ok: TopicMeta[] = metas.map((m) => ({ id: m.id, title: m.title, category: m.category }));
      if (ok.length === 0) setLoadError(true);
      setTopics(ok);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const topicIdsByStage = useMemo(() => {
    const m: Partial<Record<StageId, string[]>> = {};
    for (const s of STAGES) if (s.category && topics) m[s.id] = topics.filter((t) => t.category === s.category).map((t) => t.id);
    return m;
  }, [topics]);

  useEffect(() => {
    if (!topics || topics.length === 0) return;
    let cancelled = false;
    const ids = STAGES.filter((s) => s.category).map((s) => s.id);
    Promise.all(ids.map((id) => fetchDrillsForTopics(topicIdsByStage[id] ?? []))).then((lists) => {
      if (cancelled) return;
      const m: Partial<Record<StageId, GrammarDrill[]>> = {};
      ids.forEach((id, i) => (m[id] = lists[i]));
      setCheckDrills(m);
    });
    return () => {
      cancelled = true;
    };
  }, [topics, topicIdsByStage]);
  const checkReady = checkDrills !== null && Object.values(checkDrills).some((l) => (l?.length ?? 0) > 0);

  const quickQ = quickQs[quickAnswers.length - (quickSel !== null ? 1 : 0)];
  const quickChoices = useMemo(() => {
    if (!quickQ) return [];
    if (quickQ.term) return shuffle(limitChoices(quickQ.term.check.choices, quickQ.term.check.answer, 3));
    const d = quickQ.drill!;
    return shuffle(limitChoices(d.choices ?? [], d.answer, 4));
  }, [quickQ]);
  useEffect(() => {
    if (phase === "check" && quickSel === null) markQuestionShown();
  }, [phase, quickAnswers.length, quickSel]);
  const quickResult = useMemo(() => judgeQuickCheck(quickQs, quickAnswers), [quickQs, quickAnswers]);
  // 確認の結果の出発点も、文法道場ホームの「🧭 ここから」に残す（段0から始める人は道場の単元が決まらないので残さない）
  useEffect(() => {
    if (phase !== "checkResult") return;
    if (quickResult.startStage !== null && quickResult.startTopic) writeDojoStartPoint(quickResult.startStage, quickResult.startTopic);
  }, [phase, quickResult]);

  const startCheck = () => {
    if (!checkDrills) return;
    setQuickQs(pickQuickCheck(checkDrills, topicIdsByStage));
    setQuickAnswers([]);
    setQuickSel(null);
    setPhase("check");
    window.scrollTo(0, 0);
  };

  const answerCheck = (c: string) => {
    if (!quickQ || quickSel !== null) return;
    const answer = quickQ.term ? quickQ.term.check.answer : quickQ.drill!.answer;
    const ok = isCorrect(answer, c);
    setQuickSel(c);
    setQuickAnswers((a) => [...a, ok]);
    if (quickQ.term)
      logEvent({
        area: "grammar", action: "answer", targetType: "term", targetId: quickQ.term.id,
        correct: ok, chosen: c, format: "term-check",
        ctx: { mode: "manabinaoshi-check", stage: quickQ.stage, no: quickAnswers.length + 1 },
      });
    else
      logEvent({
        area: "grammar", action: "answer", targetType: "drill", targetId: quickQ.drill!.id,
        correct: ok, chosen: c, format: quickQ.drill!.kind,
        ctx: { mode: "manabinaoshi-check", stage: quickQ.stage, topic: quickQ.drill!.topicId, no: quickAnswers.length + 1, choices: quickChoices },
      });
  };

  const nextCheck = () => {
    setQuickSel(null);
    if (!quickCheckContinues(quickQs, quickAnswers)) {
      setPhase("checkResult");
      window.scrollTo(0, 0);
    }
  };

  const stageTopicIds = useMemo(
    () => (topics && stage.category ? topics.filter((t) => t.category === stage.category).map((t) => t.id) : []),
    [topics, stage.category]
  );
  const titleOf = (id: string) => topics?.find((t) => t.id === id)?.title ?? id;

  // 段に入ったら判定用のドリルを取っておく
  useEffect(() => {
    if (phase !== "stage" || stageTopicIds.length === 0) return;
    let cancelled = false;
    setDrills(null);
    fetchDrillsForTopics(stageTopicIds).then((ds) => {
      if (!cancelled) setDrills(pickPlacementDrills(ds, stageTopicIds));
    });
    return () => {
      cancelled = true;
    };
  }, [phase, stageTopicIds]);

  const quiz = drills ?? [];
  const drill = quiz[qIdx];
  const quizChoices = useMemo(
    () => (drill ? shuffle(limitChoices(drill.choices ?? [], drill.answer, style.maxChoices)) : []),
    [drill?.id, style.maxChoices]
  );
  useEffect(() => {
    if (phase === "quiz") markQuestionShown();
  }, [phase, qIdx]);

  // 判定の結果（段・出発点の単元）を端末に残す。文法道場ホームが「🧭 ここから：〇〇」に使う。
  // 学習の記録ではなく道しるべ（lib/kobun/dojoLocal.ts）。全問正解のときは出発点が決まらないので残さない
  useEffect(() => {
    if (phase !== "result") return;
    const start = judgePlacement(items).startAt;
    if (start) writeDojoStartPoint(stageId, start);
  }, [phase, items, stageId]);

  const goStage = (id: StageId, from?: Phase) => {
    if (from) setStageBack(from);
    setStageId(id);
    setTermResults({});
    setSolved({});
    setCardIdx(0);
    setNoStop(false);
    setItems([]);
    setQIdx(0);
    setSelected(null);
    setPhase("stage");
    window.scrollTo(0, 0);
  };

  const startQuiz = () => {
    setNoStop(false);
    setItems([]);
    setQIdx(0);
    setSelected(null);
    setPhase("quiz");
    window.scrollTo(0, 0);
  };

  const answerQuiz = (c: string) => {
    if (!drill || selected !== null) return;
    setSelected(c);
    const ok = isCorrect(drill.answer, c);
    setItems((prev) => [...prev, { id: drill.topicId, correct: ok }]);
    logEvent({
      area: "grammar", action: "answer", targetType: "drill", targetId: drill.id,
      correct: ok, chosen: c, format: drill.kind,
      ctx: { mode: "manabinaoshi", stage: stageId, topic: drill.topicId, choices: quizChoices },
    });
  };

  const nextQuiz = () => {
    if (qIdx + 1 >= quiz.length || (!noStop && shouldStop(items, style.stopAfterMisses))) {
      setPhase("result");
      window.scrollTo(0, 0);
      return;
    }
    setQIdx((i) => i + 1);
    setSelected(null);
  };

  const termItems: PlacementItem[] = stage.terms
    .filter((c) => c.id in termResults)
    .map((c) => ({ id: c.id, correct: termResults[c.id] }));
  const allTermsAnswered = termItems.length === stage.terms.length;
  const allTermsSolved = stage.terms.every((c) => solved[c.id]);
  const stepDone = style.layout === "list" || (cardIdx >= stage.terms.length - 1 && allTermsSolved);
  const termJudge = judgePlacement(termItems);
  const nextStage = STAGES[stageId + 1];
  const prevStage = stageId > 0 ? STAGES[stageId - 1] : null;

  const header = (
    <div className="flex items-center gap-4 mb-4">
      {phase === "intro" ? (
        <Link to="/" className="text-sm font-bold text-rw-ink-soft hover:text-rw-ink transition-colors">
          ← ホーム
        </Link>
      ) : (
        <button
          onClick={() => {
            if (phase === "terms") {
              if (termGroupIdx !== null) setTermGroupIdx(null);
              else setPhase("stage");
              window.scrollTo(0, 0);
              return;
            }
            setPhase(
              phase === "quiz" || phase === "result" ? "stage" : phase === "stage" ? stageBack : "intro"
            );
            window.scrollTo(0, 0);
          }}
          className="text-sm font-bold text-rw-ink-soft hover:text-rw-ink transition-colors"
        >
          ← 戻る
        </button>
      )}
      <h1 className="text-[22px] sm:text-2xl font-black text-rw-ink tracking-tight">🧭 学び始め</h1>
    </div>
  );

  return (
    <GlossContext.Provider value={setGloss}>
    <div className="min-h-dvh bg-rw-bg">
      <div className="max-w-2xl mx-auto p-5">
        {header}

        {phase === "intro" && (
          <>
            {/* 先生のガイドが出るときは、カードの説明の文を先生が言う（2026-11-15） */}
            {TEACHER_VOICE_ENABLED && <TeacherGuide lines={manabiIntroGuide()} className="mb-3" />}
            <div className="bg-rw-paper border-2 border-rw-ink rounded-3xl p-5 mb-4">
              {!TEACHER_VOICE_ENABLED && (
                <>
                  <p className="text-[17px] font-black text-rw-ink leading-snug">
                    どこから始めればいいか、
                    <br />
                    問題に答えるだけでわかるよ。
                  </p>
                  <p className="text-[13px] text-rw-ink-soft leading-relaxed mt-2">
                    ことばのきほん → 用言 → 助動詞 → 助詞 → 敬語 の順に2問ずつ。まちがえたところで止まって、そこが「あなたの出発点」になる。
                  </p>
                </>
              )}
              <ol className="mt-3 flex flex-wrap items-center gap-1 text-[12px] font-black text-rw-ink">
                {STAGES.map((s, i) => (
                  <li key={s.id} className="flex items-center gap-1">
                    {i > 0 && <span className="text-rw-ink-soft">›</span>}
                    <span className="px-2 py-0.5 rounded-full border border-rw-rule bg-rw-bg">{shortTitle(s)}</span>
                  </li>
                ))}
              </ol>
              {loadError ? (
                <p className="mt-4 text-[13px] text-rw-primary">問題を読み込めなかった。通信を確かめて、もう一度開いてね。</p>
              ) : (
                <button
                  onClick={startCheck}
                  disabled={!checkReady}
                  className="mt-4 w-full px-4 py-3.5 bg-rw-ink text-rw-paper rounded-2xl font-black text-[16px] disabled:opacity-50"
                  style={{ boxShadow: "0 4px 0 var(--rw-primary)" }}
                >
                  {checkReady ? "はじめる ▶（10問まで・3分くらい）" : checkDrills === null ? "問題を用意しています…" : "問題を読み込めなかった"}
                </button>
              )}
            </div>
            <button
              onClick={() => {
                setPhase("choose");
                window.scrollTo(0, 0);
              }}
              className="w-full text-left bg-rw-paper border border-rw-rule rounded-2xl px-4 py-3 hover:border-rw-ink-soft transition"
            >
              <div className="flex items-center gap-3">
                <span className="flex-1 min-w-0">
                  <span className="block font-black text-rw-ink tracking-tight">段を自分で選ぶ</span>
                  <span className="block text-[11px] font-bold text-rw-ink-soft">「〜できる」の一覧から選んで、段ごとに確かめる</span>
                </span>
                <span className="text-rw-ink-soft text-sm">▸</span>
              </div>
            </button>
          </>
        )}

        {phase === "check" &&
          quickQ &&
          (() => {
            const q = quickQ;
            const st = STAGES[q.stage];
            const answer = q.term ? q.term.check.answer : q.drill!.answer;
            const ok = quickSel !== null && isCorrect(answer, quickSel);
            const last = quickSel !== null && !quickCheckContinues(quickQs, quickAnswers);
            const no = quickAnswers.length - (quickSel !== null ? 1 : 0) + 1;
            return (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex-1 h-1.5 rounded-full bg-rw-rule overflow-hidden">
                    <div className="h-full bg-rw-accent transition-all" style={{ width: `${Math.round(((no - 1) / quickQs.length) * 100)}%` }} />
                  </div>
                  <span className="text-[11px] font-black text-rw-ink-soft">
                    {no} / {quickQs.length}
                  </span>
                </div>
                {TEACHER_VOICE_ENABLED && (no === 1 || quickQs[no - 2]?.stage !== q.stage) && (
                  <TeacherGuide lines={manabiStageGuide(q.stage)} className="mb-2" />
                )}
                <div className="text-[11px] font-black text-rw-ink-soft tracking-wider mb-1.5">
                  段 {st.id}・{shortTitle(st)}
                  {q.drill && <span className="ml-1 font-bold">（{titleOf(q.drill.topicId)}）</span>}
                </div>
                <div className="bg-rw-paper p-3.5 rounded-2xl border-2 border-rw-ink mb-2.5">
                  {q.drill?.context && (
                    <>
                      <p className="text-rw-ink font-serif text-[15px] leading-relaxed">{renderContext(q.drill.context)}</p>
                      <div className="border-b border-rw-rule my-2" />
                    </>
                  )}
                  <p className="text-[15px] font-black text-rw-ink leading-snug">
                    <GlossText text={q.term ? q.term.check.prompt : q.drill!.prompt} />
                  </p>
                </div>
                <ChoiceButtons choices={quickChoices} answer={answer} selected={quickSel} onSelect={answerCheck} />
                {quickSel !== null && (
                  <>
                    <div className="mt-3 bg-rw-paper border border-rw-rule rounded-xl p-3">
                      <p className={`text-[14px] leading-relaxed ${ok ? "text-rw-accent" : "text-rw-primary"}`}>
                        <span className="font-black">{ok ? "◯ せいかい！ " : "× "}</span>
                        <GlossText text={q.term ? q.term.check.explanation : q.drill!.explanation ?? ""} />
                      </p>
                      {/* まちがえたときだけ、その言葉の説明（用語カード）を出す */}
                      {!ok && q.term && (
                        <div className="border-t border-rw-rule mt-3 pt-3">
                          <div className="text-[11px] font-black text-rw-ink-soft tracking-wider">{q.term.term}って？</div>
                          <TermExplain card={q.term} />
                        </div>
                      )}
                    </div>
                    <button onClick={nextCheck} className="mt-3 w-full px-4 py-3 bg-rw-ink text-rw-paper rounded-2xl font-black">
                      {last ? "結果を見る" : "つぎへ"}
                    </button>
                  </>
                )}
              </>
            );
          })()}

        {phase === "checkResult" &&
          (() => {
            const r = quickResult;
            const startSt = r.startStage !== null ? STAGES[r.startStage] : null;
            // 出発点の段の単元（教える順）。出発点の単元から先を「このあと」に並べる
            const ids = startSt ? [...(topicIdsByStage[startSt.id] ?? [])].sort((a, b) => orderIndex(a) - orderIndex(b)) : [];
            const at = r.startTopic ? ids.indexOf(r.startTopic) : -1;
            const after = at < 0 ? [] : ids.slice(at + 1, at + 4);
            return (
              <>
                <h2 className="text-xl font-black text-rw-ink tracking-tight mb-3">{startSt ? "あなたの出発点" : "全部 ◯！"}</h2>
                {TEACHER_VOICE_ENABLED && (
                  <TeacherGuide
                    className="mb-3"
                    lines={manabiResultGuide({
                      passedNames: r.passed.map((id) => shortTitle(STAGES[id])),
                      startStage: r.startStage,
                      startName: startSt ? shortTitle(startSt) : null,
                      startTitle: r.startTopic ? titleOf(r.startTopic) : null,
                    })}
                  />
                )}
                <ol className="space-y-1.5 mb-4">
                  {STAGES.map((s) => {
                    const passed = r.passed.includes(s.id);
                    const here = r.startStage === s.id;
                    return (
                      <li
                        key={s.id}
                        className={`flex items-center gap-3 rounded-xl px-3 py-2 ${
                          here ? "border-2 border-rw-ink bg-rw-primary-soft/40" : "border border-rw-rule bg-rw-paper"
                        }`}
                      >
                        <span className={`w-6 text-center font-black ${passed ? "text-rw-accent" : here ? "text-rw-primary" : "text-rw-ink-soft"}`}>
                          {passed ? "✓" : here ? "▶" : "・"}
                        </span>
                        <span className={`flex-1 text-[14px] font-bold ${passed || here ? "text-rw-ink" : "text-rw-ink-soft"}`}>
                          {s.id}. {s.title}
                        </span>
                        <span className="text-[11px] font-black text-rw-ink-soft">{passed ? "できた" : here ? "ここから" : ""}</span>
                      </li>
                    );
                  })}
                </ol>

                {startSt && r.startTopic ? (
                  <>
                    <Link
                      to={topicLink(r.startTopic)}
                      className="block bg-rw-ink text-rw-paper rounded-2xl p-4 no-underline mb-2"
                      style={{ textDecoration: "none", boxShadow: "0 4px 0 var(--rw-primary)" }}
                    >
                      <div className="text-[11px] font-black opacity-80">ここから始めよう（文法道場）</div>
                      <div className="text-lg font-black">{titleOf(r.startTopic)} ▸</div>
                    </Link>
                    {after.length > 0 && (
                      <p className="text-[12px] text-rw-ink-soft leading-relaxed mb-3">このあと：{after.map(titleOf).join(" → ")} …</p>
                    )}
                    <button
                      onClick={() => goStage(startSt.id, "checkResult")}
                      className="w-full text-left bg-rw-paper border border-rw-rule rounded-2xl px-4 py-3 mb-2 hover:border-rw-ink-soft transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex-1 min-w-0">
                          <span className="block font-black text-rw-ink tracking-tight">先に言葉をおさえる</span>
                          <span className="block text-[11px] font-bold text-rw-ink-soft">「{shortTitle(startSt)}」の用語カードと、単元ごとの確かめ</span>
                        </span>
                        <span className="text-rw-ink-soft text-sm">▸</span>
                      </div>
                    </button>
                  </>
                ) : startSt ? (
                  <button
                    onClick={() => goStage(startSt.id, "checkResult")}
                    className="w-full text-left bg-rw-ink text-rw-paper rounded-2xl p-4 mb-3"
                    style={{ boxShadow: "0 4px 0 var(--rw-primary)" }}
                  >
                    <div className="text-[11px] font-black opacity-80">ここから始めよう</div>
                    <div className="text-lg font-black">{startSt.title} ▸</div>
                    <div className="text-[12px] font-bold opacity-80 mt-0.5">文法の言葉を1つずつ。答えてから説明が出るよ</div>
                  </button>
                ) : (
                  <div className="bg-rw-paper border-2 border-rw-accent rounded-2xl p-4 mb-3">
                    <p className="text-[14px] font-black text-rw-accent">どの段も2問とも正解。きほんはできているよ。</p>
                    <Link
                      to={DOJO_LIST_PATH}
                      className="mt-3 block w-full text-center px-4 py-3 bg-rw-ink text-rw-paper rounded-2xl font-black no-underline"
                      style={{ textDecoration: "none" }}
                    >
                      文法道場で好きな単元へ ▸
                    </Link>
                  </div>
                )}

                <div className="flex gap-4 mt-4">
                  <button onClick={startCheck} className="text-[13px] font-black text-rw-ink-soft underline">
                    もう一度確かめる
                  </button>
                  <button
                    onClick={() => {
                      setPhase("choose");
                      window.scrollTo(0, 0);
                    }}
                    className="text-[13px] font-black text-rw-ink-soft underline"
                  >
                    段を自分で選ぶ
                  </button>
                </div>
              </>
            );
          })()}

        {phase === "choose" && (
          <>
            <p className="text-[14px] text-rw-ink leading-relaxed mb-1">
              自分で段を選ぶなら、上から順に読んで、
              <span className="font-black">「できる」と言えなくなった段</span>を選んでね。
            </p>
            <p className="text-[12px] text-rw-ink-soft leading-relaxed mb-4">
              選んだ段で短い確認をして、そこから始めていいかを判定するよ。迷ったら上の段から。
            </p>
            <div className="space-y-2.5">
              {STAGES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => goStage(s.id, "choose")}
                  className="w-full text-left bg-rw-paper border-2 border-rw-ink rounded-2xl p-4 hover:bg-rw-primary-soft/40 transition"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-full bg-rw-ink text-rw-paper text-sm font-black flex items-center justify-center shrink-0">
                      {s.id}
                    </span>
                    <span className="font-black text-rw-ink tracking-tight flex-1">{s.title}</span>
                    <span className="text-rw-ink-soft text-sm">▸</span>
                  </div>
                  <ul className="mt-2 space-y-0.5">
                    {s.canDo.map((c) => (
                      <li key={c} className="text-[13px] text-rw-ink leading-snug">
                        □ {c}
                      </li>
                    ))}
                  </ul>
                </button>
              ))}
            </div>
          </>
        )}

        {phase === "stage" && (
          <>
            <div className="text-[11px] font-black text-rw-ink-soft tracking-wider">段 {stage.id}</div>
            <h2 className="text-xl font-black text-rw-ink tracking-tight mb-1">{stage.title}</h2>
            <p className="text-[13px] text-rw-ink-soft leading-relaxed mb-4">
              {style.questionFirst
                ? "まず答えてみよう。わからなければヒントを見てOK。まちがえても説明が出るから大丈夫。点線の言葉はタップすると意味が出るよ。"
                : "この段で初めて出てくる言葉。知っている言葉は1問だけ答えて先へ。そのあと判定に進もう。点線の言葉はタップすると意味が出るよ。"}
            </p>

            {stage.about && (
              <div className="bg-rw-primary-soft/40 border-2 border-rw-ink rounded-2xl p-4 mb-4">
                <div className="text-lg font-black text-rw-ink tracking-tight">📘 {stage.about.heading}</div>
                <p className="text-[14px] text-rw-ink leading-relaxed mt-1"><GlossText text={stage.about.body} /></p>
                <div className="mt-2 space-y-1">
                  {stage.about.points.map((pt, i) =>
                    Array.isArray(pt) ? (
                      <div key={i} className="flex gap-2 text-[13px] leading-snug">
                        <span className="font-black text-rw-ink shrink-0 min-w-[5em]"><GlossText text={pt[0]} /></span>
                        <span className="text-rw-ink"><GlossText text={pt[1]} /></span>
                      </div>
                    ) : (
                      <div key={i} className="text-[13px] text-rw-ink leading-snug"><GlossText text={pt} /></div>
                    )
                  )}
                </div>
              </div>
            )}

            {/* 段0の中の入口：文法用語になれる（glossary の48語をグループごとに。2026-11-08 ユーザー指示） */}
            {stage.id === 0 && (
              <button
                onClick={() => {
                  setTermGroupIdx(null);
                  setPhase("terms");
                  window.scrollTo(0, 0);
                }}
                className="w-full text-left bg-rw-primary-soft/40 border-2 border-rw-ink rounded-2xl p-4 mb-4 hover:bg-rw-primary-soft/60 transition"
              >
                <div className="flex items-center gap-2">
                  <span className="font-black text-rw-ink tracking-tight flex-1">📚 文法用語になれる（{ALL_TERM_CARDS.length}語）</span>
                  <span className="text-[11px] font-black text-rw-ink-soft">
                    {termsDoneAll} / {ALL_TERM_CARDS.length} 済
                  </span>
                  <span className="text-rw-ink-soft text-sm">▸</span>
                </div>
                <p className="text-[12px] text-rw-ink-soft leading-relaxed mt-1">
                  きほん・用言・助動詞・助詞・敬語・発展の6つに分けて、1語ずつ「答えてから説明」。わかる言葉は飛ばしてOK。
                </p>
              </button>
            )}

            {/* 近道（段1〜4）：用語カードを飛ばして判定へ。用語カードは「← 戻る」でいつでも見られる */}
            {stage.id > 0 && !loadError && quiz.length > 0 && (
              <button onClick={startQuiz} className="mb-4 text-[13px] font-black text-rw-accent underline">
                用語はあとで見る。先に判定する ▸
              </button>
            )}

            {(() => {
              const cardProps = (card: TermCard) => ({
                card,
                stage: stage.id,
                style,
                onAnswered: (id: string, ok: boolean) => setTermResults((r) => (id in r ? r : { ...r, [id]: ok })),
                onSolved: (id: string) => setSolved((r) => ({ ...r, [id]: true })),
              });
              if (style.layout === "list")
                return (
                  <div className="space-y-3">
                    {stage.terms.map((card) => (
                      <TermCardView key={`${stage.id}-${card.id}`} {...cardProps(card)} />
                    ))}
                  </div>
                );
              const card = stage.terms[cardIdx];
              const last = cardIdx >= stage.terms.length - 1;
              return (
                <>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="flex-1 h-1.5 rounded-full bg-rw-rule overflow-hidden">
                      <div
                        className="h-full bg-rw-accent transition-all"
                        style={{ width: `${Math.round(((cardIdx + (solved[card.id] ? 1 : 0)) / stage.terms.length) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-black text-rw-ink-soft">
                      {cardIdx + 1} / {stage.terms.length}
                    </span>
                  </div>
                  <TermCardView key={`${stage.id}-${card.id}`} {...cardProps(card)} />
                  <div className="flex gap-2 mt-3">
                    {cardIdx > 0 && (
                      <button
                        onClick={() => setCardIdx((i) => i - 1)}
                        className="px-4 py-3 border-2 border-rw-rule rounded-2xl font-black text-rw-ink-soft"
                      >
                        ← 前へ
                      </button>
                    )}
                    {solved[card.id] && !last && (
                      <button
                        onClick={() => {
                          setCardIdx((i) => i + 1);
                          window.scrollTo(0, 0);
                        }}
                        className="flex-1 px-4 py-3 bg-rw-ink text-rw-paper rounded-2xl font-black"
                      >
                        つぎの言葉へ ▸
                      </button>
                    )}
                  </div>
                </>
              );
            })()}

            {!stepDone ? null : stage.id === 0 ? (
              allTermsAnswered && (
                <div className="mt-5 bg-rw-paper border-2 border-rw-ink rounded-2xl p-4">
                  <div className="font-black text-rw-ink">
                    {termJudge.correct} / {termJudge.total} 問 正解
                  </div>
                  {termJudge.startAt ? (
                    <p className="text-[13px] text-rw-ink leading-relaxed mt-1">
                      ×がついた言葉（
                      {stage.terms.filter((c) => !termResults[c.id]).map((c) => c.term).join("・")}
                      ）の説明を、もう一度読んでおこう。読めたら次の段へ。
                    </p>
                  ) : (
                    <p className="text-[13px] text-rw-ink leading-relaxed mt-1">きほんの言葉はばっちり。次の段へ進もう。</p>
                  )}
                  {nextStage && (
                    <button
                      onClick={() => goStage(nextStage.id)}
                      className="mt-3 w-full px-4 py-3 bg-rw-ink text-rw-paper rounded-2xl font-black"
                    >
                      次へ：{nextStage.id}. {nextStage.title} ▸
                    </button>
                  )}
                </div>
              )
            ) : (
              <div className="mt-5">
                {loadError ? (
                  <p className="text-[13px] text-rw-primary">単元を読み込めなかった。通信を確かめて、もう一度開いてね。</p>
                ) : drills === null ? (
                  <p className="text-[13px] text-rw-ink-soft">判定の問題を用意しています…</p>
                ) : quiz.length === 0 ? (
                  <p className="text-[13px] text-rw-primary">判定の問題を読み込めなかった。通信を確かめて、もう一度開いてね。</p>
                ) : (
                  <button
                    onClick={startQuiz}
                    className="w-full px-4 py-3 bg-rw-ink text-rw-paper rounded-2xl font-black"
                    style={{ boxShadow: "0 4px 0 var(--rw-primary)" }}
                  >
                    判定をはじめる（{quiz.length}問・各単元1問）
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {phase === "terms" &&
          (() => {
            const gStyle = stageStyle(0);
            if (termGroupIdx === null)
              return (
                <>
                  <div className="text-[11px] font-black text-rw-ink-soft tracking-wider">段 0 ・ ことばのきほん</div>
                  <h2 className="text-xl font-black text-rw-ink tracking-tight mb-1">📚 文法用語になれる</h2>
                  <p className="text-[13px] text-rw-ink-soft leading-relaxed mb-4">
                    古文の文法で出てくる言葉 {ALL_TERM_CARDS.length} 語。上から順でも、気になるところからでもOK。1語ずつ答えてから説明が出るよ。進み具合はこの端末に残る。
                  </p>
                  <div className="space-y-2.5">
                    {TERM_GROUPS.map((g, i) => {
                      const done = groupDone(g, termProgress);
                      const all = done === g.cards.length;
                      return (
                        <button
                          key={g.id}
                          onClick={() => openTermGroup(i)}
                          className="w-full text-left bg-rw-paper border-2 border-rw-ink rounded-2xl p-4 hover:bg-rw-primary-soft/40 transition"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-7 h-7 rounded-full text-sm font-black flex items-center justify-center shrink-0 ${
                                all ? "bg-rw-accent text-rw-paper" : "bg-rw-ink text-rw-paper"
                              }`}
                            >
                              {all ? "✓" : i + 1}
                            </span>
                            <span className="font-black text-rw-ink tracking-tight flex-1">{g.title}</span>
                            <span className="text-[11px] font-black text-rw-ink-soft">
                              {done} / {g.cards.length}
                            </span>
                            <span className="text-rw-ink-soft text-sm">▸</span>
                          </div>
                          <p className="text-[12px] text-rw-ink-soft leading-relaxed mt-1">{g.lead}</p>
                          <p className="text-[12px] text-rw-ink leading-relaxed mt-1">{g.cards.map((c) => c.term).join("・")}</p>
                        </button>
                      );
                    })}
                  </div>
                  {termsDoneAll === ALL_TERM_CARDS.length && (
                    <div className="mt-4 bg-rw-paper border-2 border-rw-accent rounded-2xl p-4">
                      <div className="font-black text-rw-accent">{ALL_TERM_CARDS.length} 語ぜんぶ済み。</div>
                      <p className="text-[13px] text-rw-ink leading-relaxed mt-1">文法道場の説明で出てくる言葉は、もう知っている言葉。段1から判定に進もう。</p>
                      <button onClick={() => goStage(1)} className="mt-3 w-full px-4 py-3 bg-rw-ink text-rw-paper rounded-2xl font-black">
                        次へ：1. {STAGES[1].title} ▸
                      </button>
                    </div>
                  )}
                </>
              );
            const g = TERM_GROUPS[termGroupIdx];
            const card = g.cards[gtCardIdx];
            const solvedHere = termProgress.solved.includes(card.id);
            const last = gtCardIdx >= g.cards.length - 1;
            const nextGroup = termGroupIdx + 1 < TERM_GROUPS.length ? termGroupIdx + 1 : null;
            const done = groupDone(g, termProgress);
            return (
              <>
                <div className="text-[11px] font-black text-rw-ink-soft tracking-wider">文法用語になれる ・ {g.title}</div>
                <p className="text-[13px] text-rw-ink-soft leading-relaxed mb-3">{g.lead}。知っている言葉は「飛ばす」で次へ。</p>
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex-1 h-1.5 rounded-full bg-rw-rule overflow-hidden">
                    <div className="h-full bg-rw-accent transition-all" style={{ width: `${Math.round((done / g.cards.length) * 100)}%` }} />
                  </div>
                  <span className="text-[11px] font-black text-rw-ink-soft">
                    {gtCardIdx + 1} / {g.cards.length}
                  </span>
                </div>
                <TermCardView
                  key={`gt-${g.id}-${card.id}`}
                  card={card}
                  stage={0}
                  style={gStyle}
                  ctxMode="manabinaoshi-terms"
                  onAnswered={(id, ok) => updateTermProgress((p) => (id in p.first ? p : { ...p, first: { ...p.first, [id]: ok } }))}
                  onSolved={(id) => updateTermProgress((p) => (p.solved.includes(id) ? p : { ...p, solved: [...p.solved, id] }))}
                />
                <div className="flex gap-2 mt-3">
                  {gtCardIdx > 0 && (
                    <button onClick={() => setGtCardIdx((i) => i - 1)} className="px-4 py-3 border-2 border-rw-rule rounded-2xl font-black text-rw-ink-soft">
                      ← 前へ
                    </button>
                  )}
                  {!last ? (
                    <button
                      onClick={() => {
                        setGtCardIdx((i) => i + 1);
                        window.scrollTo(0, 0);
                      }}
                      className={`flex-1 px-4 py-3 rounded-2xl font-black ${solvedHere ? "bg-rw-ink text-rw-paper" : "border-2 border-rw-ink text-rw-ink"}`}
                    >
                      {solvedHere ? "つぎの言葉へ ▸" : "飛ばす ▸"}
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        if (nextGroup !== null) openTermGroup(nextGroup);
                        else {
                          setTermGroupIdx(null);
                          window.scrollTo(0, 0);
                        }
                      }}
                      className="flex-1 px-4 py-3 bg-rw-ink text-rw-paper rounded-2xl font-black"
                    >
                      {nextGroup !== null ? `つぎ：${TERM_GROUPS[nextGroup].title} ▸` : "一覧にもどる"}
                    </button>
                  )}
                </div>
                {last && done < g.cards.length && (
                  <p className="text-[12px] text-rw-ink-soft leading-relaxed mt-2">このグループで済んでいない言葉が {g.cards.length - done} 語あるよ。「← 前へ」で戻れる。</p>
                )}
              </>
            );
          })()}

        {phase === "quiz" && drill && (
          <>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-black text-rw-ink-soft tracking-wider">
                判定 {qIdx + 1} / {quiz.length}
              </span>
              <span className="text-[11px] font-black text-rw-ink-soft">{titleOf(drill.topicId)}</span>
            </div>
            <div className="bg-rw-paper p-3.5 rounded-2xl border-2 border-rw-ink mb-2.5">
              {drill.context && (
                <>
                  <p className="text-rw-ink font-serif text-[15px] leading-relaxed">{renderContext(drill.context)}</p>
                  <div className="border-b border-rw-rule my-2" />
                </>
              )}
              <p className="text-[15px] font-black text-rw-ink leading-snug"><GlossText text={drill.prompt} /></p>
            </div>
            <ChoiceButtons choices={quizChoices} answer={drill.answer} selected={selected} onSelect={answerQuiz} />
            {selected !== null && (
              <>
                {drill.explanation && (
                  <p className="text-[13px] text-rw-ink leading-relaxed mt-3 bg-rw-paper border border-rw-rule rounded-xl p-3">
                    <GlossText text={drill.explanation} />
                  </p>
                )}
                <button onClick={nextQuiz} className="mt-3 w-full px-4 py-3 bg-rw-ink text-rw-paper rounded-2xl font-black">
                  {qIdx + 1 >= quiz.length ? "結果を見る" : "つぎへ"}
                </button>
              </>
            )}
          </>
        )}

        {phase === "result" &&
          (() => {
            const j = judgePlacement(items);
            return (
              <>
                <h2 className="text-xl font-black text-rw-ink tracking-tight mb-1">判定の結果</h2>
                <p className="text-[13px] text-rw-ink-soft mb-3">
                  {stage.id}. {stage.title}：{j.correct} / {j.total} 問 正解
                </p>

                {j.startAt ? (
                  <Link
                    to={topicLink(j.startAt)}
                    className="block bg-rw-ink text-rw-paper rounded-2xl p-4 no-underline mb-3"
                    style={{ textDecoration: "none", boxShadow: "0 4px 0 var(--rw-primary)" }}
                  >
                    <div className="text-[11px] font-black opacity-80">ここから始めよう</div>
                    <div className="text-lg font-black">{titleOf(j.startAt)} ▸</div>
                  </Link>
                ) : (
                  <div className="bg-rw-paper border-2 border-rw-accent rounded-2xl p-4 mb-3">
                    <div className="font-black text-rw-accent">この段は全問正解。次の段で確かめよう。</div>
                    {nextStage && (
                      <button
                        onClick={() => goStage(nextStage.id)}
                        className="mt-3 w-full px-4 py-3 bg-rw-ink text-rw-paper rounded-2xl font-black"
                      >
                        次へ：{nextStage.id}. {nextStage.title} ▸
                      </button>
                    )}
                  </div>
                )}

                {j.shaky && prevStage && (
                  <div className="bg-rw-primary-soft/40 border border-rw-primary rounded-2xl p-3 mb-3">
                    <p className="text-[13px] text-rw-ink leading-relaxed">
                      正解が半分に届かなかったよ。1つ前の段から確かめると、ずっと楽になるかもしれない。
                    </p>
                    <button onClick={() => goStage(prevStage.id)} className="mt-2 text-[13px] font-black text-rw-primary underline">
                      {prevStage.id}. {prevStage.title} を確かめる
                    </button>
                  </div>
                )}

                <div className="text-xs font-bold text-rw-ink-soft mb-2">単元ごとの結果</div>
                <div className="space-y-1.5">
                  {items.map((it) => (
                    <Link
                      key={it.id}
                      to={topicLink(it.id)}
                      className="flex items-center gap-3 bg-rw-paper border border-rw-rule rounded-xl px-3 py-2 no-underline text-rw-ink"
                      style={{ textDecoration: "none" }}
                    >
                      <span className={`font-black ${it.correct ? "text-rw-accent" : "text-rw-primary"}`}>
                        {it.correct ? "◯" : "×"}
                      </span>
                      <span className="flex-1 text-[14px] font-bold">{titleOf(it.id)}</span>
                      <span className="text-rw-ink-soft text-sm">→</span>
                    </Link>
                  ))}
                  {quiz.slice(items.length).map((d) => (
                    <div
                      key={d.topicId}
                      className="flex items-center gap-3 bg-rw-paper border border-dashed border-rw-rule rounded-xl px-3 py-2 text-rw-ink-soft"
                    >
                      <span className="font-black">－</span>
                      <span className="flex-1 text-[14px] font-bold">{titleOf(d.topicId)}</span>
                      <span className="text-[11px] font-bold">まだ確かめていない</span>
                    </div>
                  ))}
                </div>

                {items.length < quiz.length && (
                  <div className="mt-3">
                    <p className="text-[12px] text-rw-ink-soft leading-relaxed mb-2">
                      ×が2つ出たので、ここで止めたよ。まずは「ここから始めよう」の単元を学んでから戻ってくるのがおすすめ。
                    </p>
                    <button
                      onClick={() => {
                        setNoStop(true);
                        setQIdx(items.length);
                        setSelected(null);
                        setPhase("quiz");
                        window.scrollTo(0, 0);
                      }}
                      className="w-full px-4 py-2.5 border-2 border-rw-ink rounded-2xl text-[14px] font-black text-rw-ink"
                    >
                      残り {quiz.length - items.length} 単元も続けて確かめる
                    </button>
                  </div>
                )}

                <button onClick={() => setPhase("choose")} className="mt-4 text-[13px] font-black text-rw-ink-soft underline">
                  段を選び直す
                </button>
              </>
            );
          })()}
      </div>
      <GlossSheet entry={gloss} onClose={() => setGloss(null)} />
    </div>
    </GlossContext.Provider>
  );
}
