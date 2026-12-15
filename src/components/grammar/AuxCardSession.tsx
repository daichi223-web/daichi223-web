/**
 * 助動詞の意味のカードの回（2026-12-14。文法道場 段階1 W3。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 3.4・3.5）。
 * 1問ずつ：本文（教材の1文と前後の文／ドリルの例文）→ 問い → 選択肢 → 答え合わせ（ChatFeedback・意味の吹き出し・接続と活用）→ つぎへ。
 * 意味の吹き出し（AuxMeaningGroups。2026-12-15 K1）は意味の全体を並べ、「この文」「あなたの答え」だけ開く。押すと開くトグルがあるので、
 * 答え合わせを押して次へ進む仕組み（ChatFeedback の canAdvance）は使わない。進むのは下の「つぎへ」だけ。
 * 見た目は今の道場のドリルと単語クイズの形にそろえ、正誤の色は --rw-ok・--rw-ng を使う。
 *
 * 記録（auxAnswerRecord）：
 * - 鍵ごとに srs_state・word_stats へ書く（recordDrillAnswer(鍵, 正誤)）。その回でその鍵の最初の答えだけ（8節 J3）
 * - カードの中でドリルを出したときも、ドリルの id の箱と正誤は動かさない
 * - learning_events に1問1行（target_type `aux-meaning`）。問いが出るたびに markQuestionShown
 * - まちがい・要望の送信の文脈（setFeedbackContext）に screen `grammar-card`・qid（鍵）・textId・drillId・topicId。抜けるときに消す
 * 書き込みの失敗は DrillSession と同じ扱い（待たない・送り直さない・失敗した数を onSaveFailed で知らせる）。
 * 失敗した答えの鍵も onSaveFailed の2つ目で知らせる。結果画面はその鍵を「進んだ意味」に数えない（savedGrowthOfAux。F1 R1-3）。
 * 1問に答えた時点で onAnswered を1回呼ぶ（書いた鍵と保存の成否。2026-12-14 F2 追加。問題の画面が次の回の組み方に使う）。
 */
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Word } from "@/types";
import { auxCardThread, type AuxCardQuestion } from "@/lib/kobun/auxCard";
import { auxExplainParts } from "@/lib/kobun/auxExplainGroups";
import {
  auxAnswerRecord,
  growthOfAux,
  localDateStamp,
  TODAY_GRAMMAR_TEXT as T,
  type AuxCardAnswer,
  type AuxGrowthRow,
  type AuxRoute,
  type AuxSrsLike,
  type TodayDone,
} from "@/lib/kobun/todayGrammar";
import { recordDrillAnswer } from "@/lib/kobun/dojoData";
import { reviewTransition } from "@/lib/srsEngine";
import { logEvent, markQuestionShown } from "@/lib/learningEvents";
import { setFeedbackContext, clearFeedbackContext } from "@/lib/feedback";
import { ChatFeedback } from "@/components/quiz/ChatFeedback";
import { answerTone, scrollBehavior } from "@/components/quiz/writingVerdict";
import { TEACHERS, TEACHER_VOICE_ENABLED, teacherImage } from "@/lib/teachers";
import { useChatTeacher } from "@/lib/chatTeacher";
import { bondStage } from "@/lib/teacherBond";
import { useToneReady } from "@/lib/teacherToneStore";
import { usePortraitTone } from "@/lib/portraitTone";
import { readMyStage } from "@/lib/myStage";
import { noteAnswer, resetAnswerStreak } from "@/lib/answerStreak";
import { renderDrillContext } from "./drillContext";
import { InfoRow, SentenceCard } from "./AuxCardParts";
import { AuxMeaningGroups } from "./AuxMeaningGroups";

export type { AuxCardAnswer } from "@/lib/kobun/todayGrammar";

/**
 * 結果画面の「進んだ意味」（growthOfAux）から、保存に失敗した鍵を外したもの（F1 R1-3）。
 * 手元の計算だけで DB が動いていない鍵を「一段上へ」と並べ、同じ画面の「保存できませんでした」と食い違わないように。
 */
export function savedGrowthOfAux(
  answers: readonly Pick<AuxCardAnswer, "keys" | "partOk" | "first">[],
  srs: Readonly<Record<string, AuxSrsLike>>,
  failedKeys: ReadonlySet<string>,
  now: Date = new Date(),
): AuxGrowthRow[] {
  return growthOfAux(answers, srs, now).filter((r) => !failedKeys.has(r.key));
}

/**
 * 今日の分を終えた印（todayDone）に入れた「一段上がった意味の数」から、あとで保存の失敗が分かった n 個を引く（F1 R1-3）。
 * 保存は待たないので、失敗は結果画面のあとに届くことがある。印が今日のものでなければ変えない。0 より下げない。
 */
