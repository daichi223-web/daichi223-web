/**
 * 文法道場の問題の画面（入口。/read/grammar）。
 * 2026-12-14 段階1 W3 で「今日の文法」（/read/grammar/today）として作り、同日 入口の改訂 S2 の X2 で入口にした
 * （設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S2_sugu-mondai-sekkei.md 3.1〜3.9・5.2）。
 *
 * - 開くとすぐ、端末に覚えた範囲（readDojoRange。初めては全部）で1回分（8問）を組み、1問目を出す。
 *   ドリルの段（DrillSession）→ 助動詞の意味のカードの段（AuxCardSession）→ 結果、と進む。
 * - 上の帯は2行だけ：1行目「← ホーム」「⚔️ 文法道場」「≡ 一覧」、2行目「範囲 〇〇 ▾」「いま：〈単元〉 n/m」（範囲を終えたら
 *   「✓ ひととおり済み」）と、期日の来た復習の数の札「🔁 N」（範囲の外も合わせた数。0 なら出さない）。
 *   形式・問題数の欄は置かない（単語の設定欄が問題を押し下げている点を繰り返さない）。
 * - 「範囲 〇〇 ▾」で範囲のシート（DojoRangeSheet）を開く。選ぶと端末に覚え（writeDojoRange）、確かめの箱を出さずに
 *   すぐその範囲の1回分に組み直す（答えた分の記録は1問ごとに送ってあるので残る）。
 * - 読み込みの間も上の帯と問題の枠を先に出す。範囲の名前は端末の値と同梱の単元の索引から作るので通信が要らない。
 * - 学習の記録・目録が読めなくても問題は出る（todayGrammarData.ts。記録なしとして、目録が無ければドリルだけ）。
 *   ドリルが読めないときだけ「読み込めませんでした／もう一度」。
 * - 入ってくる範囲：?text=<教材ID>（出せる教材なら範囲をその教材にして覚える。出せなければ範囲は変えずに「出せる問題が
 *   ありませんでした」）と、state.range（DojoRange。一覧などの画面から範囲を決めて来るとき）。どちらも使ったら URL から消す（replace）。
 *   /read/grammar/today（古いリンク）は /read/grammar へ replace で移す（?text= は持っていく）。
 * - 回の途中で画面を離れて戻ったときは、新しい回を組む（途中の回は持たない。答えた問題には記録があるので続きから出る）。
 * 今日の文法は到達度（grammar_topic_progress）に書かない（S1 8節 J4）。1問ごとの記録は各段の部品が送る。
 * - 変更の案内（2026-12-15。lib/changeNotices.ts の screen "grammar-quiz"）：入口が変わる前から道場を使っていた端末にだけ、
 *   画面の下に先生の吹き出しを重ねて1回出す。「わかった」か、1問目に答えたら見たことにして消す（記録 logEvent には送らない）。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { DrillSession, type DrillAnswered, type DrillResult } from "@/components/grammar/DrillSession";
import { AuxCardSession, savedGrowthOfAux, withdrawPromoted, type AuxCardAnswered } from "@/components/grammar/AuxCardSession";
import { DojoRangeSheet, sameDojoRange, titleOfTopic, categoryOfTopic, type SheetTab } from "@/components/grammar/DojoRangeSheet";
import {
  advancedRows,
  auxGrowthCounts,
  auxGrowthLine,
  mergeTodayDone,
  TODAY_GRAMMAR_SIZE,
  TODAY_GRAMMAR_TEXT as T,
  type AuxCardAnswer,
  type TodayGrammarRangePlan,
} from "@/lib/kobun/todayGrammar";
import {
  buildDojoRangeSession,
  loadAuxManifest,
  loadTodayGrammarPlan,
  readTodayDone,
  TextScopeUnavailableError,
  writeTodayDone,
  type TodaySession,
} from "@/lib/kobun/todayGrammarData";
import {
  DOJO_LIST_PATH,
  DOJO_QUIZ_PATH,
  DOJO_RANGE_DEFAULT,
  DOJO_RANGE_TOPICS,
  dojoRangeCtx,
  fieldBlocks,
  nextDojoRange,
  parseDojoRange,
  rangeLabel,
  type DojoRange,
} from "@/lib/kobun/dojoRange";
import { readDojoRange, writeDojoRange } from "@/lib/kobun/dojoLocal";
import { auxKeyInfo } from "@/lib/kobun/auxKeys";
import { topicMetaFromIndex } from "@/lib/kobun/grammarTopicMeta";
import { logEvent } from "@/lib/learningEvents";
import { resetAnswerStreak } from "@/lib/answerStreak";
import { QuizBackground } from "@/components/quiz/QuizBackground";
import { QUIZ_BACKGROUND_COLORS, useQuizBackground, useQuizBackgroundColor } from "@/lib/quizBackground";
import { ChangeNotice, useChangeNotice } from "@/components/ChangeNotice";

export type Phase = "loading" | "error" | "empty" | "drill" | "card" | "done";

const APP_HOME = "/";
const REVIEW_PATH = "/read/grammar/review";
/** 一覧へ行くときの印（一覧の「▶ 問題を解く」が navigate(-1) で戻る。設計 3.2） */
const FROM_QUIZ = { from: "quiz" } as const;
/** 回の終わりに範囲の進みを取り直すのを待つ上限（届かなければ回の始めの計画でボタンを決める） */
const RESULT_WAIT_MS = 4000;
// 結果画面のボタン（単語の結果画面と同じ組み：主＝墨、副＝白地）
const MAIN_BUTTON = "block w-full text-center font-black py-3.5 px-4 rounded-full bg-rw-ink text-rw-paper transition-transform active:scale-95 tracking-wider";
const SUB_BUTTON = "block w-full text-center font-bold py-3.5 px-4 rounded-full bg-rw-paper text-rw-ink border-2 border-rw-rule hover:bg-rw-primary-soft transition-colors";
const TEXT_ID_RE = /^[\w-]+$/;

