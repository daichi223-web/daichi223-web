/**
 * 文法道場ホームの「今日の文法」の主カード（2026-12-14。文法道場 段階1 W5。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 1.3〜1.9、案A）。
 *
 * 生徒の状態 (a)〜(e) を1つに決め、主カードの文言・主ボタン・小さな行・先生の一言を組む純関数 dojoHomeView。
 * 画面（src/pages/GrammarDojoHome.tsx）はこの結果を描くだけにする（状態ごとの出力をテストで固定するため）。
 *   a 初めて（記録なし・学び始めも未実施） … 最初の単元からすぐ始まる。学び始めは小さな行に
 *   b 学び始めを済ませた（出発点の単元にまだの問題がある）
 *   c 続きがある（いまの単元に解いた問題がある・最後に開いた単元を選んだ・記録があって次の単元へ進んだ）
 *   d 復習の期日が来ている（今日の復習が1問以上）
 *   e 今日の分を終えた（端末の印 kobun.dojo.todayDone の日付が今日）
 * 判定の順は e → d → c → b → a（同時に当てはまるときは、上の状態の文言にする）。
 * 計画（loadTodayGrammarPlan）が届く前・読めなかったときは plan が null で、端末の道しるべだけで決める
 * （主ボタンの位置と文言の形は変わらない。数字と「いま」の行は計画が届いてから入る）。
 *
 * 画面に出す文字列は DOJO_HOME_TEXT にまとめた（どれも下書き・教員未確認。差し替えはここだけで済む）。
 *
 * 2026-12-14 入口の改訂 S2（X3。設計 = kansei\S2_sugu-mondai-sekkei.md 3.10）：/read/grammar は問題の画面になり、
 * 道場ホームは単元の一覧（/read/grammar/list）に移った。一覧は主カードを出さないので、画面が呼ぶのは
 * 下の「単元の一覧」の節の関数（dojoListRows・dojoListQuizLine・quizReturnMode）と、文言・札の関数だけ。
 * dojoHomeState・dojoHomeView と主カードの文（title〜again）はどこからも呼ばれていない（消すかは締めで決める）。
 */
import type { TopicProgress } from "@/lib/kobun/types";
import type { LearningSnapshot } from "@/lib/learningSnapshot";
import { CURRICULUM } from "@/lib/kobun/curriculum";
import { MASTERY_PCT } from "@/lib/kobun/topicLevels";
import { dojoHomeGuide, quoteTitle } from "@/lib/kobun/teacherGuide";
import { localDateStamp, TODAY_GRAMMAR_SIZE, type TodayDone, type TodayGrammarPlan } from "@/lib/kobun/todayGrammar";
import { rangeLabel, rangeWidthOf, type DojoFieldBlock, type DojoRange } from "@/lib/kobun/dojoRange";

// ---------------------------------------------------------------------------
// 画面の文字列（すべて下書き・教員未確認。設計書 1.8 の文のまま。今の道場ホームと同じ文はそのまま使った）

