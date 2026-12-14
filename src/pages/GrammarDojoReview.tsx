import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { GrammarDrill } from "@/lib/kobun/types";
import { fetchTodayReviewWithBankAndStatus } from "@/lib/kobun/dojoData";
import { DrillSession, type DrillResult } from "@/components/grammar/DrillSession";
import { AuxCardSession, savedGrowthOfAux } from "@/components/grammar/AuxCardSession";
import type { AuxCardQuestion } from "@/lib/kobun/auxCard";
import { auxKeyInfo } from "@/lib/kobun/auxKeys";
import {
  advancedRows,
  auxGrowthLine,
  boxesOfSnapshot,
  dueDrillIdsOf,
  srsMapOf,
  TODAY_GRAMMAR_TEXT as T,
  type AuxCardAnswer,
  type AuxSrsLike,
} from "@/lib/kobun/todayGrammar";
import { buildAuxQuestionsForKeys } from "@/lib/kobun/todayGrammarData";
import { hiddenDrillIdsOf, reconcileReviewCards, reviewAvoidDrillIds } from "@/lib/kobun/reviewBatch";
import { loadLearningSnapshot } from "@/lib/learningSnapshot";
import { QuizBackground } from "@/components/quiz/QuizBackground";
import { QUIZ_BACKGROUND_COLORS, useQuizBackground, useQuizBackgroundColor } from "@/lib/quizBackground";
// 「← やめる」「← 文法道場」などの行き先は単元の一覧（2026-12-14 入口の改訂 S2 の X3。/read/grammar は問題の画面になった）
import { DOJO_LIST_PATH } from "@/lib/kobun/dojoRange";

type Phase = "loading" | "ready" | "drill" | "card" | "done" | "empty" | "error";

/** 1回ぶんの復習（出す問題と、間違えたときの「一段手前」の候補、期日の来た語×意味のカード） */
interface Batch {
  drills: GrammarDrill[];
  supportBank: GrammarDrill[];
  /** 期日の来た語×意味の鍵（作れなかった鍵も含む。「つづけてもう少し」で同じ鍵を出さないための控え） */
  auxKeys: string[];
  /** 鍵から作り直したカードの問題（鍵が無い・作れないときは空） */
  cards: AuxCardQuestion[];
  /** カードに答える前の箱と srs_state（AuxCardSession と、結果の「進んだ意味」に使う） */
  boxes: Record<string, number>;
  srs: Record<string, AuxSrsLike>;
  /** この回を始めたら、同じ画面ではもうドリルとして出さないドリル（カードの出どころ・ドリルの段から外したもの。F1 N1） */
  hiddenDrillIds: string[];
  /** 期日の鍵を出せなかった（目録・教材のファイルが読めなかった。F1 R1-1）。「読み込めませんでした」を出す */
  auxFailed: boolean;
}

const EMPTY_BATCH: Batch = { drills: [], supportBank: [], auxKeys: [], cards: [], boxes: {}, srs: {}, hiddenDrillIds: [], auxFailed: false };

/** 問題の数（ドリル＋カード） */
const sizeOf = (b: Batch) => b.drills.length + b.cards.length;

/** 期日の鍵のうち、どのカードにも入らなかった鍵があるか（材料のある鍵は必ず1問できるので、あれば読み込みの失敗。F1 R1-1） */
export function auxCardsMissing(auxKeys: readonly string[], cards: readonly Pick<AuxCardQuestion, "parts">[]): boolean {
  return auxKeys.some((k) => !cards.some((c) => c.parts.some((p) => p.key === k)));
}

/**
 * 読み込んだ1回ぶんの段（F1 R1-1）。問題があれば ready（鍵を出せなかったときは「読み込めませんでした」も出す）。
 * 問題が無く、鍵を出せなかったときは error（「読み込めませんでした／もう一度」。「今日の分の復習はなし」と見分ける）。
 */
export function reviewLoadPhase(b: Pick<Batch, "drills" | "cards" | "auxFailed">): "ready" | "empty" | "error" {
  if (b.drills.length + b.cards.length > 0) return "ready";
  return b.auxFailed ? "error" : "empty";
}

