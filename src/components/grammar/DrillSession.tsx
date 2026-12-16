import { useState, useMemo, useRef, useEffect } from "react";
import {
  planFollowUp, applyFollowUp, hasSupportCandidate, nextStepLabel,
  SUPPORT_REASONS, SUPPORT_LIMIT, skillLabel, type SupportReason, type DrillStep,
} from '@/lib/kobun/drillSupport';
import { drillThread, drillFeedbackWord, isDrillAnswerCorrect } from '@/lib/kobun/drillThread';
import type { ItemStat } from '@/lib/quizSelector';
import type { GrammarDrill, GrammarTopic } from "@/lib/kobun/types";
import { recordDrillAnswer } from "@/lib/kobun/dojoData";
import { fetchJsonAsset } from "@/lib/fetchJson";
import { logEvent, markQuestionShown } from "@/lib/learningEvents";
import { setFeedbackContext, clearFeedbackContext, DRILL_CONTEXT_KEYS } from "@/lib/feedback";
import { levelOfSort } from "@/lib/kobun/topicStatus";
import { ChatFeedback } from "@/components/quiz/ChatFeedback";
import { scrollBehavior } from "@/components/quiz/writingVerdict";
import { TEACHERS, TEACHER_VOICE_ENABLED, teacherImage } from "@/lib/teachers";
import { useChatTeacher } from "@/lib/chatTeacher";
import { bondStage } from "@/lib/teacherBond";
import { useToneReady } from "@/lib/teacherToneStore";
import { usePortraitTone } from "@/lib/portraitTone";
import { readMyStage } from "@/lib/myStage";
import { noteAnswer, resetAnswerStreak } from "@/lib/answerStreak";
import { HyougenQuestion } from "@/components/quiz/HyougenQuestion";
import { renderDrillContext } from "./drillContext";
import { MarkdownContent } from "./MarkdownContent";