// ---------------------------------------------------------------------------
// 純関数（画面から切り出した決め方。src/tests/dojoQuizView.test.ts）

/** 入ってきた範囲（?text= が先。無ければ state.range）。tentative＝出せると分かるまで端末に書かない（?text= の教材） */
export function incomingRange(search: string, state: unknown): { range: DojoRange; tentative: boolean } | null {
  const textId = new URLSearchParams(search).get("text");
  if (textId && TEXT_ID_RE.test(textId)) return { range: { kind: "text", textId }, tentative: true };
  const raw = state && typeof state === "object" ? (state as { range?: unknown }).range : undefined;
  const r = raw === undefined ? null : parseDojoRange(raw);
  return r ? { range: r, tentative: false } : null;
}

/**
 * 範囲のボタンの表示名。届く前（topics が無い）と後で同じ字になるよう、分野は並び順の文法の単元の区切りと、
 * 問題のある単元の区切りのどちらかと同じなら分野名にする。教材は「教材：題名」（題名が分かるまでは「教材」）。
 */
export function rangeButtonLabel(range: DojoRange, opts?: { topics?: readonly string[]; textTitle?: string }): string {
  if (range.kind === "text") return opts?.textTitle ? T.rangeText(opts.textTitle) : T.rangeTextLoading;
  if (range.kind === "units") {
    const lists = [fieldBlocks(DOJO_RANGE_TOPICS, categoryOfTopic), ...(opts?.topics ? [fieldBlocks(opts.topics, categoryOfTopic)] : [])];
    for (const fields of lists) {
      const f = fields.find((x) => x.from === range.from && x.to === range.to);
      if (f && range.from !== range.to) return f.label;
    }
  }
  return rangeLabel(range, titleOfTopic, fieldBlocks(opts?.topics ?? DOJO_RANGE_TOPICS, categoryOfTopic));
}

/** 範囲をひととおり終えたか（範囲に候補があって、まだの候補が0） */
export function rangeFinished(plan: Pick<TodayGrammarRangePlan, "rangeLeft" | "rangeTotal"> | null): boolean {
  return !!plan && plan.rangeTotal > 0 && plan.rangeLeft === 0;
}

/**
 * 上の帯2の「いま」の字。届く前・候補の無い範囲は null。範囲を終えたら done（「✓ ひととおり済み」）。
 * 単元の範囲・全部は「いま：〈いまの単元〉 記録のある数/候補の数」、教材は「いま：助動詞の意味 解いた鍵/鍵の数」。
 */
export function quizHeaderStatus(range: DojoRange, plan: TodayGrammarRangePlan | null): { done: boolean; text: string } | null {
  if (!plan || plan.rangeTotal <= 0) return null;
  if (rangeFinished(plan)) return { done: true, text: T.rangeDone };
  if (range.kind === "text") return { done: false, text: T.now(T.stageAux, plan.rangeTotal - plan.rangeLeft, plan.rangeTotal) };
  if (!plan.current) return null;
  return { done: false, text: T.now(plan.current.title, plan.current.seen, plan.current.total) };
}