export function withdrawPromoted(prev: TodayDone | null, n: number, now: Date = new Date()): TodayDone | null {
  if (!prev || n <= 0 || prev.date !== localDateStamp(now)) return prev;
  return { ...prev, promoted: Math.max(0, prev.promoted - n) };
}

/** カードが登録するまちがい・要望の文脈の鍵（抜けるときにまとめて消す） */
const CARD_CONTEXT_KEYS = ["screen", "qid", "textId", "drillId", "topicId"] as const;

const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"];
/** 答えた直後の押し間違いで次へ進まないための待ち時間（DrillSession と同じ） */
const NEXT_GUARD_MS = 350;

/**
 * 1問に答えた知らせ（AuxCardSession の onAnswered。2026-12-14 F2 追加）。
 * keys＝この答えで記録を書いた鍵（同じ回で同じ鍵の2回目は書かないので空のこともある）。saved＝その保存の成否（reject しない）。
 * saved は、全部の鍵の word_stats と srs_state の書き込みが成功したときだけ true、1つでも失敗したら false
 * （onSaveFailed・「保存できませんでした」と同じ決め方。6回目の確認 ①）
 */
export interface AuxCardAnswered {
  questionId: string;
  keys: string[];
  saved: Promise<boolean>;
}

export interface AuxCardSessionProps {
  questions: AuxCardQuestion[];
  route: AuxRoute;
  /** 答える前の箱（鍵ごと。記録の ctx.box に使う） */
  boxes: Record<string, number>;
  /** 答える前の srs_state（鍵ごと。同じ回の2問目以降の ctx.box を手元で進めるのに使う） */
  srs: Record<string, AuxSrsLike>;
  onComplete: (answers: AuxCardAnswer[]) => void;
  /** 記録の保存に失敗するたびに、失敗した合計（問題の数）と、失敗した答えの鍵（この回の合計）を知らせる */
  onSaveFailed?: (n: number, keys: string[]) => void;
  /** 直前のドリルの段から連続正解を数え続ける（省くと、この回の最初で数え直す） */
  continueStreak?: boolean;
  /** 1問に答えた時点で1回だけ呼ぶ（2026-12-14 F2 追加）。省いたときは今までと同じ */
  onAnswered?: (a: AuxCardAnswered) => void;
}

/** ChatFeedback の見出し（「〇〇」の意味）に使う仮の語。qid は記録には使わない（ChatFeedback は qid を読まない） */
function cardWord(key: string, lemma: string): Word {
  return { qid: key, lemma, sense: "", meaning_idx: 0, group: 0, examples: [] };
}

