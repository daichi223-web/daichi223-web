/**
 * 教材の読解テスト（2026-11-02〜、設計 = docs/reading-test.md）。経路 /read/texts/:textId/test。
 * 上に本文（縦書き・傍線と丸数字。閲覧のみ＝タップさせない）、下に問題（「問N」の札＋選択肢）。
 * 選択肢・答え合わせ・背景は単語クイズ（WordQuizContent・ChatFeedback・QuizBackground）にそろえる。
 * 問題は public/reading-tests/<textId>.json があればそれ、無ければ自動（src/lib/kobun/readingTest.ts）。
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { explainUrl } from "@/lib/returnTo";
import type { KobunText, TextAnalysis } from "@/lib/kobun/types";
import type { Word } from "@/types";
import { fetchJsonAsset } from "@/lib/fetchJson";
import {
  READING_GROUPS,
  READING_KIND_LABEL,
  availableGroups,
  buildReadingTest,
  circled,
  parseManualTest,
  formatElapsed,
  isReadingGroupId,
  kobunWordByQid,
  readingThread,
  selectGroup,
  type ManualReadingFile,
  type ReadingQ,
  type ReadingTest as ReadingTestData,
} from "@/lib/kobun/readingTest";
import { ChatFeedback } from "@/components/quiz/ChatFeedback";
import { FaceAvatar } from "@/components/noble/FaceAvatar";
import { QuizBackground } from "@/components/quiz/QuizBackground";
import { answerTone, scrollBehavior } from "@/components/quiz/writingVerdict";
import { QUIZ_BACKGROUND_COLORS, useQuizBackground, useQuizBackgroundColor } from "@/lib/quizBackground";
import { TEACHERS, TEACHER_VOICE_ENABLED, teacherImage, type TeacherId } from "@/lib/teachers";
import { useChatTeacher } from "@/lib/chatTeacher";
import { bondStage, noteBondAnswer } from "@/lib/teacherBond";
import { useToneReady } from "@/lib/teacherToneStore";
import { isReadingTestCleared, isTeacherUnlocked, unlockOnTextClear, workTeacherOf } from "@/lib/workTeachers";
import { ALL_GROUPS, groupsOfRun, readClearedGroups, recordClearedGroups, remainingGroups } from "@/lib/readingClear";
import { noteAnswer, resetAnswerStreak } from "@/lib/answerStreak";
import { EARLIER, readGardenRuns, recordGardenRun } from "@/lib/garden";
import { usePortraitTone } from "@/lib/portraitTone";
import { readMyStage } from "@/lib/myStage";
import { logEvent, markQuestionShown } from "@/lib/learningEvents";

const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"];

/** 答え合わせの吹き出しに渡す語（単語帳の語は単語帳の1行、それ以外は見出しだけの仮の語） */
function feedbackWord(q: ReadingQ): Word {
  const w = q.qid ? kobunWordByQid(q.qid) : undefined;
  return w ?? { qid: `read-${q.no}`, lemma: q.lemma ?? q.target ?? q.spanText, sense: "", meaning_idx: 0, group: 0, examples: [] };
}