/**
 * 文法道場・復習：単元を横断して SRS 期日到来のドリルを「今日の分」だけ出題する。
 * 解答は DrillSession 経由で recordDrillAnswer→SRS 更新まで走るため、
 * 「解いて終わり」だったドリルがここで回収され、学習サイクルが閉じる。
 *
 * 今日の分（2026-11-06）= 期日の古い順に最大20問・今日すでに解いた問題は除く（決め方は lib/kobun/dojoReview.ts）。
 * たまっている総数は出さない。終わったあと残りがあるときだけ「つづけてもう少し」で次の1回ぶんに進める。
 *
 * 2026-12-14（文法道場 段階1 W4）：今日の分に、期日の来た語×意味の鍵（助動詞の意味のカードの記録）もまざる。
 * 鍵は教材データとドリルからカードを作り直して、ドリルの段のあとにカードの段（AuxCardSession）で出す
 * （並べ方は今日の文法 GrammarToday.tsx と同じ）。カードの記録は AuxCardSession が書くので、ここでは書かない。
 */
export default function GrammarDojoReview() {
  const [batch, setBatch] = useState<Batch>(EMPTY_BATCH);
  const [phase, setPhase] = useState<Phase>("loading");
  const [result, setResult] = useState<DrillResult | null>(null);
  const [answers, setAnswers] = useState<AuxCardAnswer[]>([]);
  const [cardSaveFailed, setCardSaveFailed] = useState(0);
  // 保存に失敗した鍵（結果の「進んだ意味」に数えない・並べない。F1 R1-3）
  const [cardFailedKeys, setCardFailedKeys] = useState<ReadonlySet<string>>(() => new Set());
  // 終わったあとに取っておく「次の1回ぶん」（あるときだけ「つづけてもう少し」を出す）
  const [nextBatch, setNextBatch] = useState<Batch | null>(null);
  const [round, setRound] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  // この画面ですでに出した問題・鍵。記録の保存が終わる前に次の分を取っても、同じものを出さないため
  const shownIds = useRef<Set<string>>(new Set());

  const [quizBackground] = useQuizBackground();
  const [quizBackgroundColor] = useQuizBackgroundColor();
  const bgColor = QUIZ_BACKGROUND_COLORS[quizBackgroundColor]?.bg ?? "var(--rw-bg)";

  /** 今日の分を取る（失敗したら例外。空なら drills も cards も空） */
  const loadBatch = useCallback(async (): Promise<Batch> => {
    // 問題の本体と「一段手前」の候補は同時に取る（候補は無くても復習はできるので、その失敗は空として扱う）
    // 目録が読めなかったときは鍵が来ない（数の札も数えない）。auxIndexFailed で「読み込めませんでした」を出す（F1 R1-1）
    const { drills, supportBank, auxKeys, auxIndexFailed } = await fetchTodayReviewWithBankAndStatus(shownIds.current);
    if (auxKeys.length === 0) return { drills, supportBank, auxKeys, cards: [], boxes: {}, srs: {}, hiddenDrillIds: [], auxFailed: auxIndexFailed };
    try {
      const snap = await loadLearningSnapshot();
      const boxes = boxesOfSnapshot(snap, auxKeys);
      const srs = srsMapOf(snap, auxKeys);
      // カードには、期日の来ているドリル全部（あとの回の分も）とこの画面で出したドリルを使わない（F1 N1）。
      // それを除くと材料が無くなる鍵だけ、そのドリルでカードを作り、ドリルの段から外す（reviewBatch.ts）。
      // 外したドリル・カードに使ったドリルは、この回を始めたら shownIds に入れ、同じ画面では出さない（期日のまま次に開いたとき出る）
      const avoidDrillIds = reviewAvoidDrillIds({ dueDrillIds: dueDrillIdsOf(snap), shownIds: shownIds.current, drills });
      const parts = await reconcileReviewCards({
        drills,
        keys: auxKeys,
        build: (keys, seed) => buildAuxQuestionsForKeys(keys, boxes, { seed, avoidDrillIds }),
        seed: String(Date.now()),
      });
      return {
        drills: parts.drills,
        supportBank,
        auxKeys,
        cards: parts.cards,
        boxes,
        srs,
        hiddenDrillIds: hiddenDrillIdsOf(parts),
        auxFailed: auxIndexFailed || auxCardsMissing(auxKeys, parts.cards),
      };
    } catch (e) {
      // ドリルがあるときは、カードを作れなくてもドリルだけで復習できる。ドリルも無いときは「読み込めませんでした」にする
      console.warn("[dojo] review cards build failed:", e);
      if (drills.length === 0) throw e;
      return { drills, supportBank, auxKeys, cards: [], boxes: {}, srs: {}, hiddenDrillIds: [], auxFailed: true };
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPhase("loading");
    loadBatch()
      .then((b) => {
        if (cancelled) return;
        setBatch(b);
        setPhase(reviewLoadPhase(b));
      })
      .catch((e) => {
        console.warn("[dojo] review load failed:", e);
        if (!cancelled) setPhase("error");
      });
    return () => {
      cancelled = true;
    };
  }, [loadBatch, reloadKey]);

  const startSession = (b: Batch) => {
    for (const d of b.drills) shownIds.current.add(d.id);
    // 出した鍵（作れなかった鍵も）を入れる。同じ鍵を「つづけてもう少し」でもう一度出さないため
    for (const k of b.auxKeys) shownIds.current.add(k);
    // カードの出どころにしたドリル・ドリルの段から外したドリルも、同じ画面ではもう出さない（F1 N1）
    for (const id of b.hiddenDrillIds) shownIds.current.add(id);
    setBatch(b);
    setNextBatch(null);
    setResult(null);
    setAnswers([]);
    setCardSaveFailed(0);
    setCardFailedKeys(new Set());
    setRound((n) => n + 1);
    setPhase(b.drills.length > 0 ? "drill" : "card");
  };

  /** 1回ぶんが全部終わったとき */
  const finish = () => {
    setPhase("done");
    window.scrollTo({ top: 0 });
    // 残りがあるかどうかは、次の1回ぶんを実際に取って確かめる（取れなければボタンを出さないだけ）
    loadBatch()
      .then((b) => setNextBatch(sizeOf(b) > 0 ? b : null))
      .catch(() => setNextBatch(null));
  };

  const handleDrillComplete = (r: DrillResult) => {
    setResult(r);
    if (batch.cards.length > 0) {
      setPhase("card");
      window.scrollTo({ top: 0 });
    } else {
      finish();
    }
  };

  const handleCardsComplete = (a: AuxCardAnswer[]) => {
    setAnswers(a);
    finish();
  };

  // 保存に失敗した鍵は「進んだ」に数えない・並べない（F1 R1-3）
  const growth = useMemo(
    () => (phase === "done" && answers.length > 0 ? savedGrowthOfAux(answers, batch.srs, cardFailedKeys) : []),
    [phase, answers, batch.srs, cardFailedKeys],
  );

  // ドリル中は iPhone 1 画面に収める専用レイアウト
  if (phase === "drill") {
    return (
      <div className="h-dvh flex flex-col bg-rw-bg">
        <div className="w-full max-w-2xl mx-auto flex flex-col flex-1 min-h-0 px-4 pt-3 pb-3">
          <div className="flex items-center gap-3 mb-2 shrink-0">
            <Link to={DOJO_LIST_PATH} className="text-xs font-bold text-rw-ink-soft hover:text-rw-ink transition-colors">
              ← やめる
            </Link>
            <span className="text-xs font-black text-rw-ink">🔁 復習</span>
          </div>
          <DrillSession key={round} drills={batch.drills} supportBank={batch.supportBank} onComplete={handleDrillComplete} />
        </div>
      </div>
    );
  }

  // カードの段：今日の文法のカードの段と同じ作り（和柄の背景・縦に流す）
  if (phase === "card") {
    return (
      <div className="min-h-dvh" style={{ background: bgColor }}>
        <QuizBackground pattern={quizBackground} color={quizBackgroundColor} />
        <div className="relative z-[1] w-full max-w-2xl mx-auto px-3 pt-3 pb-3">
          <div
            className="relative rounded-2xl border border-rw-rule p-3 shadow-sm"
            style={{ background: `color-mix(in srgb, color-mix(in srgb, ${bgColor} 65%, var(--rw-paper)) 92%, transparent)` }}
          >
            <div className="flex items-center gap-3 mb-2">
              <Link to={DOJO_LIST_PATH} className="text-xs font-bold text-rw-ink-soft hover:text-rw-ink transition-colors">
                ← やめる
              </Link>
              <span className="text-xs font-black text-rw-ink">🔁 復習</span>
              <span className="ml-auto shrink-0 text-[10px] font-black text-rw-paper bg-rw-primary px-2 py-0.5 rounded-full">{T.stageAux}</span>
            </div>
            <AuxCardSession
              key={round}
              questions={batch.cards}
              route="review"
              boxes={batch.boxes}
              srs={batch.srs}
              continueStreak={batch.drills.length > 0}
              onComplete={handleCardsComplete}
              onSaveFailed={(n, keys) => {
                setCardSaveFailed(n);
                setCardFailedKeys(new Set(keys));
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 結果：ドリルだけのときは今までの数え方・文言のまま。カードがあるときは、ドリルとカードを合わせた初回の正解数
  const hasCards = answers.length > 0;
  const total = (result?.total ?? 0) + answers.length;
  const correct = (result?.correct ?? 0) + answers.filter((a) => a.ok).length;
  const masteryPct = hasCards ? (total > 0 ? Math.round((correct / total) * 100) : 0) : (result?.masteryPct ?? 0);
  const line = auxGrowthLine(growth);
  const advanced = advancedRows(growth);

  return (
    <div className="min-h-dvh bg-rw-bg">
      <div className="max-w-2xl mx-auto p-5">
        <div className="flex items-center gap-4 mb-5">
          <Link
            to={DOJO_LIST_PATH}
            className="text-sm font-bold text-rw-ink-soft hover:text-rw-ink transition-colors"
          >
            ← 文法道場
          </Link>
        </div>

        <h1 className="text-2xl font-black tracking-tight text-rw-ink mb-1">🔁 復習</h1>
        <p className="text-sm text-rw-ink-soft mb-5 leading-relaxed">
          単元をまたいで、復習どきの問題を今日の分（最大20問）だけ出題します。
        </p>

        {phase === "loading" && <p className="text-rw-ink-soft">読み込み中...</p>}

        {/* 鍵を出せなかったとき（目録・教材が読めない）は、ドリルがあっても「読み込めませんでした」を出す（F1 R1-1） */}
        {(phase === "error" || (phase === "ready" && batch.auxFailed)) && (
          <div className={`text-center bg-rw-paper border-2 border-rw-rule rounded-2xl p-8${phase === "ready" ? " mb-4" : ""}`}>
            <p className="text-sm font-black text-rw-ink">読み込めませんでした</p>
            <p className="text-xs text-rw-ink-soft mt-1">通信を確かめて、もう一度ためしてね。</p>
            <button
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-4 px-4 py-2.5 border-2 border-rw-ink rounded-xl text-[14px] font-black text-rw-ink"
            >
              もう一度
            </button>
          </div>
        )}

        {phase === "empty" && (
          <div className="text-center bg-rw-paper border-2 border-rw-rule rounded-2xl p-8">
            <div className="text-4xl mb-2">🌱</div>
            <p className="text-sm font-black text-rw-ink">今日の分の復習はなし</p>
            <p className="text-xs text-rw-ink-soft mt-1 leading-relaxed">
              今日の分は終わったか、まだ期日が来ていません。単元でドリルを解くと、間隔をあけてここに戻ってきます。
            </p>
            <Link
              to={DOJO_LIST_PATH}
              className="inline-block mt-4 text-xs font-black text-rw-primary hover:underline"
            >
              単元を選ぶ →
            </Link>
          </div>
        )}

        {phase === "ready" && (
          <button
            onClick={() => startSession(batch)}
            className="block w-full text-center bg-rw-primary text-rw-paper font-black rounded-2xl px-6 py-4 tracking-wider transition-transform hover:-translate-y-0.5"
            style={{ boxShadow: "0 4px 0 var(--rw-ink)" }}
          >
            🔁 復習を始める（{sizeOf(batch)}問）
          </button>
        )}

        {phase === "done" && (
          <div className="text-center">
            <div className="bg-rw-paper border-2 border-rw-ink rounded-2xl p-8 mb-5">
              <div className="text-5xl mb-3">{masteryPct >= 85 ? "🎉" : "📚"}</div>
              <p className="text-3xl font-black text-rw-ink">{masteryPct}%</p>
              <p className="text-sm text-rw-ink-soft mt-1">
                初回回答：{hasCards ? correct : (result?.correct ?? 0)} / {hasCards ? total : (result?.total ?? 0)} 正解
              </p>
              <p className="text-xs font-black mt-2 text-rw-primary">
                {masteryPct >= 85 ? "今回の復習はクリア！" : "間違えた問題はまた近いうちに戻ってくるよ"}
              </p>
              {line && <p className="text-sm font-black text-rw-accent mt-2">{line}</p>}
            </div>
            {!!result?.supportAnswered && <p className="text-sm text-rw-ink-soft mb-4">補助・再挑戦：{result.supportCorrect} / {result.supportAnswered} 正解（初回の得点とは別）</p>}
            {advanced.length > 0 && (
              <div className="text-left bg-rw-paper border-2 border-rw-rule rounded-2xl p-4 mb-5">
                <p className="text-xs font-black text-rw-ink tracking-wider mb-2">{T.advancedHead}</p>
                <ul className="space-y-2">
                  {advanced.map((r) => {
                    const info = auxKeyInfo(r.key);
                    if (!info) return null;
                    return (
                      <li key={r.key} className="flex items-center gap-2 text-sm text-rw-ink">
                        <span className="font-black shrink-0">{info.label}</span>
                        <span className="font-bold shrink-0">{info.meaning}</span>
                        <span className="text-[12px] tracking-tight text-rw-ink-soft min-w-0">
                          {boxDots(r.before)} {T.advancedFrom} <span className="text-rw-accent font-black">{boxDots(r.after)}</span>
                        </span>
                        <Link to={`/read/reference/${info.topicId}`} className="ml-auto shrink-0 text-xs font-black text-rw-primary hover:underline">
                          {T.reference}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {/* 保存の失敗は隠さず出す（カードの段だけ。ドリルの段は今までどおり） */}
            {cardSaveFailed > 0 && (
              <p role="alert" className="text-xs text-rw-primary mb-4">
                {T.saveFailed(cardSaveFailed)}
              </p>
            )}
            {/* 残りがあるときだけ：次の1回ぶんへ（たまっている総数は出さない） */}
            {nextBatch && (
              <button
                onClick={() => startSession(nextBatch)}
                className="block w-full text-center bg-rw-primary text-rw-paper font-black rounded-2xl px-6 py-4 mb-3 tracking-wider transition-transform hover:-translate-y-0.5"
                style={{ boxShadow: "0 4px 0 var(--rw-ink)" }}
              >
                🔁 つづけてもう少し（{sizeOf(nextBatch)}問）
              </button>
            )}
            <Link
              to={DOJO_LIST_PATH}
              className="inline-block text-sm font-bold text-rw-ink-soft hover:text-rw-ink transition-colors py-2"
            >
              ← 文法道場へ戻る
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

/** 箱1〜5を ●○ で（はじめての意味は 0）。今日の文法の結果画面と同じ */
function boxDots(box: number | null): string {
  const n = Math.max(0, Math.min(5, box ?? 0));
  return "●".repeat(n) + "○".repeat(5 - n);
}