export function AuxCardSession({ questions, route, boxes, srs, onComplete, onSaveFailed, continueStreak, onAnswered }: AuxCardSessionProps) {
  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [savingCount, setSavingCount] = useState(0);
  const [saveFailed, setSaveFailed] = useState(0);
  const saveFailedRef = useRef(0);
  const failedKeysRef = useRef<Set<string>>(new Set());
  const answersRef = useRef<AuxCardAnswer[]>([]);
  // この回で答えた鍵（2回目は箱と正誤を進めない）と、手元で進めた srs_state（ctx.box 用）
  const answeredKeys = useRef<Set<string>>(new Set());
  const localSrs = useRef<Record<string, AuxSrsLike | null>>({});
  const answerLock = useRef(false);
  const nextLock = useRef(false);
  const answeredAt = useRef(0);
  const topRef = useRef<HTMLDivElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);

  // 連続正解はこの回の中で数える（直前のドリルから続けるときは数え直さない）
  useState(() => {
    if (!continueStreak) resetAnswerStreak();
    return null;
  });

  const [teacherId] = useChatTeacher();
  useToneReady(teacherId);
  const [tone] = usePortraitTone();
  const myStage = useMemo(readMyStage, []);
  const teacher = TEACHERS[teacherId];

  const q = questions[idx];

  // 問いが切り替わった時刻を記す（応答時間）。二度押しの鍵もここで外す
  useEffect(() => {
    markQuestionShown();
    answerLock.current = false;
    nextLock.current = false;
    if (idx > 0) topRef.current?.scrollIntoView({ block: "start" });
  }, [idx]);

  // 「まちがい・要望を送る」に、いまの問題を添える（カードを抜けたら消す）
  useEffect(() => {
    if (!q) return;
    clearFeedbackContext(CARD_CONTEXT_KEYS);
    setFeedbackContext({
      screen: "grammar-card",
      qid: q.parts[0]?.key ?? "",
      topicId: q.topicId,
      ...(q.sentence ? { textId: q.sentence.textId } : {}),
      ...(q.drill ? { drillId: q.drill.id } : {}),
    });
  }, [q]);
  useEffect(() => () => clearFeedbackContext(CARD_CONTEXT_KEYS), []);

  // 答えたら、答え合わせが上に来るまで送る（単語クイズと同じ動き）
  useEffect(() => {
    if (chosen === null) return;
    const id = window.requestAnimationFrame(() => {
      feedbackRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    });
    return () => window.cancelAnimationFrame(id);
  }, [chosen, idx]);

  if (!q) return null;
  const answered = chosen !== null;

  const boxBefore = (key: string): number | null => {
    if (key in localSrs.current) return localSrs.current[key]?.box ?? null;
    return boxes[key] ?? srs[key]?.box ?? null;
  };

  const handleSelect = (i: number) => {
    if (answered || answerLock.current) return;
    answerLock.current = true;
    answeredAt.current = Date.now();
    setChosen(i);
    const firstKey = q.parts[0]?.key ?? "";
    const rec = auxAnswerRecord(q, i, { route, answeredKeys: answeredKeys.current, boxBefore: boxBefore(firstKey) });
    answersRef.current = [...answersRef.current, rec.answer];
    if (rec.answer.ok) setCorrectCount((c) => c + 1);
    logEvent(rec.event);
    // 手元の srs_state を進める（同じ回の2問目以降の ctx.box のため）。記録の書き込みとは別
    const now = new Date();
    for (const w of rec.writes) {
      const cur = w.qid in localSrs.current ? localSrs.current[w.qid] : (srs[w.qid] ?? null);
      const t = reviewTransition(cur ? { box: cur.box, next_review: cur.next_review, last_review: cur.last_review } : null, w.ok, now);
      localSrs.current[w.qid] = { box: t.box, next_review: t.next_review, last_review: now.toISOString() };
    }
    for (const k of rec.answer.keys) answeredKeys.current.add(k);
    if (rec.writes.length === 0) {
      onAnswered?.({ questionId: q.id, keys: [], saved: Promise.resolve(true) });
      return;
    }
    // 保存は待たない。1回の回答につき1回だけ呼び、失敗しても自動では送り直さない（DrillSession と同じ）
    setSavingCount((c) => c + 1);
    const save = Promise.all(rec.writes.map((w) => recordDrillAnswer(w.qid, w.ok)));
    onAnswered?.({ questionId: q.id, keys: rec.writes.map((w) => w.qid), saved: save.then(() => true, () => false) });
    void save
      .catch(() => {
        saveFailedRef.current += 1;
        // どの書き込みが失敗したかは分けないので、この答えで書いた鍵を全部「失敗」とする（F1 R1-3）
        for (const w of rec.writes) failedKeysRef.current.add(w.qid);
        setSaveFailed(saveFailedRef.current);
        onSaveFailed?.(saveFailedRef.current, [...failedKeysRef.current]);
      })
      .finally(() => setSavingCount((c) => c - 1));
  };

  const handleNext = () => {
    if (!answered || nextLock.current) return;
    if (Date.now() - answeredAt.current < NEXT_GUARD_MS) return;
    nextLock.current = true;
    if (idx + 1 >= questions.length) {
      onComplete(answersRef.current);
      return;
    }
    setIdx((n) => n + 1);
    setChosen(null);
  };

  const groups = answered
    ? auxCardThread(q, chosen, {
        teacher: teacherId,
        voice: TEACHER_VOICE_ENABLED,
        stage: bondStage(teacherId),
        streak: noteAnswer(q, chosen === q.answerIndex),
      })
    : [];
  // 意味の吹き出し（auxCardThread と同じ語の並び。組み合わせの問題は語ごと）
  const explain = answered ? auxExplainParts(q, chosen) : [];
  const hasCue =!!q.drill?.context && q.drill.context.includes("《");

  return (
    // px-1：吹き出しの行は枠の外へ 3px 広げてある（ChatFeedback）。横にはみ出さないための余白（DrillSession と同じ）
    <div className="flex-1 min-h-0 overflow-y-auto px-1">
      <div ref={topRef} className="scroll-mt-14" />
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-black text-rw-ink-soft tracking-wider">{T.counter(idx + 1, questions.length)}</span>
        <span className="text-[11px] font-black text-rw-ink-soft">{T.correctCount(correctCount)}</span>
      </div>

      {/* 本文：教材の1文と前後の文、またはドリルの例文 */}
      {q.sentence ? (
        <div className="mb-2.5">
          <SentenceCard sentence={q.sentence} />
        </div>
      ) : null}
      <div className="bg-rw-paper p-3.5 rounded-2xl border-2 border-rw-ink mb-2.5">
        {!q.sentence && q.drill?.context && (
          <>
            <div className="max-h-[26vh] overflow-y-auto">
              <p className="text-rw-ink font-serif text-[15px] leading-relaxed">{renderDrillContext(q.drill.context, answered)}</p>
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
        <p className="text-[15px] font-black text-rw-ink leading-snug">{q.prompt}</p>
      </div>

      {/* 選択肢（正誤の色は --rw-ok・--rw-ng。単語クイズと同じ answerTone） */}
      <div className="space-y-1.5">
        {q.choices.map((c, i) => {
          const isCorrect = i === q.answerIndex;
          const isWrongPick = answered && i === chosen && !isCorrect;
          let cls = "w-full text-left py-2.5 px-3 rounded-xl border-2 transition font-bold text-sm leading-snug flex items-center";
          let labelBg = "bg-rw-bg text-rw-ink-soft";
          let toneStyle: CSSProperties | undefined;
          let label = OPTION_LABELS[i] ?? String(i + 1);
          if (answered) {
            cls += " pointer-events-none";
            if (isCorrect) {
              cls += " text-rw-ink font-black";
              labelBg = "bg-rw-paper text-rw-ink";
              toneStyle = answerTone("var(--rw-ok)");
              label = "○";
            } else if (isWrongPick) {
              cls += " text-rw-ink font-black";
              labelBg = "bg-rw-paper text-rw-ink";
              toneStyle = answerTone("var(--rw-ng)");
              label = "×";
            } else {
              cls += " bg-rw-paper border-rw-rule text-rw-ink-soft opacity-60";
            }
          } else {
            cls += " bg-rw-paper border-rw-rule text-rw-ink hover:border-rw-ink-soft";
          }
          return (
            <button key={`${q.id}-${i}`} type="button" onClick={() => handleSelect(i)} disabled={answered} className={cls} style={{ minHeight: 44, ...toneStyle }}>
              <span className={`inline-flex items-center justify-center w-7 h-7 mr-3 rounded-full font-black text-sm flex-shrink-0 ${labelBg}`}>{label}</span>
              <span className="flex-1">{c}</span>
            </button>
          );
        })}
      </div>

      {/* 答え合わせ。判定と解説（ChatFeedback）→ 語ごとの意味の吹き出し（AuxMeaningGroups）→ 接続・活用。
          意味の吹き出しに押すと開くトグルがあるので、タップで次へ進む仕組み（canAdvance）は使わず、下の「つぎへ」で進む */}
      {answered && (
        <div ref={feedbackRef} className="scroll-mt-2 pb-3" style={{ minHeight: "calc(100dvh - 3rem)" }}>
          {groups.map((g, k) => (
            <Fragment key={`${q.id}-${k}`}>
              {g.bubbles.length > 0 && (
                <ChatFeedback
                  bubbles={g.bubbles}
                  canAdvance={false}
                  onNext={handleNext}
                  teacher={teacher}
                  teacherSrc={teacherImage(teacherId, tone)}
                  teacherSrcFor={(e) => teacherImage(teacherId, tone, e)}
                  me={{ stageN: myStage.n, tone, rankLabel: myStage.rank }}
                  word={cardWord(g.key, g.lemma)}
                />
              )}
              {/* 組み合わせの問題の2語目からは判定の吹き出しが無いので、ChatFeedback と同じ区切りの線だけ引く */}
              {g.bubbles.length === 0 && k > 0 && <div className="mt-4 border-t border-rw-rule" />}
              {explain[k] && explain[k].key === g.key && (
                // key に問題と答えを入れ、問題が変わったら開き方を最初に戻す
                <AuxMeaningGroups
                  key={`${q.id}-${chosen}-${k}`}
                  balloons={explain[k].balloons}
                  teacher={teacher}
                  teacherSrc={teacherImage(teacherId, tone)}
                />
              )}
              {g.info && (
                <div className="mt-2.5">
                  <InfoRow text={g.info} teacher={teacher} teacherSrc={teacherImage(teacherId, tone)} />
                </div>
              )}
            </Fragment>
          ))}
          {/* 保存中の表示は高さを取っておく（DrillSession と同じ） */}
          <p className="text-[11px] mt-3 min-h-[1rem] text-rw-ink-soft" role="status">
            {savingCount > 0 ? T.saving : ""}
          </p>
          {saveFailed > 0 && (
            <p role="alert" className="text-xs mt-1 text-rw-primary">
              {T.saveFailedLive(saveFailed)}
            </p>
          )}
          {/* 「つぎへ」は意味の吹き出しのトグルから離して置く（押し間違いで次へ進まないように。2026-12-15 K1） */}
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={handleNext}
              className="bg-rw-primary text-rw-paper font-black rounded-full px-8 py-2.5 tracking-widest transition-transform hover:-translate-y-0.5"
              style={{ boxShadow: "0 4px 0 var(--rw-ink)" }}
            >
              {idx + 1 < questions.length ? T.next : T.finish}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