export const DOJO_HOME_TEXT = {
  /** 主カード（題） */
  title: "今日の文法",
  titleDone: "今日の文法 ✓",
  /** 主カード（副） */
  subStart: (unit: string) => `はじめは${quoteTitle(unit)}から`,
  subStartPoint: (unit: string) => `出発点：${unit}から`,
  subContinue: (unit: string) => `つづき：${unit}`,
  subMix: (review: number, fresh: number) => `復習 ${review}問 ＋ 新しく ${fresh}問`,
  subFresh: (n: number) => `新しく ${n}問`,
  /** 一段上がった意味が0のときは後ろを付けない（「0つの意味」と出さない） */
  subDone: (n: number, promoted: number) => (promoted > 0 ? `今日は${n}問。${promoted}つの意味が一段上へ` : `今日は${n}問`),
  /** 主カード（数）。大きな数のあとに付ける */
  countUnit: "問・3分くらい",
  /** 主カード（いま） */
  current: (unit: string) => `いま：${unit}`,
  /** 主ボタン */
  start: "はじめる ▶",
  continue: "つづける ▶",
  again: "もう1回 ▶",
  /** 小さな行 */
  rowReview: "🔁 復習だけ",
  rowReviewCount: (n: number) => `${n}問`,
  rowText: "📚 教材で絞る（考査の前に）",
  rowManabi: "🧭 学校で習った人は：どこから始めるか確かめる",
  rowManabiCount: "10問くらい",
  /** 見出し */
  headUnits: "単元から選ぶ",
  headLookup: "調べる",
  /** 単元から選ぶの先頭（今の「つづきから」をたたんだ行）。Lv は単元にレベルが2つ以上あるときだけ */
  lastOpened: (unit: string, level: number | null) => `前に開いた単元：${unit}${level ? `（Lv${level}）` : ""}`,
  /** 分野の添え書き（用言・識別だけ新しい文。助動詞・助詞・敬語は今の説明のまま） */
  categoryDesc: {
    用言: "動詞・形容詞など",
    助動詞: "意味・接続・活用、紛らわしい語の識別",
    助詞: "格助詞・接続助詞・係り結び",
    敬語: "尊敬・謙譲・丁寧と敬意の方向",
    識別: "形が同じ語の見分け",
  } as Record<string, string>,
  /** 調べる */
  /** ドリルの無い「まとめ」の解説（overviewTopics.ts）と接頭語・接尾語の一覧 */
  lookupOverview: (title: string) => `📖 まとめ：${title}`,
  lookupAffixes: "🧩 接頭語・接尾語 一覧",
  lookupReibun: "📖 助動詞 例文事典",
  lookupReibunDesc: "意味ごとの見分け方と、本文の用例",
  lookupManabi: "🧭 どこから始めるか確かめ直す",
  /** 教材で絞るシート */
  sheetTitle: "教材で絞る",
  sheetCount: (n: number) => `助動詞の意味 ${n}問`,
  sheetLast: "前に選んだ教材",
  sheetClose: "閉じる",
  /** 読み込み・失敗・空（今の道場ホーム・今日の文法の画面と同じ文） */
  loading: "読み込み中...",
  loadError: "読み込めませんでした",
  loadErrorSub: "通信を確かめて、もう一度ためしてね。",
  retry: "もう一度",
  sheetEmpty: "出せる問題がありませんでした",
  preparing: "準備中",
  preparingSub: "単元のドリルがまだ登録されていません。",
  /** 単元の一覧（/read/grammar/list。S2 3.10・11節の文。下書き・教員未確認） */
  toQuiz: "← 問題へ",
  solve: "▶ 問題を解く",
  /** 主ボタンの2行目。範囲の名前は dojoRange の rangeLabel（教材は教材名をかぎかっこで囲む） */
  solveRange: (label: string) => `範囲：${label}`,
  solveTextRange: (title: string) => `教材${quoteTitle(title)}`,
  /** 範囲の中にまだの問題が無い（問題の画面の範囲のボタンの横と同じ文） */
  rangeDone: "✓ ひととおり済み",
} as const;

// ---------------------------------------------------------------------------
// 型

export type DojoHomeState = "a" | "b" | "c" | "d" | "e";
export type DojoHomeRow = "review" | "text" | "manabi";

export interface DojoHomeInput {
  /** 今日の文法の1回分（W3 の loadTodayGrammarPlan）。届く前・読めなかったときは null */
  plan: TodayGrammarPlan | null;
  /** 学び始めの出発点の単元（dojoLocal の startPoint.topicId） */
  startPoint: string | null;
  /** 最後にドリルを始めた単元（dojoLocal の lastTopic.topicId） */
  lastTopic: string | null;
  /** 今日の文法を終えた印（readTodayDone。日付を問わず置いてある値） */
  todayDone: TodayDone | null;
  /** 到達度（計画が無いとき、出発点の単元をクリアしたかを見るのに使う） */
  progress: Record<string, TopicProgress>;
  /** 単元 ID → 題名（同梱の索引から） */
  topicTitles: Record<string, string>;
  /** 今日の判定に使う時刻（テスト用。省くと今） */
  now?: Date;
}