/** 縦書きの本文。傍線部は右側に線（border-right）と丸数字。今の問題の傍線部は淡く塗る */
function VerticalBody({ text, questions, current, lead }: { text: KobunText; questions: ReadingQ[]; current: number; lead?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const curNo = questions[current]?.no;

  // 今の問題の傍線部が見えるよう、本文の箱の中だけを横に動かす（ページは動かさない）
  useEffect(() => {
    const box = boxRef.current;
    const el = box?.querySelector(`[data-q="${curNo}"]`) as HTMLElement | null;
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.left >= b.left + 8 && r.right <= b.right - 8) return;
    box.scrollBy({ left: r.left + r.width / 2 - (b.left + b.width / 2), behavior: scrollBehavior() });
  }, [curNo]);

  const bySentence = useMemo(() => {
    const m = new Map<string, ReadingQ[]>();
    for (const q of questions) m.set(q.sentenceId, [...(m.get(q.sentenceId) ?? []), q]);
    for (const arr of m.values()) arr.sort((a, b) => a.span[0] - b.span[0]);
    return m;
  }, [questions]);

  return (
    <div className="bg-rw-paper border-2 border-rw-ink rounded-2xl px-3 pt-2 pb-3 min-w-0 overflow-hidden">
      {lead && <p className="text-[11px] font-bold text-rw-ink-soft mb-1.5 leading-snug">{lead}</p>}
      <div
        ref={boxRef}
        lang="ja"
        aria-label="本文（縦書き）"
        className="font-serif text-rw-ink"
        style={{
          writingMode: "vertical-rl",
          // 縦書きの箱は幅を決めないと本文の長さまで横に伸びてページごとはみ出す。幅を枠に合わせて中だけ横に送る
          width: "100%",
          maxWidth: "100%",
          height: "min(46vh, 340px)",
          overflowX: "auto",
          overflowY: "hidden",
          fontSize: 18,
          lineHeight: 2.1,
          WebkitUserSelect: "none",
          userSelect: "none",
          WebkitTouchCallout: "none",
        } as CSSProperties}
      >
        {text.sentences.map((s) => {
          const qs = bySentence.get(s.id) ?? [];
          const parts: JSX.Element[] = [];
          let at = 0;
          for (const q of qs) {
            const [a, b] = q.span;
            if (a < at) continue; // 重なる傍線は引かない（生成側で重ならないようにしてある）
            if (a > at) parts.push(<Fragment key={`t${at}`}>{s.originalText.slice(at, a)}</Fragment>);
            const cur = q.no === curNo;
            parts.push(
              <Fragment key={`q${q.no}`}>
                <span className="font-sans font-black" style={{ fontSize: "0.72em", color: "var(--rw-primary)" }}>{circled(q.no)}</span>
                <span
                  data-q={q.no}
                  style={{
                    borderRight: "2px solid var(--rw-ink)",
                    paddingRight: 1,
                    background: cur ? "color-mix(in srgb, var(--rw-accent) 28%, transparent)" : undefined,
                    borderRadius: 2,
                  }}
                >
                  {s.originalText.slice(a, b)}
                </span>
              </Fragment>,
            );
            at = b;
          }
          if (at < s.originalText.length) parts.push(<Fragment key={`t${at}`}>{s.originalText.slice(at)}</Fragment>);
          return <span key={s.id}>{parts}</span>;
        })}
      </div>
      <p className="mt-1 text-[10px] text-rw-ink-soft text-right">← 左へスワイプで続きを読む</p>
    </div>
  );
}