/** 選択肢の表示順をシャッフル（正解が先頭に固定されるのを防ぐ）。入力は破壊しない。 */
function shuffleChoices(arr: string[]): string[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface DrillResult {
  total: number;
  correct: number;
  masteryPct: number;
  supportAnswered?: number;
  supportCorrect?: number;
  /** 1問ごとの記録を保存できなかった数（結果を出した時点まで。あとから分かった分は onSaveFailed で知らせる） */
  saveFailed?: number;
}

/**
 * 1問に答えた知らせ（DrillSession の onAnswered。2026-12-14 F2 追加）。saved は記録の保存の成否（失敗しても reject しない）。
 * word_stats と srs_state の両方を書けたときだけ true、どちらかが失敗したら false（recordDrillAnswer が両方を待ち、
 * どちらかの失敗で reject する。onSaveFailed・「保存できませんでした」と同じ決め方。6回目の確認 ①）
 */
export interface DrillAnswered {
  drillId: string;
  saved: Promise<boolean>;
}

/** 答えた直後の押し間違い（選択肢を押した指が、上がってきた答え合わせに当たる）で次へ進まないための待ち時間 */
const NEXT_GUARD_MS = 350;

/** 単元の解説（「説明を見る」の節と「この単元の基礎を確認する」のポイント）。単元ごとに一度だけ読む */
type TopicState = GrammarTopic | 'loading' | 'error';

/**
 * 文法ドリルのセッション。
 * 2026-11-06（文法道場の見直し ⑤）：答え合わせを単語クイズ・読解テストと同じ会話式（ChatFeedback）にした。
 * 吹き出しは縦に長くなるので「1画面固定」をやめ、答えたら答え合わせが上に来て縦に流れる形にしている
 * （単語クイズの WordQuizContent と同じ動き）。親が高さを決めた枠（復習の画面）に入っても、この中で縦に送れる。
 * 「つぎへ」は記録の保存を待たない（見直し ⑩）。保存できなかった数は結果に入れて親へ渡す。
 */
export function DrillSession({
  drills,
  onComplete,
  supportBank = drills,
  stats = {},
  preloadedTopic,
  onSaveFailed,
  route,
  onAnswered,
  wordLook = false,
}: {
  drills: GrammarDrill[];
  supportBank?: GrammarDrill[];
  stats?: Record<string, ItemStat>;
  onComplete: (result: DrillResult) => void;
  /** 親（単元ページ）がすでに読んでいる単元の解説。同じ単元なら取り直さない */
  preloadedTopic?: GrammarTopic;
  /** 記録の保存に失敗するたびに、失敗した合計を知らせる（結果画面を出したあとに分かることもある） */
  onSaveFailed?: (failed: number) => void;
  /** 学習の出来事の記録の route（今日の文法は `today`。2026-12-14 段階1 W3）。省いたときは今までと同じ行（route なし） */
  route?: string;
  /** 1問に答えた時点で1回だけ呼ぶ（手前の問題・もう一度も1問として。2026-12-14 F2 追加）。省いたときは今までと同じ */
  onAnswered?: (a: DrillAnswered) => void;
  /** 問いと選択肢を単語クイズと同じ見せ方にする（表現のクイズ。2026-12-16）。省いたときは今までと同じ */
  wordLook?: boolean;
}) {
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);

  const [queue, setQueue] = useState<DrillStep[]>(() => drills.map(drill => ({ drill, role: 'main' })));
  const [reason, setReason] = useState<SupportReason>('auto');
  const [supportAnswered, setSupportAnswered] = useState(0);
  const [supportCorrect, setSupportCorrect] = useState(0);
  const [savingCount, setSavingCount] = useState(0);
  const [saveFailed, setSaveFailed] = useState(0);
  const saveFailedRef = useRef(0);
  const [pointsOpen, setPointsOpen] = useState(false);
  const [topics, setTopics] = useState<Record<string, TopicState>>({});
  // 答えたあとに開く「この問題の説明」（問題の refHeading と同じ見出しの節。2026-11-15「説明→ドリル→説明」）
  const [sectionOpen, setSectionOpen] = useState(false);
  // 読み込みの状態は ref にも持つ（同じ単元を二重に取りに行かない）
  const topicsRef = useRef<Record<string, TopicState>>({});
  const loadTopic = (id: string) => {
    const cur = topicsRef.current[id];
    if (cur !== undefined && cur !== 'error') return;
    if (preloadedTopic && preloadedTopic.id === id) {
      topicsRef.current = { ...topicsRef.current, [id]: preloadedTopic };
      setTopics(topicsRef.current);
      return;
    }
    topicsRef.current = { ...topicsRef.current, [id]: 'loading' };
    setTopics(topicsRef.current);
    void fetchJsonAsset<GrammarTopic>(`/grammar/${id}.json`).then(r => {
      topicsRef.current = { ...topicsRef.current, [id]: r.ok ? r.data : 'error' };
      setTopics(topicsRef.current);
    });
  };
  // 連続正解はこのドリルの回の中で数える（lib/answerStreak。最初の描画で1回だけ数え直す）
  useState(() => { resetAnswerStreak(); return null; });
  const answerLock = useRef(false);
  const nextLock = useRef(false);
  const answeredAt = useRef(0);
  const topRef = useRef<HTMLDivElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const step = queue[idx];
  const drill = step?.drill;
  const added = queue.filter(s => s.role !== 'main').length;
  // 問題ごとに選択肢順をシャッフル。idx/drill が変わるまで（＝解答中は）安定。
  const displayChoices = useMemo(() => shuffleChoices(drill?.choices ?? []), [drill?.id, idx]);
  const answered = selected !== null;
  const isCorrect = answered && drill ? isDrillAnswerCorrect(drill, selected) : false;
  // 間違えたあとに足すもの（手前→再挑戦／手前が無ければ最後にもう一度／なし）
  const followUp = drill && answered && !isCorrect ? planFollowUp(queue, idx, supportBank, reason, stats) : null;
  const support = followUp?.type === 'support' ? followUp.drill : null;
  // 「どこで迷いましたか？」は、手前の問題があるときだけ出す（無い所で押しても何も変わらなかったため）
  const canAskReason = !!drill && answered && !isCorrect && step.role !== 'retry' && added + 2 <= SUPPORT_LIMIT
    && hasSupportCandidate(drill, supportBank, new Set(queue.map(s => s.drill.id)));

  // 答え合わせの先生と自分（単語クイズと同じ設定）
  const [teacherId] = useChatTeacher();
  useToneReady(teacherId);
  const [tone] = usePortraitTone();
  const myStage = useMemo(readMyStage, []);

  // 学習の出来事の記録（分析用）: 問いが切り替わった時刻を記し、回答に応答時間を付ける
  // 二度押しの鍵もここで外す（問題が切り替わって描き直されたあと。早く外すと、同じ押下の2回目で1問飛ぶ）
  useEffect(() => {
    markQuestionShown();
    answerLock.current = false;
    nextLock.current = false;
    if (idx > 0) topRef.current?.scrollIntoView({ block: 'start' });
  }, [idx]);

  // 答えたら、その単元の解説を読んでおく（「説明を見る」を出すかどうかは、節の見出しがあるかで決まる）
  useEffect(() => {
    if (!answered || !drill) return;
    loadTopic(drill.topicId);
    // 答えたときに1回
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answered, drill?.topicId]);

  // 答えたら、答え合わせ（自分の答えの吹き出し）が上に来るまで送る（単語クイズと同じ動き）
  useEffect(() => {
    if (!answered) return;
    const id = window.requestAnimationFrame(() => {
      feedbackRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [answered, idx]);

  // 「まちがい・要望を送る」に、いまの問題を添える（ドリルを抜けたら消す）
  useEffect(() => {
    if (!drill) return;
    setFeedbackContext({ screen: 'grammar-drill', topicId: drill.topicId, drillId: drill.id, level: levelOfSort(drill.sort) });
  }, [drill?.id]);
  useEffect(() => () => clearFeedbackContext(DRILL_CONTEXT_KEYS), []);

  if (!drill) return null;

  const handleSelect = (choice: string) => {
    if (answered || answerLock.current) return;
    answerLock.current = true;
    answeredAt.current = Date.now();
    setSelected(choice);
    const ok = isDrillAnswerCorrect(drill, choice);
    if (step.role === 'main' && ok) setCorrectCount((c) => c + 1);
    if (step.role !== 'main') {
      setSupportAnswered(c => c + 1);
      if (ok) setSupportCorrect(c => c + 1);
    }
    setSavingCount(c => c + 1);
    logEvent({
      area: 'grammar', action: 'answer', targetType: 'drill', targetId: drill.id,
      correct: ok, chosen: choice, format: drill.kind,
      ...(route ? { route } : {}),
      ctx: { topic: drill.topicId, role: step.role, choices: displayChoices },
    });
    // 保存は待たない。1回の回答につき1回だけ呼び、失敗しても自動では送り直さない
    // （途中まで書けていた場合に二重に数えるおそれがあるため）。失敗した数だけ覚えておく
    const save = recordDrillAnswer(drill.id, ok);
    onAnswered?.({ drillId: drill.id, saved: save.then(() => true, () => false) });
    void save
      .catch(() => {
        saveFailedRef.current += 1;
        setSaveFailed(saveFailedRef.current);
        onSaveFailed?.(saveFailedRef.current);
      })
      .finally(() => setSavingCount(c => c - 1));
  };

  const nextQueue = applyFollowUp(queue, idx, followUp);

  const handleNext = () => {
    if (!answered || nextLock.current) return;
    if (Date.now() - answeredAt.current < NEXT_GUARD_MS) return;
    nextLock.current = true;
    if (nextQueue !== queue) setQueue(nextQueue);
    if (idx + 1 >= nextQueue.length) {
      const total = drills.length;
      onComplete({
        total,
        supportAnswered, supportCorrect,
        correct: correctCount,
        masteryPct: total ? Math.round((correctCount / total) * 100) : 0,
        saveFailed: saveFailedRef.current,
      });
      return;
    }
    setIdx((i) => i + 1);
    setSelected(null);
    setReason('auto');
    setPointsOpen(false);
    setSectionOpen(false);
  };

  // 「この単元の基礎を確認する」：解説ページへ移るとドリルが消えるので、その場で単元の「ポイント」を開く
  const togglePoints = () => {
    setPointsOpen(o => !o);
    loadTopic(drill.topicId);
  };
  const topicState = topics[drill.topicId];
  const topicPoints = topicState === undefined || topicState === 'loading' || topicState === 'error' ? topicState : (topicState.keyPoints ?? []);
  // この問題の節（見出しが refHeading と同じもの）。無ければ「説明を見る」は出さない
  const section = typeof topicState === 'object' && drill.refHeading
    ? topicState.sections.find(x => x.heading === drill.refHeading && x.content?.trim()) ?? null
    : null;

  const choices = displayChoices;
  const mainNo = queue.slice(0, idx + 1).filter(s => s.role === 'main').length;
  const percent = Math.round((mainNo / Math.max(1, drills.length)) * 100);
  const hasCue = !!drill.context && drill.context.includes("《");

  return (
    // px-1：吹き出しの行は枠の外へ 3px 広げてある（ChatFeedback）。縦に送れる枠の中で横にはみ出さないための余白
    <div className="flex-1 min-h-0 overflow-y-auto px-1">
      <div ref={topRef} className="scroll-mt-14" />
      {wordLook && step.role !== 'main' && (
        <div className="mb-2 text-center">
          <span className="inline-block text-[11px] font-black px-3 py-1 rounded-full bg-rw-paper border border-rw-ink text-rw-ink">
            {step.role === 'support' ? '一段手前を確認' : step.plain ? '🔁 もう一度（さっき間違えた問題）' : '🔁 元の問題に再挑戦'}
          </span>
        </div>
      )}
      {/* 進捗（単語クイズの見せ方では下に出す） */}
      {!wordLook && <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-black text-rw-ink-soft tracking-wider">
          {step.role === 'main' ? `本問 ${mainNo} / ${drills.length}`
            : step.role === 'support' ? '一段手前を確認' : step.plain ? '間違えた問題をもう一度' : '元の問題に再挑戦'}
        </span>
        <span className="text-[11px] font-black text-rw-ink-soft">本問の正解 {correctCount}</span>
      </div>}

      {step.role !== 'main' && <p className="text-xs text-rw-primary mb-3 leading-relaxed" role="status">
        {step.role === 'support' ? `${skillLabel[drill.kind]}から確かめましょう。ここでの正誤は、原因を考える手がかりです。`
          : step.plain ? 'さっき間違えた問題です。解説を思い出して、もう一度。時間を空けた復習でも確かめます。'
          : '手前の確認を踏まえて、もう一度。時間を空けた復習でも確かめます。'}
      </p>}
      {wordLook ? <HyougenQuestion drill={drill} choices={choices} selected={selected} onSelect={handleSelect} /> : <>
      {/* 設問（例文が長いときだけ内部スクロール） */}
      <div className="bg-rw-paper p-3.5 rounded-2xl border-2 border-rw-ink mb-2.5">
        {drill.context && (
          <>
            <div className="max-h-[26vh] overflow-y-auto">
              <p className="text-rw-ink font-serif text-[15px] leading-relaxed">{renderDrillContext(drill.context, answered)}</p>
            </div>
            {hasCue && answered && (
              <p className="text-[10px] text-rw-ink-soft mt-1 leading-snug">
                <span className="font-black text-rw-primary">赤太字</span>＝問われる語{"　"}
                <span className="font-bold text-rw-accent underline decoration-2 underline-offset-2">下線</span>＝意味を決める手がかり
              </p>
            )}
            <div className="border-b border-rw-rule my-2" />
          </>
        )}
        <p className="text-[15px] font-black text-rw-ink leading-snug">{drill.prompt}</p>
      </div>

      {/* 選択肢 */}
      <div className="grid grid-cols-1 gap-1.5">
        {choices.map((choice) => {
          const chosen = selected === choice;
          const correctChoice = isDrillAnswerCorrect(drill, choice);
          let cls = "bg-rw-paper border-rw-rule text-rw-ink hover:border-rw-accent";
          if (answered) {
            if (correctChoice) cls = "bg-rw-accent border-rw-accent text-rw-paper";
            else if (chosen) cls = "bg-rw-primary border-rw-primary text-rw-paper";
            else cls = "bg-rw-paper border-rw-rule text-rw-ink-soft opacity-60";
          }
          return (
            <button
              key={choice}
              onClick={() => handleSelect(choice)}
              disabled={answered}
              className={`text-left font-bold py-2.5 px-3.5 rounded-xl border-2 transition text-sm leading-snug ${cls}`}
            >
              {choice}
            </button>
          );
        })}
      </div>
      </>}

      {/* 答え合わせ（会話式）。右＝選んだ答え、左＝先生の判定と解説。タップか「つぎへ」で次へ */}
      {answered && (
        // 最低の高さ＝画面の高さ − 上の余白。答え合わせが短くても上端まで上がるように（単語クイズと同じ）
        <div ref={feedbackRef} className="scroll-mt-2 pb-3" style={{ minHeight: 'calc(100dvh - 3rem)' }}>
          <ChatFeedback
            bubbles={drillThread(drill, selected, {
              teacher: teacherId,
              voice: TEACHER_VOICE_ENABLED,
              stage: bondStage(teacherId),
              // 連続正解（もう一度の問題も別に数えるよう、問題の段 step ごと）
              streak: step ? noteAnswer(step, selected !== null && isDrillAnswerCorrect(drill, selected)) : undefined,
            })}
            canAdvance
            onNext={handleNext}
            teacher={TEACHERS[teacherId]}
            teacherSrc={teacherImage(teacherId, tone)}
            teacherSrcFor={(e) => teacherImage(teacherId, tone, e)}
            me={{ stageN: myStage.n, tone, rankLabel: myStage.rank }}
            word={drillFeedbackWord(drill)}
          />

          {/* ここから下は吹き出しの外（吹き出しの領域は全体が「タップで次へ」になるため、押すものは外に置く） */}
          {canAskReason && (
            <fieldset className="mt-4 border-t border-rw-rule pt-3">
              <legend className="text-xs font-bold pt-3 text-rw-ink">どこで迷いましたか？</legend>
              <div className="flex flex-wrap gap-2 mt-2">
                {Object.entries(SUPPORT_REASONS).map(([key, label]) => <button key={key}
                  onClick={() => setReason(key as SupportReason)} aria-pressed={reason === key}
                  className={`text-xs px-3 py-2 rounded-lg border ${reason === key ? 'bg-rw-primary text-rw-paper border-rw-primary' : 'bg-rw-paper text-rw-ink border-rw-rule'}`}>{label}</button>)}
              </div>
              <p className="text-xs mt-3 leading-relaxed text-rw-ink">{support
                ? `${step.role === 'main' ? '本問をすべて解いた後に' : '次に'}、同じ単元の「${skillLabel[support.kind]}」を確認して、この問題に戻ります。原因はまだ決めつけません。`
                : followUp?.type === 'retry'
                  ? 'この種類の手前の問題はありません。この問題は、最後にもう一度出します。'
                  : '対応する下位問題がないため、解説で手順を確認して進みましょう。'}</p>
            </fieldset>
          )}
          {!canAskReason && followUp?.type === 'retry' && (
            <p className="text-xs mt-4 leading-relaxed text-rw-ink">この問題は、最後にもう一度出します。</p>
          )}
          {/* この問題の説明（節）をその場で開く。正解でも不正解でも出す */}
          {section && (
            <div className="mt-3">
              <button type="button" onClick={() => setSectionOpen(o => !o)} aria-expanded={sectionOpen}
                className={`text-xs font-black underline ${isCorrect ? 'text-rw-ink-soft' : 'text-rw-primary'}`}>
                📖 {section.heading.includes('「') ? section.heading : `「${section.heading}」`}の説明を見る {sectionOpen ? '▴' : '▾'}
              </button>
              {sectionOpen && (
                <div className="mt-2 p-4 rounded-2xl border-2 border-rw-ink bg-rw-paper text-rw-ink">
                  <h2 className="text-xs font-black tracking-wider text-rw-primary mb-2">{section.heading}</h2>
                  <MarkdownContent content={section.content} />
                </div>
              )}
            </div>
          )}
          {!isCorrect && !support && !section && (
            <div className="mt-3">
              <button type="button" onClick={togglePoints} aria-expanded={pointsOpen}
                className="text-xs underline text-rw-primary">
                この単元の基礎を確認する {pointsOpen ? '▴' : '▾'}
              </button>
              {pointsOpen && (
                <div
                  className="mt-2 p-4 rounded-2xl border-l-4"
                  style={{ background: "var(--rw-primary-soft)", borderLeftColor: "var(--rw-primary)" }}
                >
                  <h2 className="text-xs font-black tracking-wider text-rw-primary mb-2">ポイント</h2>
                  {topicPoints === undefined || topicPoints === 'loading' ? (
                    <p className="text-sm text-rw-ink-soft">読み込み中...</p>
                  ) : topicPoints === 'error' ? (
                    <p className="text-sm text-rw-ink">読み込めませんでした。もう一度押してください。</p>
                  ) : topicPoints.length === 0 ? (
                    <p className="text-sm text-rw-ink">この単元のポイントはまだありません。</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {topicPoints.map((p, i) => (
                        <li key={i} className="text-sm leading-relaxed text-rw-ink pl-4 relative before:content-['◆'] before:absolute before:left-0 before:text-rw-primary before:text-xs">
                          {p}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
          {step.role === 'support' && isCorrect && <p className="text-xs mt-4 text-rw-ink">この確認問題は解けました。元の問題では、どの手がかりを使うか考えてみましょう。</p>}
          {/* 保存中の表示は高さを取っておく（出たり消えたりで「つぎへ」が上下に動かないように） */}
          <p className="text-[11px] mt-3 min-h-[1rem] text-rw-ink-soft" role="status">{savingCount > 0 ? '記録を保存中…' : ''}</p>
          {saveFailed > 0 && <p role="alert" className="text-xs mt-1 text-rw-primary">{saveFailed}問の記録を保存できませんでした。通信を確認してください。</p>}

          <div className="mt-4 text-center">
            <button
              onClick={handleNext}
              className={`${wordLook ? 'bg-rw-ink py-3' : 'bg-rw-primary py-2.5'} text-rw-paper font-black rounded-full px-8 tracking-widest transition-transform hover:-translate-y-0.5`}
              style={{ boxShadow: `0 4px 0 var(${wordLook ? '--rw-primary' : '--rw-ink'})` }}
            >
              {nextStepLabel(step, nextQueue[idx + 1])}
            </button>
          </div>
        </div>
      )}

      {/* 進み具合（単語クイズと同じ形） */}
      {wordLook && (
        <div className="mt-3 pt-2 border-t border-rw-rule">
          <div className="flex justify-between items-center mb-2 text-sm">
            <span className="font-bold text-rw-ink">{mainNo}/{drills.length}</span>
            <span className="font-medium text-rw-ink-soft">{percent}%</span>
            <span className="text-xs text-rw-ink-soft">スコア: {correctCount}</span>
          </div>
          <div className="w-full rounded-full h-2.5" style={{ background: 'var(--rw-rule)' }}>
            <div className="h-2.5 rounded-full transition-all duration-300 ease-in-out" style={{ width: `${percent}%`, background: 'var(--rw-primary)' }} />
          </div>
        </div>
      )}
    </div>
  );
}