export interface DojoHomeView {
  state: DojoHomeState;
  /** 主カードの題 */
  title: string;
  /** 主カードの副（空なら空行を取っておく） */
  sub: string;
  /** 大きな数とその後ろの文（e では null。行の高さは画面が取っておく） */
  countLine: { n: number; unit: string } | null;
  /** 「いま：〈単元〉 n/m」と棒（a・計画が無いときは null。行の高さは画面が取っておく） */
  currentLine: { label: string; count: string; ratio: number } | null;
  /** 主ボタン。strong＝主の色（e だけ白地） */
  button: { label: string; strong: boolean };
  /** 主カードの下の小さな行（上から順） */
  rows: DojoHomeRow[];
  /** 「🔁 復習だけ」の数（道場の復習の画面と同じ数え方。plan.dueToday） */
  reviewCount: number;
  /** 「🔁 復習だけ」を主の色にするか（e で復習が残っているときだけ） */
  reviewStrong: boolean;
  /** 「調べる」の下に「どこから始めるか確かめ直す」を出すか（a では小さな行にあるので出さない） */
  recheck: boolean;
  /** 先生の一言（1文ずつ。画面では1つの吹き出しにまとめる） */
  guide: string[];
}

// ---------------------------------------------------------------------------
// 状態と文言

/** 並び順の最初の文法の単元（vocab- を除く） */
const FIRST_TOPIC = CURRICULUM.find((t) => !t.startsWith("vocab-")) ?? CURRICULUM[0];

/** 計画が無いとき、出発点の単元をクリアしたか（Lv1 の到達度で見る。計画があれば計画の reason が決める） */
function startPointCleared(topicId: string, progress: Record<string, TopicProgress>): boolean {
  const p = progress[topicId];
  return !!p && p.masteryPct >= MASTERY_PCT;
}

/** 状態 (a)〜(e) を決める（判定の順は e → d → c → b → a） */
export function dojoHomeState(input: DojoHomeInput): DojoHomeState {
  const { plan } = input;
  const today = localDateStamp(input.now ?? new Date());
  if (input.todayDone && input.todayDone.date === today) return "e";
  if (plan) {
    if (plan.dueToday > 0) return "d";
    const cur = plan.current;
    if (cur && (plan.reason === "lastTopic" || cur.seen > 0 || (plan.hasRecords && plan.reason !== "startPoint"))) return "c";
    if (plan.reason === "startPoint") return "b";
    return plan.hasRecords ? "c" : "a";
  }
  // 計画が無い（読み込み中・失敗）：端末の道しるべだけで決める
  if (input.lastTopic) return "c";
  if (input.startPoint && !startPointCleared(input.startPoint, input.progress)) return "b";
  return "a";
}

/** 道場ホームの主カード・小さな行・先生の一言を組む（純関数） */
export function dojoHomeView(input: DojoHomeInput): DojoHomeView {
  const T = DOJO_HOME_TEXT;
  const { plan } = input;
  const state = dojoHomeState(input);
  const titleOf = (id: string | null | undefined) => (id ? (input.topicTitles[id] ?? null) : null);
  const reviewCount = plan?.dueToday ?? 0;

  // 主カードの単元：計画があれば計画のいまの単元（尽きていれば無し）、計画が無ければ端末の道しるべ
  const unit = plan
    ? (plan.current?.title ?? (state === "a" ? titleOf(FIRST_TOPIC) : null))
    : state === "a"
      ? titleOf(FIRST_TOPIC)
      : state === "b"
        ? titleOf(input.startPoint)
        : state === "c"
          ? titleOf(input.lastTopic)
          : null;

  const mix = plan ? (plan.parts.review > 0 ? T.subMix(plan.parts.review, plan.parts.fresh) : T.subFresh(plan.parts.fresh)) : "";
  let sub: string;
  switch (state) {
    case "a":
      sub = unit ? T.subStart(unit) : "";
      break;
    case "b":
      sub = unit ? T.subStartPoint(unit) : "";
      break;
    case "c":
      sub = unit ? T.subContinue(unit) : mix;
      break;
    case "d":
      sub = mix;
      break;
    case "e":
      sub = T.subDone(input.todayDone?.n ?? 0, input.todayDone?.promoted ?? 0);
      break;
  }

  const countLine = state === "e" ? null : { n: plan ? plan.items.length : TODAY_GRAMMAR_SIZE, unit: T.countUnit };

  const cur = plan?.current ?? null;
  const currentLine =
    state !== "a" && cur
      ? { label: T.current(cur.title), count: `${cur.seen}/${cur.total}`, ratio: cur.total > 0 ? Math.min(1, cur.seen / cur.total) : 0 }
      : null;

  const button =
    state === "e"
      ? { label: T.again, strong: false }
      : { label: state === "c" ? T.continue : T.start, strong: true };

  const rows: DojoHomeRow[] = [];
  if (state === "a") rows.push("manabi");
  if (reviewCount > 0) rows.push("review");
  rows.push("text");

  const guide = dojoHomeGuide({
    state,
    title: state === "d" || state === "e" ? null : unit,
    due: reviewCount,
    review: plan?.parts.review ?? 0,
  });

  return {
    state,
    title: state === "e" ? T.titleDone : T.title,
    sub,
    countLine,
    currentLine,
    button,
    rows,
    reviewCount,
    reviewStrong: state === "e" && reviewCount > 0,
    recheck: state !== "a",
    guide,
  };
}