export default function ReadingTest() {
  const { textId = "" } = useParams<{ textId: string }>();
  const [text, setText] = useState<KobunText | null>(null);
  const [analysis, setAnalysis] = useState<TextAnalysis | null | undefined>(undefined);
  const [manual, setManual] = useState<ReadingTestData | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!textId) return;
    let alive = true;
    // 問題ファイルは本文を待たずに同時に取り始める（本文が来てから形を確かめる）。
    // 404（問題ファイル無し）は今までどおり manual = null（自動で作る）。
    const manualReq = fetchJsonAsset<ManualReadingFile>(`/reading-tests/${textId}.json`);
    fetchJsonAsset<KobunText>(`/texts-v3/${textId}.json`).then(async (r) => {
      if (!alive) return;
      if (!r.ok) return setLoadError(true);
      setText(r.data);
      const mr = await manualReq;
      if (!alive) return;
      if (!mr.ok || !mr.data || !Array.isArray(mr.data.questions)) return setManual(null);
      const t = parseManualTest(mr.data, r.data);
      setManual(t.questions.length ? t : null);
    });
    fetchJsonAsset<TextAnalysis>(`/analysis/${textId}.json`).then((r) => alive && setAnalysis(r.ok ? r.data : null));
    return () => {
      alive = false;
    };
  }, [textId]);

  const test = useMemo<ReadingTestData | null>(() => {
    if (!text || analysis === undefined || manual === undefined) return null;
    return manual ?? buildReadingTest(text, analysis);
  }, [text, analysis, manual]);
  // 分類（助動詞・助詞｜単語｜訳・読解）。?g= に持つので「もう一度」は同じ分類のまま。?g=all は全部
  const [params, setParams] = useSearchParams();
  const gParam = params.get("g");
  const groups = useMemo(() => (test ? availableGroups(test) : []), [test]);
  const useChooser = groups.length >= 2;
  /** 先生を手に入れるのに要る分類（選ぶ画面が無い教材は空＝全部まとめて1回） */
  const groupIds = useMemo(() => (useChooser ? groups.map((g) => g.group.id) : []), [useChooser, groups]);
  const groupId = useChooser && isReadingGroupId(gParam) ? gParam : null;
  const choosing = useChooser && !groupId && gParam !== "all";
  const groupLabel = groupId ? READING_GROUPS.find((g) => g.id === groupId)?.label : useChooser ? "全部" : undefined;
  const questions = useMemo(() => (test && !choosing ? selectGroup(test, groupId) : []), [test, choosing, groupId]);
  const chooseGroup = (g: string | null) => {
    setParams(g ? { g } : {}, { replace: false });
    window.scrollTo({ top: 0 });
  };

  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [startAt, setStartAt] = useState(0);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const finished = endAt !== null;

  // 始める（読み込めたとき・もう一度）
  // この回で読解の庭の草木が花・満開になったか（garden.ts）
  const [gardenNews, setGardenNews] = useState<"bloom" | "full" | null>(null);
  const start = useCallback(() => {
    setIdx(0);
    setGardenNews(null);
    setNewTeachers([]);
    resetAnswerStreak(); // 連続正解はこの回の中で数える（同じ問題をもう一度解くときも数え直す）
    setAnswers(questions.map(() => null));
    setStartAt(Date.now());
    setEndAt(null);
  }, [questions]);
  useEffect(() => {
    if (!test || !questions.length) return;
    start();
    logEvent({ area: "text", action: "open", targetType: "readtest", targetId: textId, ctx: { source: test.source, n: questions.length, group: groupId ?? "all" } });
  }, [test, questions, start, textId, groupId]);

  // 経過時間
  useEffect(() => {
    if (!startAt || finished) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [startAt, finished]);

  const q = questions[idx];
  const chosen = answers[idx] ?? null;
  useEffect(() => {
    if (q && !finished) markQuestionShown();
  }, [q, finished]);

  // 答え合わせの先生と自分（単語クイズと同じ設定）。教材の先生が決まっていればそちらを優先（workTeachers.ts。2026-11-17）
  const [chosenTeacher] = useChatTeacher();
  const workTeacher = text ? workTeacherOf(textId ?? "", text.source) : null;
  const teacherId = workTeacher ?? chosenTeacher;
  useToneReady(teacherId);
  const [tone] = usePortraitTone();
  const myStage = useMemo(readMyStage, []);
  const [quizBackground] = useQuizBackground();
  const [quizBackgroundColor] = useQuizBackgroundColor();
  const bgColor = QUIZ_BACKGROUND_COLORS[quizBackgroundColor]?.bg ?? "var(--rw-bg)";

  const feedbackRef = useRef<HTMLDivElement>(null);
  // 新しく手に入った先生（一緒に・育って加わる先生もいるので複数。workTeachers.ts の unlockOnTextClear）
  const [newTeachers, setNewTeachers] = useState<TeacherId[]>([]);
  const choose = (i: number) => {
    if (!q || chosen !== null) return;
    noteBondAnswer(teacherId);
    setAnswers((a) => a.map((x, k) => (k === idx ? i : x)));
    logEvent({
      area: "text",
      action: "answer",
      targetType: "readq",
      targetId: `${textId}:${q.srcNo ?? q.no}`,
      correct: i === q.answerIndex,
      chosen: q.choices[i],
      format: q.kind,
      ctx: { tokenIds: q.tokenIds, span: q.span, source: test?.source, group: groupId ?? "all", no: q.no },
    });
    window.setTimeout(() => feedbackRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" }), 60);
  };
  // 番号の丸から好きな問題へ移れる。「つぎへ」はまだ答えていない次の問題へ（後ろに無ければ前に戻って探す）。
  const goTo = (k: number) => {
    if (finished || k === idx) return;
    setIdx(k);
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };
  const isAnswered = (k: number) => answers[k] !== null && answers[k] !== undefined;
  const nextUnanswered = () => {
    for (let d = 1; d < questions.length; d++) {
      const k = (idx + d) % questions.length;
      if (!isAnswered(k)) return k;
    }
    return -1;
  };
  const next = () => {
    const k = nextUnanswered();
    if (k >= 0) {
      setIdx(k);
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
    } else {
      setEndAt(Date.now());
      window.scrollTo({ top: 0 });
      // 教材をクリアすると、その教材の先生が手に入る（2026-11-17 ユーザー指示）。
      // クリア＝その教材の全部の分類をそれぞれ8割以上（2026-11-19 ユーザー指示「教材のクイズを全部解かないと手に入らないようにして」。readingClear.ts）
      const correct = answers.filter((a, k) => a !== null && a === questions[k]?.answerIndex).length;
      const passed = isReadingTestCleared(correct, questions.length);
      // 8割以上を取った分類は、先生のいない教材でも覚える（読解の庭の草木が育つ。2026-11-21 garden.ts）
      const before = readClearedGroups(textId);
      const done = passed ? recordClearedGroups(textId, groupsOfRun(groupId, groupIds)) : before;
      const prevRun = readGardenRuns()[textId];
      const run = recordGardenRun(textId, { groups: groupIds, clearedBefore: before, clearedAfter: done, fullRun: groupId === null, passed });
      setGardenNews(!prevRun?.fullDay && run.fullDay ? "full" : !prevRun?.bloomDay && run.bloomDay && run.bloomDay !== EARLIER ? "bloom" : null);
      if (workTeacher && passed && remainingGroups(groupIds, done).length === 0) {
        const got = unlockOnTextClear(textId ?? "", text?.source);
        if (got.length > 0) setNewTeachers(got);
      }
    }
  };

  const elapsed = (endAt ?? now) - startAt;
  const backTo = `/read/texts/${textId}`;

  if (loadError) {
    return (
      <div className="min-h-dvh bg-rw-bg flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-rw-ink font-bold">教材を読み込めませんでした</p>
        <Link to="/read" className="text-sm text-rw-ink-soft">← 読解トップへ</Link>
      </div>
    );
  }
  if (!text || !test) {
    return (
      <div className="min-h-dvh bg-rw-bg flex items-center justify-center">
        <p className="text-rw-ink-soft">読み込んでいます...</p>
      </div>
    );
  }
  if (choosing) {
    const total = test.questions.length;
    return (
      <div className="min-h-dvh" style={{ background: bgColor }}>
        <QuizBackground pattern={quizBackground} color={quizBackgroundColor} />
        <div className="relative z-[1] max-w-2xl mx-auto">
          <header className="sticky top-0 z-10 bg-rw-paper border-b-2 border-rw-ink px-3 py-2">
            <div className="flex items-center gap-2">
              <Link
                to={backTo}
                aria-label="教材へ戻る"
                className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full border-2 border-rw-ink text-rw-ink font-black hover:bg-rw-bg"
              >
                ✕
              </Link>
              <div className="flex-1 min-w-0 text-center">
                <p className="text-[10px] font-black tracking-widest text-rw-ink-soft">読解テスト</p>
                <h1 className="text-sm font-black text-rw-ink truncate">{test.title ?? text.title}</h1>
              </div>
              <span className="shrink-0 w-9" aria-hidden />
            </div>
          </header>
          <main className="p-3">
            <div
              className="relative rounded-2xl border border-rw-rule p-4 shadow-sm"
              style={{ background: `color-mix(in srgb, color-mix(in srgb, ${bgColor} 65%, var(--rw-paper)) 92%, transparent)` }}
            >
              <p className="text-[15px] font-black text-rw-ink text-center mb-3">どれを解く？</p>
              <div className="space-y-2">
                {groups.map(({ group, count }) => (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => chooseGroup(group.id)}
                    className="w-full text-left p-3 rounded-xl border-2 border-rw-ink bg-rw-paper text-rw-ink flex items-center gap-3 transition-transform hover:-translate-y-0.5"
                    style={{ minHeight: 56, boxShadow: "0 3px 0 var(--rw-primary)" }}
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block font-black">{group.label}</span>
                      <span className="block text-xs font-bold text-rw-ink-soft">{group.note}</span>
                    </span>
                    <span className="shrink-0 font-black tabular-nums">{count}問</span>
                  </button>
                ))}
              </div>
              <div className="mt-4 text-center">
                <button type="button" onClick={() => chooseGroup("all")} className="text-sm font-bold text-rw-ink-soft underline underline-offset-2">
                  全部まとめて解く（{total}問）
                </button>
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }
  if (!questions.length) {
    return (
      <div className="min-h-dvh bg-rw-bg flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-rw-ink font-bold">この教材の読解テストはまだありません</p>
        <Link to={backTo} className="text-sm text-rw-ink-soft">← 教材へ戻る</Link>
      </div>
    );
  }

  const correctCount = answers.filter((a, k) => a !== null && a === questions[k].answerIndex).length;

  return (
    <div className="min-h-dvh" style={{ background: bgColor }}>
      <QuizBackground pattern={quizBackground} color={quizBackgroundColor} />
      <div className="relative z-[1] max-w-2xl mx-auto">
        {/* ヘッダ：× 中断（教材へ戻る）／題名／経過時間 */}
        <header className="sticky top-0 z-10 bg-rw-paper border-b-2 border-rw-ink px-3 py-2">
          <div className="flex items-center gap-2">
            <Link
              to={backTo}
              aria-label="中断して教材へ戻る"
              className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full border-2 border-rw-ink text-rw-ink font-black hover:bg-rw-bg"
            >
              ✕
            </Link>
            <div className="flex-1 min-w-0 text-center">
              <p className="text-[10px] font-black tracking-widest text-rw-ink-soft">読解テスト{groupLabel ? `｜${groupLabel}` : ""}</p>
              <h1 className="text-sm font-black text-rw-ink truncate">{test.title ?? text.title}</h1>
            </div>
            <span className="shrink-0 font-mono font-black text-rw-ink text-sm tabular-nums" aria-label="経過時間">⏱ {formatElapsed(elapsed)}</span>
          </div>
          {/* 問題番号の丸（済み＝accent、今＝枠を太く） */}
          <ol className="flex flex-wrap justify-center gap-1.5 mt-2" aria-label="問題番号">
            {questions.map((x, k) => {
              const done = answers[k] !== null && answers[k] !== undefined;
              const cur = k === idx && !finished;
              return (
                <li key={x.no}>
                  <button
                    type="button"
                    onClick={() => goTo(k)}
                    disabled={finished}
                    aria-current={cur ? "step" : undefined}
                    aria-label={`問${x.no}へ${done ? "（解答済み）" : ""}`}
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-xs font-black transition-transform ${
                      cur ? "border-[3px] border-rw-ink" : done ? "border-2 border-rw-accent" : "border-2 border-rw-rule"
                    } ${finished ? "cursor-default" : "hover:-translate-y-0.5"}`}
                    style={{
                      background: done ? "var(--rw-accent)" : "var(--rw-paper)",
                      color: done ? "var(--rw-paper)" : "var(--rw-ink)",
                    }}
                  >
                    {x.no}
                  </button>
                </li>
              );
            })}
          </ol>
        </header>

        <main className="p-3 space-y-3">
          <VerticalBody text={text} questions={questions} current={finished ? -1 : idx} lead={test.lead} />

          {!finished && q && (
            // 問題は単語クイズと同じ下敷きに載せる
            <div
              className="relative rounded-2xl border border-rw-rule p-3 shadow-sm"
              style={{ background: `color-mix(in srgb, color-mix(in srgb, ${bgColor} 65%, var(--rw-paper)) 92%, transparent)` }}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-black rounded-md px-2 py-0.5 bg-rw-ink text-rw-paper">問{q.no}</span>
                <span className="text-xs font-black rounded-md px-2 py-0.5 border border-rw-ink text-rw-ink">{READING_KIND_LABEL[q.kind]}</span>
              </div>
              <p className="text-[15px] font-bold text-rw-ink leading-relaxed mb-3">{q.prompt}</p>

              <div className="space-y-2">
                {q.choices.map((c, i) => {
                  const answered = chosen !== null;
                  const isCorrect = i === q.answerIndex;
                  const isWrongPick = answered && i === chosen && !isCorrect;
                  let cls = "w-full text-left p-3 rounded-xl border-2 transition font-medium flex items-center";
                  let labelBg = "bg-rw-bg text-rw-ink-soft";
                  let toneStyle: CSSProperties | undefined;
                  let label = OPTION_LABELS[i];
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
                      cls += " bg-rw-paper border-rw-rule text-rw-ink-soft";
                    }
                  } else {
                    cls += " bg-rw-paper border-rw-rule text-rw-ink hover:border-rw-ink-soft";
                  }
                  return (
                    <button key={`${q.no}-${i}`} onClick={() => choose(i)} className={cls} style={{ minHeight: 44, ...toneStyle }}>
                      <span className={`inline-flex items-center justify-center w-7 h-7 mr-3 rounded-full font-black text-sm flex-shrink-0 ${labelBg}`}>{label}</span>
                      <span className="flex-1">{c}</span>
                    </button>
                  );
                })}
              </div>

              {chosen !== null && (
                <div ref={feedbackRef} className="scroll-mb-4">
                  <ChatFeedback
                    bubbles={readingThread(q, chosen, { teacher: teacherId, voice: TEACHER_VOICE_ENABLED, stage: bondStage(teacherId), streak: noteAnswer(q, chosen === q.answerIndex) })}
                    canAdvance
                    onNext={next}
                    teacher={TEACHERS[teacherId]}
                    teacherSrc={teacherImage(teacherId, tone)}
                    teacherSrcFor={(e) => teacherImage(teacherId, tone, e)}
                    me={{ stageN: myStage.n, tone, rankLabel: myStage.rank }}
                    word={feedbackWord(q)}
                  />
                  <div className="mt-6 text-center">
                    <button
                      onClick={next}
                      className="bg-rw-ink text-rw-paper font-black rounded-full px-8 py-3 tracking-widest transition-transform hover:-translate-y-0.5"
                      style={{ boxShadow: "0 4px 0 var(--rw-primary)" }}
                    >
                      {nextUnanswered() >= 0 ? "つぎへ →" : "結果を見る →"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {finished && (
            <div
              className="relative rounded-2xl border border-rw-rule p-4 shadow-sm"
              style={{ background: `color-mix(in srgb, color-mix(in srgb, ${bgColor} 65%, var(--rw-paper)) 92%, transparent)` }}
            >
              <p className="text-xs font-black tracking-widest text-rw-ink-soft text-center">結果</p>
              <p className="text-center text-rw-ink mt-1">
                <span className="text-4xl font-black">{correctCount}</span>
                <span className="text-lg font-black"> / {questions.length} 問正解</span>
              </p>
              <p className="text-center text-sm font-bold text-rw-ink-soft mt-1">かかった時間 {formatElapsed(elapsed)}</p>
              {newTeachers.length > 0 && (
                <div className="mt-4 flex items-center gap-3 rounded-xl border-2 p-3" style={{ borderColor: "var(--rw-primary)", background: "var(--rw-primary-soft)" }}>
                  <span className="flex -space-x-3 shrink-0">
                    {newTeachers.map((id) => <FaceAvatar key={id} src={teacherImage(id, tone)} size={48} alt="" />)}
                  </span>
                  <p className="flex-1 text-sm text-rw-ink">
                    {newTeachers.map((id, k) => (
                      <span key={id}>{k > 0 && "と"}<b>{TEACHERS[id].name}</b></span>
                    ))}が先生に加わりました。
                    <span className="block text-xs text-rw-ink-soft mt-0.5">テーマの「先生」の「もっと」から選べます。</span>
                  </p>
                </div>
              )}
              {gardenNews && (
                <Link
                  to="/garden"
                  className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-rw-rule bg-rw-paper px-3 py-2.5 text-sm font-bold text-rw-ink no-underline"
                >
                  <span>
                    {gardenNews === "full" ? "読解の庭で、この教材の草木が満開になりました。" : "読解の庭で、この教材の花が咲きました。院が1か所よみがえります。"}
                  </span>
                  <span className="shrink-0 text-xs text-rw-ink-soft">庭を見る →</span>
                </Link>
              )}
              {newTeachers.length === 0 && workTeacher && !isTeacherUnlocked(workTeacher) && (() => {
                const remain = remainingGroups(groupIds, readClearedGroups(textId)).filter((id) => id !== ALL_GROUPS);
                const names = remain.map((id) => `「${READING_GROUPS.find((g) => g.id === id)?.label ?? id}」`).join("");
                return (
                  <p className="mt-3 text-center text-xs font-bold text-rw-ink-soft">
                    {names
                      ? <>あと{names}を8割以上で解くと、{TEACHERS[workTeacher].name}が先生に加わります。</>
                      : <>この教材の問題を全部、8割以上で解くと、{TEACHERS[workTeacher].name}が先生に加わります。</>}
                  </p>
                );
              })()}

              {correctCount < questions.length && (
                <div className="mt-4">
                  <p className="text-xs font-black text-rw-ink mb-1.5">間違えた問題</p>
                  <ul className="space-y-1.5">
                    {questions.map((x, k) =>
                      answers[k] === x.answerIndex ? null : (
                        <li key={x.no} className="bg-rw-paper border border-rw-rule rounded-xl px-3 py-2 text-sm text-rw-ink">
                          <p>
                            <span className="font-black mr-1">問{x.no}</span>
                            <span className="text-rw-ink-soft mr-1">{READING_KIND_LABEL[x.kind]}</span>
                            <span className="font-serif font-bold">「{x.spanText}」</span>
                          </p>
                          <p className="mt-0.5">
                            正解：<b>{x.choices[x.answerIndex]}</b>
                            {answers[k] !== null && answers[k] !== undefined && <span className="text-rw-ink-soft">（あなた：{x.choices[answers[k]!]}）</span>}
                          </p>
                          {(x.lemma || x.grammarRefId) && (
                            <p className="mt-0.5 font-bold" style={{ color: "var(--rw-primary)" }}>
                              {x.lemma ? (
                                <Link to={`/word/${encodeURIComponent(x.lemma)}`}>→ 単語カード「{x.lemma}」</Link>
                              ) : (
                                <Link to={explainUrl(x.grammarRefId!, textId ? `/read/texts/${textId}` : null)}>→ 文法解説</Link>
                              )}
                            </p>
                          )}
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2 justify-center">
                <button
                  onClick={() => {
                    start();
                    window.scrollTo({ top: 0 });
                  }}
                  className="bg-rw-ink text-rw-paper font-black rounded-full px-6 py-3 tracking-widest"
                  style={{ boxShadow: "0 4px 0 var(--rw-primary)" }}
                >
                  もう一度
                </button>
                {useChooser && (
                  <button
                    type="button"
                    onClick={() => chooseGroup(null)}
                    className="rounded-full font-black px-6 py-3 bg-rw-paper border-2 border-rw-ink text-rw-ink"
                  >
                    ほかの分類へ
                  </button>
                )}
                <Link to={backTo} className="rounded-full font-black px-6 py-3 bg-rw-paper border-2 border-rw-ink text-rw-ink">
                  教材へ戻る
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