/** 期日の来た復習の数の札（範囲の外も合わせた数。0・届く前は出さない） */
export function reviewBadgeCount(plan: Pick<TodayGrammarRangePlan, "dueToday"> | null): number | null {
  return plan && plan.dueToday > 0 ? plan.dueToday : null;
}

export type ResultActionId = "next" | "continue" | "again" | "change" | "review" | "list" | "home";
export interface ResultAction {
  id: ResultActionId;
  main: boolean;
}

/**
 * 結果画面のボタンの組みと並べ方（単語の普通の回の結果画面にそろえる：主 → 繰り返す → … → ホームに戻る）。
 * - 範囲を終えて次の範囲がある：主「次の範囲へ（〇〇）▶」、副「この範囲をもう一度 ▶」
 * - それ以外（まだの問題がある・全部や教材を終えた・最後の範囲）：主「つづける ▶（次の8問）」
 * - 続けて「範囲を変える」「🔁 復習だけ（N問）▶」（残っているときだけ）「単元の一覧へ」「ホームに戻る」
 */
export function resultActions(o: { finished: boolean; hasNext: boolean; reviewLeft: number | null }): ResultAction[] {
  const out: ResultAction[] = o.finished && o.hasNext ? [{ id: "next", main: true }, { id: "again", main: false }] : [{ id: "continue", main: true }];
  out.push({ id: "change", main: false });
  if (o.reviewLeft !== null && o.reviewLeft > 0) out.push({ id: "review", main: false });
  out.push({ id: "list", main: false }, { id: "home", main: false });
  return out;
}

/**
 * 範囲を選んだあとの動き。違う範囲＝組み直す（switch）。同じ範囲：問題の途中ならそのまま（keep）、
 * 結果・空・失敗の画面なら新しい回を組む（rebuild）。
 */
export function pickDecision(current: DojoRange, picked: DojoRange, phase: Phase): "switch" | "keep" | "rebuild" {
  if (!sameDojoRange(current, picked)) return "switch";
  return phase === "drill" || phase === "card" || phase === "loading" ? "keep" : "rebuild";
}

/**
 * この画面で答えた問題の印（2026-12-14 F2）。qid ごとに「保存に失敗していない答え」の数を持つ。
 * 1問に答えた知らせ（DrillSession・AuxCardSession の onAnswered）でその場で1つ足し、保存に失敗したと分かったら1つ引く
 * （0 になったら外す）。同じ qid を別の回でまた答えて保存できたときは、前の答えの失敗で外さない。
 * 返す約束は、保存の成否を反映し終えたら解決する（テスト用。画面は待たない）
 */
export function trackAnswered(marks: Map<string, number>, ids: readonly string[], saved: Promise<boolean>): Promise<void> {
  for (const id of ids) marks.set(id, (marks.get(id) ?? 0) + 1);
  return saved.then((ok) => {
    if (ok) return;
    for (const id of ids) {
      const n = (marks.get(id) ?? 0) - 1;
      if (n > 0) marks.set(id, n);
      else marks.delete(id);
    }
  });
}

/** 箱1〜5を ●○ で（はじめての意味は 0） */
function boxDots(box: number | null): string {
  const n = Math.max(0, Math.min(5, box ?? 0));
  return "●".repeat(n) + "○".repeat(5 - n);
}

// ---------------------------------------------------------------------------
// 画面

/** 経路の入口：古い /read/grammar/today は /read/grammar へ移す（履歴を増やさない） */
export default function GrammarTodayRoute() {
  const location = useLocation();
  if (location.pathname.replace(/\/+$/, "") !== DOJO_QUIZ_PATH) {
    return <Navigate to={`${DOJO_QUIZ_PATH}${location.search}`} replace state={location.state} />;
  }
  return <GrammarToday />;
}