// ---------------------------------------------------------------------------
// 単元の一覧（/read/grammar/list。2026-12-14 入口の改訂 S2 の X3。設計 3.2・3.10）

/**
 * 一覧の小さな行（上から順。設計 3.10 の配置図）。
 * - review：範囲を問わない今日の復習が1問以上あるとき
 * - text：いつも
 * - manabi：学習の記録が無く、学び始めの出発点も無いとき（今までの (a) と同じ。出発点がある生徒にもう一度出さない）
 * hasRecords が null（計画が届く前・読めない）のときは、記録の有無で決まる行（manabi）を出さない。
 * 「調べる」の下の「確かめ直す」は、manabi の行を出さず、記録の有無が分かっているときに出す（dojoListRecheck）。
 */
export function dojoListRows(input: { dueToday: number; hasRecords: boolean | null; startPoint?: boolean }): DojoHomeRow[] {
  const rows: DojoHomeRow[] = [];
  if (input.dueToday > 0) rows.push("review");
  rows.push("text");
  if (input.hasRecords === false && !input.startPoint) rows.push("manabi");
  return rows;
}

/** 「調べる」の下に「どこから始めるか確かめ直す」を出すか（学び始めの入口は、小さな行か調べるのどちらか1か所） */
export function dojoListRecheck(input: { hasRecords: boolean | null; startPoint?: boolean }): boolean {
  if (input.hasRecords === null) return !!input.startPoint;
  return !dojoListRows({ dueToday: 0, hasRecords: input.hasRecords, startPoint: input.startPoint }).includes("manabi");
}

/** 一覧の主ボタン「▶ 問題を解く」の2行目（範囲・いま・ひととおり済み） */
export interface DojoListQuizLine {
  /** 「範囲：〇〇」。教材の題名が届く前は null（教材の ID を出さない） */
  range: string | null;
  /** 「いま：〈単元〉」と「n/m」。計画が届く前・教材の範囲・いまの単元が無いときは null */
  current: { label: string; count: string } | null;
  /** 範囲の中にまだの問題が無い（rangeLeft 0・rangeTotal > 0） */
  done: boolean;
}

/**
 * 主ボタンの2行目を組む（純関数）。
 * - 範囲の名前は rangeLabel（dojoRange.ts）。fieldLists は分野の区切りの候補（画面は「並び順の文法の単元の区切り」と、
 *   計画が届いたら「問題のある単元の区切り」を渡す）。どれかの分野とちょうど同じなら分野名にする。
 *   問題の画面の範囲のボタン（GrammarToday の rangeButtonLabel）と同じ決め方で、計画が届く前と後で名前が変わらない
 * - 教材の範囲は教材の題名（textTitle）があるときだけ「教材「〇〇」」
 * - いまの単元と n/m は計画の current（問題の画面の「いま：〇〇 n/m」と同じ数）
 */
export function dojoListQuizLine(input: {
  range: DojoRange;
  plan: (Pick<TodayGrammarPlan, "current"> & { rangeLeft?: number; rangeTotal?: number }) | null;
  titleOf: (id: string) => string | undefined;
  fieldLists: readonly (readonly DojoFieldBlock[])[];
  textTitle?: string | null;
}): DojoListQuizLine {
  const T = DOJO_HOME_TEXT;
  const { range, plan, fieldLists } = input;
  let name: string | null;
  if (range.kind === "text") name = input.textTitle ? T.solveTextRange(input.textTitle) : null;
  else {
    const field = fieldLists.find((fs) => rangeWidthOf(range, fs) === "field");
    name = rangeLabel(range, input.titleOf, field ?? fieldLists[fieldLists.length - 1] ?? []);
  }
  const cur = range.kind === "text" ? null : (plan?.current ?? null);
  return {
    range: name ? T.solveRange(name) : null,
    current: cur ? { label: T.current(cur.title), count: `${cur.seen}/${cur.total}` } : null,
    done: !!plan && (plan.rangeTotal ?? 0) > 0 && plan.rangeLeft === 0,
  };
}

/**
 * 一覧の「▶ 問題を解く」「← 問題へ」の動き（設計 3.2）。
 * 問題の画面の「≡ 一覧」から来た（location.state.from === "quiz"）ときは履歴を1つ戻る（back）。
 * それ以外（直接開いた・単元ページや復習から来た）は問題の画面へ進む（push）。
 * こうすると「問題 → 一覧 → 問題 → 一覧…」と履歴が積み重ならない。
 */
export function quizReturnMode(state: unknown): "back" | "push" {
  return state && typeof state === "object" && (state as { from?: unknown }).from === "quiz" ? "back" : "push";
}

// ---------------------------------------------------------------------------
// 教材で絞るシートの並び（1.4 (f)。前に選んだ教材を先頭に、あとは作品ごと）

export type TextScope = { textId: string; title: string; source?: string; count: number };

/**
 * 前に選んだ教材と、作品ごとのまとまり（作品名の無い教材は見出しの無いまとまり）。
 * まとまりの並びは、前に選んだ教材も含めた一覧の中で、その作品が最初に出た位置（2026-12-14 F2 の V-2）。
 * 前に選んだ教材を先頭に出しても、同じ作品のほかの教材は元の位置のまま並ぶ（前は、前に選んだ教材を除いてから並べたので、
 * 目録の先頭の「ちごのそらね」を選ぶと、同じ作品のほかの3つが81番目より後ろへ移っていた）。
 * order（目録の教材 ID の並び）を渡すと、一覧をその並びに戻してから並べる（listTextScopes は前に選んだ教材を一覧の先頭へ
 * 移して返すので、そのままだと前に選んだ教材の作品が先頭のまとまりになる）。order に無い教材は後ろに一覧の順で。
 */
export function groupTextScopes(
  list: readonly TextScope[],
  last: string | null,
  order?: readonly string[],
): { last: TextScope | null; groups: { source: string | null; items: TextScope[] }[] } {
  const lastItem = last ? (list.find((x) => x.textId === last) ?? null) : null;
  let sorted: readonly TextScope[] = list;
  if (order) {
    const at = new Map(order.map((id, i) => [id, i]));
    const rank = (x: TextScope, i: number) => (at.has(x.textId) ? at.get(x.textId)! : order.length + i);
    sorted = list.map((x, i) => ({ x, r: rank(x, i) })).sort((a, b) => a.r - b.r).map((y) => y.x);
  }
  const groups: { source: string | null; items: TextScope[] }[] = [];
  for (const x of sorted) {
    const source = x.source ?? null;
    let g = groups.find((y) => y.source === source);
    if (!g) {
      g = { source, items: [] };
      groups.push(g);
    }
    if (lastItem && x.textId === lastItem.textId) continue;
    g.items.push(x);
  }
  return { last: lastItem, groups: groups.filter((g) => g.items.length > 0) };
}

// ---------------------------------------------------------------------------
// 単元の札の「記録の有無」（今日の文法は到達度に書かないので、srs_state・word_stats の行で見る。8節 J4・1.5）

/** 学習の記録がある qid（word_stats に答えた回数がある・srs_state に行がある） */
export function recordedQidsOf(s: LearningSnapshot): Set<string> {
  const out = new Set<string>();
  for (const r of s.stats) if (r.correct + r.incorrect > 0) out.add(r.qid);
  for (const r of s.srs) out.add(r.qid);
  return out;
}

/**
 * 記録のある単元。qid がドリルの id ならその単元、語×意味の鍵ならその鍵の単元（auxTopicOf）。
 * どちらでもない qid（単語など）は数えない。
 */
export function recordedTopicsOf(
  qids: Iterable<string>,
  drillTopic: ReadonlyMap<string, string>,
  auxTopicOf: (key: string) => string | null | undefined,
): Set<string> {
  const out = new Set<string>();
  for (const q of qids) {
    const t = drillTopic.get(q) ?? auxTopicOf(q);
    if (t) out.add(t);
  }
  return out;
}