function GrammarToday() {
  const location = useLocation();
  const navigate = useNavigate();

  // 範囲（入ってきた範囲が先。無ければ端末に覚えた範囲）
  const initial = useRef(incomingRange(location.search, location.state));
  const [range, setRange] = useState<DojoRange>(() => initial.current?.range ?? readDojoRange());
  /** ?text= の教材が出せると分かるまで、端末の範囲は書き換えない */
  const tentative = useRef(initial.current?.tentative ?? false);
  const rangeKey = dojoRangeCtx(range);

  const [phase, setPhase] = useState<Phase>("loading");
  const [session, setSession] = useState<TodaySession | null>(null);
  const [plan, setPlan] = useState<TodayGrammarRangePlan | null>(null);
  /** plan がどの範囲の計画か（dojoRangeCtx） */
  const [planKey, setPlanKey] = useState<string | null>(null);
  const [textTitle, setTextTitle] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [sheet, setSheet] = useState<{ open: boolean; tab?: SheetTab }>({ open: false });
  const [drillResult, setDrillResult] = useState<DrillResult | null>(null);
  const [answers, setAnswers] = useState<AuxCardAnswer[]>([]);
  const [drillSaveFailed, setDrillSaveFailed] = useState(0);
  const [cardSaveFailed, setCardSaveFailed] = useState(0);
  // 保存に失敗した鍵（結果の「進んだ意味」と、今日の分を終えた印の「一段上がった数」に数えない。F1 R1-3）
  const [cardFailedKeys, setCardFailedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const failedKeysRef = useRef<Set<string>>(new Set());
  // 今日の分を終えた印の「一段上がった数」に入れた鍵（あとで保存の失敗が届いたら、その分を引く）
  const promotedCounted = useRef<Set<string>>(new Set());
  const [reviewLeft, setReviewLeft] = useState<number | null>(null);
  /** 回の終わりに範囲の進みを取り直し終えたか（それまで結果のボタンを出さない＝主ボタンの字が後から変わらないように） */
  const [resultReady, setResultReady] = useState(false);
  // この範囲で出した教材の問題（教材の範囲の「つづける」で後回しにする。範囲を変えたら空にする）
  const usedRows = useRef<Set<string>>(new Set());
  // 何回目か。前の回の保存の失敗や取得が遅れて届いても、今の回の表示を書き換えない
  const seq = useRef(0);
  /**
   * この画面を開いている間に答えた qid（ドリルの id と鍵。2026-12-14 F2・画面確認 V4 3.9）。
   * 記録の書き込みが返る前に範囲を変える・「つづける」と、学習の記録にまだ載っていないので、答えたばかりの問題が
   * 新しい問題として1問目に出ていた。次の回を組むときに渡し、記録にまだ無いものは「済み」と数えて新しい問題にしない
   * （todayGrammar.ts の PlanInput.answered）。記録の書き方は変えない。範囲を変えても空にしない（画面を離れると消える）
   */
  const answered = useRef<Map<string, number>>(new Map());
  /** 変更の案内（開いたときに1回だけ決める。初めて使う端末には出さずに見たことにする） */
  const changeNotice = useChangeNotice("grammar-quiz");
  /**
   * 案内を出してよいか（2026-12-15 画面確認 V7・先生の判断）。教材のカードの段から始まる回では、小さい画面で案内が
   * 選択肢に重なるので、ドリルの段に入るまで出さない（カードだけで終わった回は見たことにせず、次に開いたときに出す）。
   * 読み込みが終わって最初の段が決まるまでは出さない。
   */
  const [noticeGate, setNoticeGate] = useState<"wait" | "hold" | "open">("wait");
  if (phase !== "loading") {
    const nextGate = noticeGate === "wait" ? (phase === "card" ? "hold" : "open") : noticeGate === "hold" && phase === "drill" ? "open" : noticeGate;
    if (nextGate !== noticeGate) setNoticeGate(nextGate);
  }
  const noticeOpen = noticeGate === "open";
  /** 各段の部品の「1問に答えた」知らせ（保存に失敗したら trackAnswered が外す）。案内を出したあとに答え始めたら、見たことにして消す */
  const onDrillAnswered = (a: DrillAnswered) => {
    if (noticeOpen) changeNotice.dismiss();
    void trackAnswered(answered.current, [a.drillId], a.saved);
  };
  const onCardAnswered = (a: AuxCardAnswered) => {
    if (noticeOpen) changeNotice.dismiss();
    void trackAnswered(answered.current, a.keys, a.saved);
  };

  const [quizBackground] = useQuizBackground();
  const [quizBackgroundColor] = useQuizBackgroundColor();
  const bgColor = QUIZ_BACKGROUND_COLORS[quizBackgroundColor]?.bg ?? "var(--rw-bg)";
  const paperBg = `color-mix(in srgb, color-mix(in srgb, ${bgColor} 65%, var(--rw-paper)) 92%, transparent)`;

  const auxRoute = range.kind === "text" ? "text" : "today";

  // 入ってきた範囲を使ったら URL から消す（?text=・state.range。単語の ?mode= と同じく replace）。
  // 画面を開いたままほかから ?text= などで来たときも、その範囲に替える
  const firstKey = useRef(location.key);
  useEffect(() => {
    const inc = incomingRange(location.search, location.state);
    if (!inc) return;
    if (location.key !== firstKey.current) {
      tentative.current = inc.tentative;
      if (!inc.tentative) writeDojoRange(inc.range);
      usedRows.current = new Set();
      setNotice(null);
      setTextTitle(undefined);
      setRange(inc.range);
      setRound((n) => n + 1);
    } else if (!inc.tentative) {
      writeDojoRange(inc.range);
    }
    navigate(DOJO_QUIZ_PATH, { replace: true, state: null });
  }, [location.key]);

  // 1回分を組む（範囲・回・もう一度で組み直す）
  useEffect(() => {
    let cancelled = false;
    seq.current += 1;
    const mySeq = seq.current;
    setPhase("loading");
    setSession(null);
    setDrillResult(null);
    setAnswers([]);
    setDrillSaveFailed(0);
    setCardSaveFailed(0);
    setCardFailedKeys(new Set());
    failedKeysRef.current = new Set();
    promotedCounted.current = new Set();
    setReviewLeft(null);
    setResultReady(false);
    const r = range;
    buildDojoRangeSession(r, { fresh: round > 0, exclude: usedRows.current, answered: new Set(answered.current.keys()) })
      .then(({ plan: p, session: s, textTitle: title }) => {
        if (cancelled) return;
        if (tentative.current) {
          // ?text= の教材が出せた：範囲をその教材にして覚える
          tentative.current = false;
          writeDojoRange(r);
        }
        for (const c of s.cards) usedRows.current.add(c.id);
        setPlan(p);
        setPlanKey(dojoRangeCtx(r));
        if (title) setTextTitle(title);
        setSession(s);
        logEvent({
          area: "grammar",
          action: "open",
          targetType: "grammar-today",
          targetId: r.kind === "text" ? `text:${r.textId}` : "today",
          ctx: { n: s.drills.length + s.cards.length, drills: s.drills.length, aux: s.cards.length, range: dojoRangeCtx(r) },
        });
        if (s.drills.length === 0) resetAnswerStreak();
        setPhase(s.drills.length > 0 ? "drill" : s.cards.length > 0 ? "card" : "empty");
        window.scrollTo({ top: 0 });
      })
      .catch(async (e) => {
        if (cancelled) return;
        if (e instanceof TextScopeUnavailableError && r.kind === "text") {
          if (tentative.current) {
            // ?text= で来た教材が出せない：範囲は変えずに「出せる問題がありませんでした」（設計 3.3）
            setPlan(null);
            setPlanKey(null);
            setPhase("empty");
            return;
          }
          // 覚えていた教材の範囲が出せなくなった：全部に戻して1行で知らせる（設計 3.6・K9）
          const name = await loadAuxManifest()
            .then((m) => m.texts[r.textId]?.title)
            .catch(() => undefined);
          if (cancelled || seq.current !== mySeq) return;
          writeDojoRange(DOJO_RANGE_DEFAULT);
          usedRows.current = new Set();
          setTextTitle(undefined);
          setNotice(T.rangeReset(name || textTitle || T.rangeResetUnknown));
          setRange(DOJO_RANGE_DEFAULT);
          return;
        }
        console.warn("[dojo] quiz load failed:", e);
        setPhase("error");
      });
    return () => {
      cancelled = true;
    };
  }, [rangeKey, round, reloadKey]);

  const growth = useMemo(
    () => (session && phase === "done" ? savedGrowthOfAux(answers, session.srs, cardFailedKeys) : []),
    [session, answers, phase, cardFailedKeys],
  );

  /** 回の終わり：範囲の進みと期日の数を取り直す（届いてから結果のボタンを出す。取れなければ回の始めの計画で） */
  const refreshAfterRound = () => {
    const mySeq = seq.current;
    const r = range;
    let settled = false;
    const ready = () => {
      if (settled || seq.current !== mySeq) return;
      settled = true;
      setResultReady(true);
    };
    const timer = window.setTimeout(ready, RESULT_WAIT_MS);
    loadTodayGrammarPlan({ fresh: true, range: r, answered: new Set(answered.current.keys()) })
      .then((p) => {
        if (seq.current !== mySeq) return;
        setPlan(p);
        // 「復習だけ」の数は上の帯の札と同じ決め方（道場の復習と同じ。F1 で数え方をそろえた）
        setReviewLeft(p.dueToday);
      })
      .catch(() => {
        if (seq.current === mySeq) setReviewLeft(null);
      })
      .finally(() => {
        window.clearTimeout(timer);
        ready();
      });
  };

  const finish = (cardAnswers: AuxCardAnswer[]) => {
    setAnswers(cardAnswers);
    setPhase("done");
    window.scrollTo({ top: 0 });
    if (auxRoute === "today" && session) {
      // 保存に失敗した鍵は「一段上がった数」に入れない（F1 R1-3）。入れた鍵は覚えておき、あとで失敗が届いたら引く
      const rows = savedGrowthOfAux(cardAnswers, session.srs, failedKeysRef.current);
      promotedCounted.current = new Set(rows.filter((r) => r.before !== null && r.after > r.before).map((r) => r.key));
      const n = (drillResult?.total ?? 0) + cardAnswers.length;
      writeTodayDone(mergeTodayDone(readTodayDone(), { n, promoted: auxGrowthCounts(rows).promoted }));
    }
    refreshAfterRound();
  };

  const handleDrillComplete = (r: DrillResult) => {
    setDrillResult(r);
    setDrillSaveFailed((n) => Math.max(n, r.saveFailed ?? 0));
    if (session && session.cards.length > 0) {
      setPhase("card");
      window.scrollTo({ top: 0 });
    } else {
      // ドリルだけの回
      setAnswers([]);
      setPhase("done");
      window.scrollTo({ top: 0 });
      if (auxRoute === "today") writeTodayDone(mergeTodayDone(readTodayDone(), { n: r.total, promoted: 0 }));
      refreshAfterRound();
    }
  };

  /** 範囲のシートで選んだ（確かめの箱は出さない。答えた分の記録は送ってある） */
  const applyRange = (picked: DojoRange, title?: string) => {
    const d = pickDecision(range, picked, phase);
    if (d === "keep") return;
    setNotice(null);
    if (d === "rebuild") {
      setRound((n) => n + 1);
      return;
    }
    tentative.current = false;
    writeDojoRange(picked);
    usedRows.current = new Set();
    setTextTitle(picked.kind === "text" ? title : undefined);
    setRange(picked);
  };

  const label = rangeButtonLabel(range, { topics: plan?.topics, textTitle });
  // 範囲を替えた直後は、前の範囲の計画の「いま」を出さない（同じ範囲の次の回を組む間は前の字のまま）
  const status = quizHeaderStatus(range, planKey === rangeKey ? plan : null);
  const badge = reviewBadgeCount(plan);
  const sheetTopics = plan?.topics?.length ? plan.topics : DOJO_RANGE_TOPICS;

  const openSheet = (tab?: SheetTab) => setSheet({ open: true, tab });

  // 上の帯（2行。読み込みを待たずに最初から出す）
  const header = (
    <div className="rounded-2xl border border-rw-rule px-3 py-1 mb-2 shadow-sm" style={{ background: paperBg }}>
      <div className="flex items-center gap-3 h-8">
        <Link to={APP_HOME} className="shrink-0 whitespace-nowrap text-xs font-bold text-rw-ink-soft hover:text-rw-ink transition-colors">
          {T.home}
        </Link>
        <span className="text-xs font-black text-rw-ink truncate min-w-0">{T.dojoTitle}</span>
        <Link
          to={DOJO_LIST_PATH}
          state={FROM_QUIZ}
          className="ml-auto shrink-0 whitespace-nowrap text-xs font-bold text-rw-ink-soft hover:text-rw-ink transition-colors"
        >
          {T.toList}
        </Link>
      </div>
      <div className="flex items-center gap-2 h-9">
        <button
          type="button"
          onClick={() => openSheet()}
          className="shrink-0 max-w-[55%] min-w-0 flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-rw-rule bg-rw-bg text-rw-ink text-[13px] font-bold whitespace-nowrap hover:border-rw-primary"
          aria-haspopup="dialog"
        >
          {/* 「範囲」と「▾」は縮めず折らない。長い範囲名のほうを末尾「…」で切る（F2 の V-1） */}
          <span className="shrink-0 whitespace-nowrap text-[10px] font-bold text-rw-ink-soft">{T.rangeHead}</span>
          <span className="truncate min-w-0">{label}</span>
          <span className="shrink-0 text-rw-ink-soft text-[10px]">▾</span>
        </button>
        <span className={`flex-1 min-w-0 truncate text-[11px] font-black ${status?.done ? "text-rw-accent" : "text-rw-ink-soft"}`}>{status?.text ?? ""}</span>
        {badge !== null ? (
          <Link
            to={REVIEW_PATH}
            aria-label={T.reviewBadgeLabel(badge)}
            className="shrink-0 whitespace-nowrap text-[11px] font-black text-rw-paper bg-rw-primary px-2 py-0.5 rounded-full"
          >
            {T.reviewBadge(badge)}
          </Link>
        ) : phase === "loading" && !plan ? (
          <span className="shrink-0 w-10" aria-hidden />
        ) : null}
      </div>
    </div>
  );

  const sheetEl = (
    <DojoRangeSheet
      open={sheet.open}
      initialTab={sheet.tab}
      range={range}
      label={label}
      topics={sheetTopics}
      progress={plan?.progress}
      onPick={applyRange}
      onClose={() => setSheet({ open: false })}
    />
  );

  const toListButton = (
    <Link to={DOJO_LIST_PATH} state={FROM_QUIZ} className="inline-block mt-3 text-xs font-black text-rw-primary hover:underline">
      {T.toUnitList}
    </Link>
  );

  // 問題の段・読み込み・失敗・空は、同じ下敷き（和柄の上の半透明の紙）の中に出す（枠の位置を動かさない）
  const mySeq = seq.current;
  const paper = phase !== "done" && (
    <div
      className="relative rounded-2xl border border-rw-rule p-3 shadow-sm"
      style={{ background: paperBg, minHeight: phase === "drill" || phase === "card" ? undefined : "22rem" }}
    >
      {(phase === "drill" || phase === "card") && session ? (
        <>
          <div className="flex items-center mb-1">
            <span className="shrink-0 text-[10px] font-black text-rw-paper bg-rw-primary px-2 py-0.5 rounded-full">
              {phase === "drill" ? T.stageDrill : T.stageAux}
            </span>
          </div>
          {phase === "drill" ? (
            <DrillSession
              key={`d${mySeq}`}
              drills={session.drills}
              supportBank={session.supportBank.length ? session.supportBank : session.drills}
              route="today"
              onAnswered={onDrillAnswered}
              onComplete={handleDrillComplete}
              onSaveFailed={(n) => {
                if (seq.current === mySeq) setDrillSaveFailed(n);
              }}
            />
          ) : (
            <AuxCardSession
              key={`c${mySeq}`}
              questions={session.cards}
              route={auxRoute}
              boxes={session.boxes}
              srs={session.srs}
              continueStreak={session.drills.length > 0}
              onAnswered={onCardAnswered}
              onComplete={finish}
              onSaveFailed={(n, keys) => {
                if (seq.current !== mySeq) return;
                setCardSaveFailed(n);
                failedKeysRef.current = new Set(keys);
                setCardFailedKeys(new Set(keys));
                // 結果画面のあとに届いた失敗：今日の分を終えた印に入れた「一段上がった数」から、その鍵の分を引く
                const late = keys.filter((k) => promotedCounted.current.delete(k));
                const next = late.length ? withdrawPromoted(readTodayDone(), late.length) : null;
                if (next) writeTodayDone(next);
              }}
            />
          )}
        </>
      ) : phase === "error" ? (
        <div className="text-center py-8">
          <p className="text-sm font-black text-rw-ink">{T.loadError}</p>
          <p className="text-xs text-rw-ink-soft mt-1">{T.loadErrorSub}</p>
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-4 px-4 py-2.5 border-2 border-rw-ink rounded-xl text-[14px] font-black text-rw-ink"
          >
            {T.retry}
          </button>
          <div>{toListButton}</div>
        </div>
      ) : phase === "empty" ? (
        <div className="text-center py-8">
          <p className="text-sm font-black text-rw-ink">{T.empty}</p>
          <button
            type="button"
            onClick={() => openSheet()}
            className="mt-4 px-4 py-2.5 border-2 border-rw-ink rounded-xl text-[14px] font-black text-rw-ink"
          >
            {T.changeRange}
          </button>
          <div>{toListButton}</div>
        </div>
      ) : (
        <p className="text-center text-sm font-bold text-rw-ink-soft py-10" role="status">
          {T.preparing}
        </p>
      )}
    </div>
  );

  // 結果
  const drills = session?.drills ?? [];
  const drillTopics = [...new Set(drills.map((d) => d.topicId))];
  const drillLabel = drillTopics.length === 1 ? (topicMetaFromIndex(drillTopics[0])?.title ?? T.drillLabelMixed) : T.drillLabelMixed;
  const total = (drillResult?.total ?? 0) + answers.length;
  const correct = (drillResult?.correct ?? 0) + answers.filter((a) => a.ok).length;
  const line = auxGrowthLine(growth);
  const advanced = advancedRows(growth);
  const saveFailed = drillSaveFailed + cardSaveFailed;
  const nextRange = plan ? nextDojoRange(range, plan.topics, fieldBlocks(plan.topics, categoryOfTopic)) : null;
  const actions = resultActions({ finished: rangeFinished(plan), hasNext: !!nextRange, reviewLeft });

  const actionButton = (a: ResultAction) => {
    const cls = a.main ? MAIN_BUTTON : SUB_BUTTON;
    const style = a.main ? { boxShadow: "0 4px 0 var(--rw-primary)" } : undefined;
    switch (a.id) {
      case "next":
        return (
          <button key={a.id} type="button" onClick={() => nextRange && applyRange(nextRange)} className={cls} style={style}>
            {T.nextRange(nextRange ? rangeButtonLabel(nextRange, { topics: plan?.topics }) : "")}
          </button>
        );
      case "continue":
      case "again":
        return (
          <button key={a.id} type="button" onClick={() => setRound((n) => n + 1)} className={cls} style={style}>
            {a.id === "continue" ? T.continueRound(TODAY_GRAMMAR_SIZE) : T.againRange}
          </button>
        );
      case "change":
        return (
          <button key={a.id} type="button" onClick={() => openSheet()} className={cls} style={style}>
            {T.changeRange}
          </button>
        );
      case "review":
        return (
          <Link key={a.id} to={REVIEW_PATH} className={cls} style={style}>
            {T.reviewOnlyResult(reviewLeft ?? 0)}
          </Link>
        );
      case "list":
        return (
          <Link key={a.id} to={`${DOJO_LIST_PATH}#units`} state={FROM_QUIZ} className={cls} style={style}>
            {T.toUnitList}
          </Link>
        );
      case "home":
        return (
          <Link key={a.id} to={APP_HOME} className={cls} style={style}>
            {T.toAppHome}
          </Link>
        );
    }
  };

  const result = phase === "done" && (
    <div>
      <div className="bg-rw-paper border-2 border-rw-ink rounded-3xl p-6 text-center">
        <h1 className="text-2xl font-black text-rw-ink mb-2">{T.resultHead}</h1>
        <p className="text-sm text-rw-ink-soft">{T.resultScore(total, correct)}</p>
        {line && <p className="text-sm font-black text-rw-accent mt-2">{line}</p>}
      </div>

      {(advanced.length > 0 || drillResult) && (
        <div className="bg-rw-paper border-2 border-rw-rule rounded-2xl p-4 mt-4">
          {advanced.length > 0 && (
            <>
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
            </>
          )}
          {drillResult && (
            <p className={`text-sm text-rw-ink ${advanced.length > 0 ? "mt-3 pt-3 border-t border-rw-rule" : ""}`}>
              {T.drillLine(drillLabel, drillResult.total, drillResult.correct)}
            </p>
          )}
        </div>
      )}

      {/* 保存の失敗は隠さず出す（単元ページと同じ） */}
      {saveFailed > 0 && (
        <p role="alert" className="text-xs text-rw-primary mt-3">
          {T.saveFailed(saveFailed)}
        </p>
      )}

      {/* 範囲の進みを取り直すまでボタンを出さない（主ボタンの字が後から変わらないように。高さは取っておく） */}
      <div className="space-y-2.5 mt-5" style={{ minHeight: "12rem" }}>
        {resultReady && actions.map(actionButton)}
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh" style={{ background: bgColor }}>
      <QuizBackground pattern={quizBackground} color={quizBackgroundColor} />
      <div className="relative z-[1] w-full max-w-2xl mx-auto px-3 pt-2 pb-3">
        {header}
        {notice && (
          <p role="status" className="text-xs font-bold text-rw-ink bg-rw-paper border border-rw-rule rounded-xl px-3 py-1.5 mb-2">
            {notice}
          </p>
        )}
        {paper}
        {result}
        {/* 変更の案内：画面の下に重ねる（問題を押し下げない）。ここには重ねた高さぶんの余白だけが入る */}
        <ChangeNotice notice={noticeOpen ? changeNotice.notice : null} onDismiss={changeNotice.dismiss} />
      </div>
      {sheetEl}
    </div>
  );
}
