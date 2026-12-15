/**
 * 文法道場の「今日の文法」（2026-12-14。文法道場 段階1 W3。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 3.3〜3.5）。
 *
 * 1タップで始まる8問の回の決め方と、助動詞の意味のカードの記録・結果の進みを、画面と通信から切り離した純関数で持つ。
 *   planTodayGrammar … 今日の文法の1回分（単元の並び・出発点・最後の単元・復習の枠と新しい問題の枠）
 *                      2026-12-14 S2 の X1 で、省略できる範囲（range。dojoRange.ts）を受けるようにした（範囲の中だけを出す・続きから）
 *   planTextScope    … 教材で絞るときの1回分（その教材の行だけ。同じ鍵は別の行で埋めるが、箱を進めるのは最初の答えだけ）
 *   textScopeProgress … 教材の範囲の進み（記録の無い鍵の数・全部の数）
 *   stageFor・sourceOrder・auxSourcePlan … 鍵の箱から、カードの問題をどの出どころ（ドリル・先生の問題・教材の文）で作るか
 *   assembleAuxQuestions … 鍵ごとにカードの問題を1つ作る（通信は引数で受ける。2026-12-14 F1 で todayGrammarData.ts から移した）
 *   auxAnswerRecord  … カード1問の答えから、送る記録（srs_state・word_stats の qid と learning_events の行）を組む
 *   growthOfAux      … 結果画面の「進んだ意味」（送った記録を読み直さずに reviewTransition で手元で計算）
 * 取得と組み立て（通信）は todayGrammarData.ts。画面は src/pages/GrammarToday.tsx と src/components/grammar/AuxCardSession.tsx。
 *
 * 画面に出す文字列は TODAY_GRAMMAR_TEXT にまとめた（どれも下書き・教員未確認。差し替えはここだけで済む）。
 */
import { composeTodaySet } from "@/lib/todaySession";
import { classify, RANGE_NEW_SHARE, type ItemStat } from "@/lib/quizSelector";
import { reviewTransition, startOfToday } from "@/lib/srsEngine";
import { pickTodayReview, DOJO_REVIEW_CAP, type SrsDueRow } from "@/lib/kobun/dojoReview";
import { CURRICULUM } from "@/lib/kobun/curriculum";
import { AUX_KEYS, auxKeyInfo, isAuxKey } from "@/lib/kobun/auxKeys";
import { drillAuxKey, partCorrectness, questionFromDrill, questionFromRow, type AuxCardQuestion, type AuxSource } from "@/lib/kobun/auxCard";
import type { AuxIndexRow, AuxManifest, AuxTextFile } from "@/lib/kobun/auxIndexTypes";
import type { GrammarDrill } from "@/lib/kobun/types";
import type { LearningSnapshot } from "@/lib/learningSnapshot";
import type { LearningEvent } from "@/lib/learningEvents";
import type { DrillIndexRow } from "@/lib/kobun/dojoData";
import { DOJO_RANGE_DEFAULT, rangeTopics, type DojoRange } from "@/lib/kobun/dojoRange";

// ---------------------------------------------------------------------------
// 画面の文字列（すべて下書き・教員未確認。設計書 1.5・1.8 の文のまま。既存の画面と同じ文はそのまま使った）

export const TODAY_GRAMMAR_TEXT = {
  /** 上の帯 */
  title: "今日の文法",
  textScopeTitle: "教材で絞る",
  quit: "← やめる",
  /** 上の帯の右の札（いまの段） */
  stageDrill: "ドリル",
  stageAux: "助動詞の意味",
  /** 読み込み */
  preparing: "問題を用意しています",
  loadError: "読み込めませんでした",
  loadErrorSub: "通信を確かめて、もう一度ためしてね。",
  retry: "もう一度",
  /** 出せる問題が1つも無いとき（設計書に文が無いので新しく置いた。下書き） */
  empty: "出せる問題がありませんでした",
  /** カードの進みと答え合わせ（DrillSession と同じ文） */
  counter: (i: number, n: number) => `本問 ${i} / ${n}`,
  correctCount: (c: number) => `本問の正解 ${c}`,
  next: "つぎへ",
  finish: "けっか",
  saving: "記録を保存中…",
  saveFailedLive: (n: number) => `${n}問の記録を保存できませんでした。通信を確認してください。`,
  /** くわしく（見本の部品と同じ文） */
  kuwashiku: "くわしく",
  kuwashikuClose: "くわしく（閉じる）",
  markCurrent: "この文",
  markChosen: "あなたの答え",
  /** 文末・文中の吹き出しで、この文の語がある側の印（AuxMeaningGroups の SideHeading） */
  sideHere: "この文はこちら",
  /** 結果画面（設計書 1.5） */
  resultHead: "今日はここまで",
  resultScore: (n: number, c: number) => `${n}問中${c}問正解`,
  growthPromoted: (n: number) => `${n}つの意味が一段上へ`,
  growthStarted: (n: number) => `はじめての意味 ${n}`,
  advancedHead: "進んだ意味",
  advancedFrom: "から",
  reference: "解説 ▸",
  drillLine: (label: string, total: number, correct: number) => `${label}　${total}問中${correct}問`,
  drillLabelMixed: "ドリル",
  toHome: "今日はここまで（道場ホームへ）",
  again: "もう1回 ▶",
  reviewOnly: (n: number) => `復習だけ（${n}問）▶`,
  units: "単元から選ぶ",
  saveFailed: (n: number) => `${n}問の記録を保存できませんでした。`,
  // 入口の改訂 S2（X2。設計 S2_sugu-mondai-sekkei.md 3.5〜3.9・11節）。問題の画面の上の帯・範囲のシート・結果のボタン
  /** 上の帯1 */
  home: "← ホーム",
  dojoTitle: "⚔️ 文法道場",
  toList: "≡ 一覧",
  /** 上の帯2（範囲のボタン・いま・ひととおり済み・期日の数の札） */
  rangeHead: "範囲",
  rangeText: (title: string) => `教材：${title}`,
  rangeTextLoading: "教材",
  // 2026-12-15 先生の指示「範囲をもう少しわかりやすく」：数が何かを言葉で書く
  now: (title: string, seen: number, total: number) => `いま　${title}（${total}問中 ${seen}問済み）`,
  /** 範囲が単元1つのとき（範囲のボタンと同じ名前を重ねない） */
  nowCount: (seen: number, total: number) => `${total}問中 ${seen}問済み`,
  rangeDone: "✓ ひととおり済み",
  reviewBadge: (n: number) => `復習 ${n}`,
  reviewBadgeLabel: (n: number) => `復習 ${n}問`,
  /** 保存した教材の範囲が出せなくなったとき（全部に戻す） */
  rangeReset: (name: string) => `${name}は今は出せないので、範囲を全部に戻しました`,
  rangeResetUnknown: "前に選んだ教材",
  /** 結果画面のボタン（単語の結果画面の組みにそろえる） */
  continueRound: (n: number) => `つづける ▶（次の${n}問）`,
  nextRange: (label: string) => `次の範囲へ（${label}）▶`,
  againRange: "この範囲をもう一度 ▶",
  changeRange: "範囲を変える",
  reviewOnlyResult: (n: number) => `🔁 復習だけ（${n}問）▶`,
  toUnitList: "単元の一覧へ",
  toAppHome: "ホームに戻る",
  /** 範囲のシート（単語の RangeBlockPicker と同じ形） */
  sheetTitle: (label: string) => `範囲を選ぶ（いま ${label}）`,
  sheetClose: "閉じる",
  tabUnits: "単元",
  tabText: "教材（考査の前に）",
  widthHead: "幅",
  widthUnit: "1単元",
  widthField: "分野",
  widthAll: "全部",
  customToggle: "単元を「ここからここまで」で指定",
  customFrom: "はじめ",
  customTo: "おわり",
  customApply: "この範囲にする",
} as const;

// ---------------------------------------------------------------------------
// 定数と型（W4・W5 が使う約束）

/** 1回の問題数（単元ページの SESSION_SIZE＝8 と同じ考え方。8節 J5） */
export const TODAY_GRAMMAR_SIZE = 8;
/** 新しい問題の枠（Math.ceil(8 × RANGE_NEW_SHARE)＝6） */
export const TODAY_GRAMMAR_MIN_NEW = Math.ceil(TODAY_GRAMMAR_SIZE * RANGE_NEW_SHARE);
/** 今日の復習の上限（道場の復習と同じ20。dueToday に使う） */
export const TODAY_GRAMMAR_REVIEW_CAP = DOJO_REVIEW_CAP;

export type TodayItem =
  /** key はドリルの id */
  | { kind: "drill"; key: string; topicId: string; order: number }
  /** key は jm: の鍵。rowId は教材で絞るときだけ（使う索引の行 AuxIndexRow.id） */
  | { kind: "aux"; key: string; group: string; topicId: string; order: number; rowId?: string };

export interface TodayGrammarPlan {
  items: TodayItem[];
  parts: { review: number; fresh: number };
  /** いまの単元と、その単元の候補のうち記録のある数・全部の数。候補が尽きたら null */
  current: { topicId: string; title: string; seen: number; total: number } | null;
  /** いまの単元を決めた理由（主カードの文言を選ぶ） */
  reason: "start" | "startPoint" | "lastTopic" | "next";
  /** 今日の復習の数（上限20で切ったもの。「復習だけ」の行に出す。道場の復習の画面と同じ決め方。カードの材料が無い鍵は数えない） */
  dueToday: number;
  /** 文法の記録（ドリルの id か鍵の行）が1つでもあるか */
  hasRecords: boolean;
}

/**
 * 範囲つきの1回分（2026-12-14。入口の改訂 S2 の X1。planTodayGrammar と loadTodayGrammarPlan が返す形）。
 * TodayGrammarPlan に項目を足したもの（TodayGrammarPlan を受ける今の画面・テストはそのまま使える）。
 */
export interface TodayGrammarRangePlan extends TodayGrammarPlan {
  /** 範囲の中のまだ記録の無い候補の数（0 なら範囲をひととおり済み）。教材の範囲は教材の鍵で数える（todayGrammarData.ts） */
  rangeLeft: number;
  /** 範囲の中の候補の数（全部の範囲は出発の位置から後ろ） */
  rangeTotal: number;
  /** 問題のある単元の並び（範囲を問わない。範囲のシートの格子と nextDojoRange に使う） */
  topics: string[];
  /** 単元ごとの候補のうち記録のある数と全部の数（範囲を問わない。シートの「n/m」と「✓」に使う） */
  progress: Record<string, { seen: number; total: number }>;
}

/** カードを出す経路（learning_events の route） */
export type AuxRoute = "today" | "review" | "text";

/** カード1問の答え（AuxCardSession の onComplete が返す） */
export interface AuxCardAnswer {
  questionId: string;
  keys: string[];
  partOk: boolean[];
  ok: boolean;
  /** 部分ごとに、この回でその鍵の最初の答えか（真のときだけ箱と正誤を進めた。8節 J3） */
  first: boolean[];
}

/** srs_state の1行（AuxCardSession の srs と growthOfAux が受ける形） */
export interface AuxSrsLike {
  box: number;
  next_review: string;
  last_review: string | null;
}

// ---------------------------------------------------------------------------
// 共通

// FNV-1a（32bit）。同じ seed なら同じ値（auxCard.ts と同じ式。あちらは書き出していないので、ここにも置く）
function hash(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 種で決まる並べ替え（同じ種なら同じ並び） */
export function seededOrder<T>(xs: readonly T[], key: (x: T) => string, seed: string): T[] {
  return xs
    .map((x) => ({ x, h: hash(`${seed}|${key(x)}`) }))
    .sort((a, b) => a.h - b.h)
    .map((o) => o.x);
}

/** 学習の記録から、正誤（ItemStat）と箱を引く形にする */
export function statsOfSnapshot(s: LearningSnapshot): Record<string, ItemStat> {
  const out: Record<string, ItemStat> = {};
  for (const r of s.stats) out[r.qid] = { correct: r.correct, incorrect: r.incorrect, lastSeen: r.lastSeen };
  return out;
}

export function boxesOfSnapshot(s: LearningSnapshot, keys?: readonly string[]): Record<string, number> {
  const want = keys ? new Set(keys) : null;
  const out: Record<string, number> = {};
  for (const r of s.srs) if (!want || want.has(r.qid)) out[r.qid] = r.box;
  return out;
}

/** srs_state の行を qid ごとに（次の復習日が無い行は入れない）。keys を渡すとその qid だけ */
export function srsMapOf(s: LearningSnapshot, keys?: readonly string[]): Record<string, AuxSrsLike> {
  const want = keys ? new Set(keys) : null;
  const out: Record<string, AuxSrsLike> = {};
  for (const r of s.srs) {
    if (want && !want.has(r.qid)) continue;
    if (!r.nextReview) continue;
    out[r.qid] = { box: r.box, next_review: r.nextReview, last_review: r.lastReview };
  }
  return out;
}

/**
 * 期日の来ている（次の復習日が now 以前の）qid のうち、語×意味の鍵でないもの（ドリルの id。単語の qid もまざるが、
 * カードに使わないドリルとして渡すだけなので害は無い）。今日の分の上限（20）で切らない＝「つづけてもう少し」で
 * 後から出る分も入る。カードに使わないドリルに使う（F1 N1）
 */
export function dueDrillIdsOf(s: LearningSnapshot, now: Date = new Date()): string[] {
  const t = now.getTime();
  return s.srs.filter((r) => !!r.nextReview && !isAuxKey(r.qid) && new Date(r.nextReview).getTime() <= t).map((r) => r.qid);
}

/** 期日が来て今日まだ解いていない qid（期日の古い順。道場の復習と同じ pickTodayReview） */
function dueOf(s: LearningSnapshot, ids: ReadonlySet<string>, now: Date, cap: number): string[] {
  const rows: SrsDueRow[] = s.srs
    .filter((r) => !!r.nextReview)
    .map((r) => ({ qid: r.qid, nextReview: r.nextReview as string, lastReview: r.lastReview }));
  return pickTodayReview(rows, ids, { now, todayStart: startOfToday(now), cap }).ids;
}

const hasRecord = (stats: Record<string, ItemStat>, boxes: Record<string, number>, k: string) =>
  classify(stats[k], boxes[k]) !== "new";

// ---------------------------------------------------------------------------
// 箱と出どころ（3.4）

export type AuxStage = "drill" | "manual" | "auto";

/** 鍵の箱から出す段：記録なし・箱1＝ドリル、箱2＝先生の問題（manual）、箱3以上＝教材の文（auto）（8節 J7） */
export function stageFor(box: number | undefined): AuxStage {
  if (box == null || box <= 1) return "drill";
  if (box === 2) return "manual";
  return "auto";
}

/** 段の中で探す順（無ければ次） */
export function sourceOrder(stage: AuxStage): AuxSource[] {
  if (stage === "drill") return ["drill", "manual", "auto"];
  if (stage === "manual") return ["manual", "auto", "drill"];
  return ["auto", "manual", "drill"];
}

/** 鍵ごとの出どころ（ドリルの id・教材の ID） */
export interface AuxSources {
  drills: string[];
  manual: string[];
  auto: string[];
}

/**
 * 目録（index.json）から、鍵の出どころを公開中の教材と DB にあるドリルに絞って返す。
 * published が null なら教材は全部、drillIds を渡さなければドリルは目録のまま。
 */
export function auxSourcesOf(
  manifest: AuxManifest | null,
  key: string,
  published: ReadonlySet<string> | null,
  drillIds?: ReadonlySet<string>,
): AuxSources {
  const e = manifest?.byKey?.[key];
  if (!e) return { drills: [], manual: [], auto: [] };
  const okText = (t: string) => !published || published.has(t);
  return {
    drills: (e.drills ?? []).filter((d) => !drillIds || drillIds.has(d)),
    manual: (e.manual ?? []).filter(okText),
    auto: (e.auto ?? []).filter(okText),
  };
}

export function hasAnySource(s: AuxSources): boolean {
  return s.drills.length + s.manual.length + s.auto.length > 0;
}

/**
 * カードの問題を探す順（出どころとドリルの id・教材の ID）。段の順（sourceOrder）に並べ、
 * 同じ出どころの中は、この回でまだ使っていない教材を先に、種で決まる乱数の順で並べる。
 */
export function auxSourcePlan(
  box: number | undefined,
  sources: AuxSources,
  seed: string,
  usedTexts: ReadonlySet<string> = new Set(),
): { src: AuxSource; ref: string }[] {
  const out: { src: AuxSource; ref: string }[] = [];
  for (const src of sourceOrder(stageFor(box))) {
    const refs = src === "drill" ? sources.drills : src === "manual" ? sources.manual : sources.auto;
    const ordered = seededOrder(refs, (x) => x, `${seed}|${src}`);
    const sorted = src === "drill" ? ordered : [...ordered.filter((t) => !usedTexts.has(t)), ...ordered.filter((t) => usedTexts.has(t))];
    for (const ref of sorted) out.push({ src, ref });
  }
  return out;
}

/** 1つの鍵で、その鍵の問題がある教材のファイルを試す上限（通信を増やしすぎない。問題の無い教材は数えない） */
export const AUX_TEXT_TRIES_PER_KEY = 3;
/** 1つの鍵で、取りに行くドリルの上限 */
export const AUX_DRILL_TRIES_PER_KEY = 3;

/** 鍵ごとに取りに行くドリル（種で決まる順の先頭から上限まで） */
export function auxDrillTries(key: string, sources: AuxSources, seed: string): string[] {
  return seededOrder(sources.drills, (x) => x, `${seed}|${key}|drill`).slice(0, AUX_DRILL_TRIES_PER_KEY);
}

/**
 * assembleAuxQuestions が使いうるドリル（取りに行く分）。使わないドリルを渡したときは、除いた残りから上限まで＋
 * 最後の手に使う除いたドリルから上限まで（F1 N1）。渡さなければ auxDrillTries と同じ。
 */
export function auxDrillWants(key: string, sources: AuxSources, seed: string, avoid?: ReadonlySet<string>): string[] {
  const { usable, avoided } = splitAvoided(sources, avoid);
  return [...auxDrillTries(key, usable, seed), ...auxDrillTries(key, { drills: avoided, manual: [], auto: [] }, seed)];
}

/** 教材のファイルから、その鍵の問題（1語目がその鍵の行）を選ぶ（先生の問題と傍線が重なる自動の行は外す） */
function rowsForKey(file: AuxTextFile, src: "manual" | "auto", key: string, used: ReadonlySet<string>): AuxIndexRow[] {
  return withoutManualOverlap(file.rows).filter((r) => r.src === src && r.parts[0]?.key === key && !used.has(r.id));
}

/** 組み合わせの先生の問題で、その鍵が2語目以降にある行（最後の手。F1 B1） */
function laterPartRows(file: AuxTextFile, key: string, used: ReadonlySet<string>): AuxIndexRow[] {
  return file.rows.filter((r) => r.src === "manual" && !used.has(r.id) && r.parts.slice(1).some((p) => p.key === key));
}

export interface AuxQuestionDeps {
  /** 鍵の出どころ（auxSourcesOf の結果＝公開中の教材・DB にあるドリルに絞ったもの） */
  sourcesOf: (key: string) => AuxSources;
  /** 取ってきたドリルの本体（auxDrillTries で選んだもの。無い id は使わない） */
  drillById: ReadonlyMap<string, GrammarDrill>;
  /** 教材のファイル（読めなければ null。その教材を飛ばす） */
  loadText: (textId: string) => Promise<AuxTextFile | null>;
  /** 種（同じ種なら同じ結果） */
  seed: string;
  /**
   * カードに使わないドリルの id（省略できる。F1 N1）。復習は期日の来ているドリル全部と、この画面で出したドリル、
   * 今日の文法は同じ回のドリルの段のドリルと期日の来ているドリルを渡す。これを除くと材料が無くなる鍵だけは、
   * 最後に除いたドリルでカードを作る（呼ぶ側がそのドリルを同じ画面で出さない。reviewBatch.ts・GrammarDojoReview.tsx）
   */
  avoidDrillIds?: ReadonlySet<string>;
  /**
   * 後回しにする鍵（省略できる。2026-12-15 F2 の6回目の確認 ② の残り）。今日の文法の画面がこの画面で答えた鍵を渡す。
   * 作る鍵とは別の語にこの鍵がある組み合わせの先生の問題は、ほかの出どころ（2語目の最後の手・除いたドリルも含む）で
   * 作れないときだけ使う（答えたばかりの鍵を同じ回でもう一度問わない）。渡さなければ今までと同じ結果
   */
  deferKeys?: ReadonlySet<string>;
}

/** 鍵の出どころから、使わないドリルを除いたものと、除いたドリル */
function splitAvoided(sources: AuxSources, avoid: ReadonlySet<string> | undefined): { usable: AuxSources; avoided: string[] } {
  if (!avoid || avoid.size === 0) return { usable: sources, avoided: [] };
  return {
    usable: { ...sources, drills: sources.drills.filter((d) => !avoid.has(d)) },
    avoided: sources.drills.filter((d) => avoid.has(d)),
  };
}

/**
 * 鍵ごとに、箱から出どころの段を決めて（stageFor・sourceOrder）カードの問題を1つ作る。並びは keys のまま。
 * buildAuxQuestionsForKeys（todayGrammarData.ts）の中身。通信は deps で受けるので、テストは実物の索引と seed を渡せる。
 *
 * - その鍵の問題＝1語目がその鍵の行（教材で絞るときの planTextScope と同じ数え方）と、drillAuxKey がその鍵のドリル。
 * - 代わりの順（F1 B1。設計書 3.4 の「短い文から教材の文へ」）：箱の段の出どころが無ければ、近い段から探す。
 *     記録なし・箱1：ドリル → 先生の問題 → 教材の文（短い文から順に先へ）
 *     箱2        ：先生の問題 → 教材の文 → ドリル（先へ進み、無ければ短い文へ戻る）
 *     箱3以上    ：教材の文 → 先生の問題 → ドリル（一段ずつ戻る）
 *   それでも作れないときだけ、最後の手として、その鍵が2語目以降にある組み合わせの先生の問題を使う
 *   （答えると1語目の鍵の記録も書かれるので、その鍵の問題がある限り使わない）。
 * - 教材を試す上限（AUX_TEXT_TRIES_PER_KEY）は、その鍵の問題がある教材だけを数える。目録の manual の教材の一覧は
 *   「その鍵がどこかの語にある教材」なので、2語目にしか無い教材で上限を使い切り、教材の文の問題に届かないことがあった（F1 B1）。
 *   問題の無い教材を読むのは、索引の今の中身で1つの鍵につき多くて6ファイル（けり・詠嘆。読んだファイルは覚える）。
 * - こうすると、出どころ（auxSourcesOf）が1つでもある鍵は、どの箱でも必ず1問作られる（src/tests/auxQuestionsAll.test.ts）。
 * - 同じ段の中は、この回でまだ使っていない教材を先に、種で決まる乱数の順で選ぶ。ドリルは drillAuxKey で鍵を確かめ、
 *   合わなければ使わない（8節 J13）。同じ行・同じドリルは1回の中で2回使わない。
 * - 使わないドリル（deps.avoidDrillIds。F1 N1）：段の順で探すときは、そのドリルを除く（箱1でも、使えるドリルが無ければ
 *   先生の問題・教材の文へ進む）。2語目の最後の手でも作れないときだけ、除いたドリルで作る（そのドリルがこの鍵の唯一の
 *   材料のとき）。渡さなければ今までと同じ結果。
 */
export async function assembleAuxQuestions(
  keys: readonly string[],
  boxes: Readonly<Record<string, number>>,
  deps: AuxQuestionDeps,
): Promise<AuxCardQuestion[]> {
  const { seed } = deps;
  const usedTexts = new Set<string>();
  const usedIds = new Set<string>();
  const out: AuxCardQuestion[] = [];
  const defer = deps.deferKeys && deps.deferKeys.size > 0 ? deps.deferKeys : null;
  for (const key of keys) {
    // 使わないドリルを除いた出どころで、段の順に探す（使えるドリルがあるかぎり、段の順は今までと同じ。F1 N1）
    const { usable: sources, avoided } = splitAvoided(deps.sourcesOf(key), deps.avoidDrillIds);
    const drillTry = auxDrillTries(key, sources, seed);
    const later: { row: AuxIndexRow; file: AuxTextFile }[] = [];
    // 作る鍵とは別の語に、後回しにする鍵がある行（deps.deferKeys）。ほかで作れないときだけ使う
    const touchesDeferred = (r: AuxIndexRow) => !!defer && r.parts.some((p) => p.key !== key && defer.has(p.key));
    const deferred: { row: AuxIndexRow; file: AuxTextFile }[] = [];
    let q: AuxCardQuestion | null = null;
    let textTries = 0;
    for (const a of auxSourcePlan(boxes[key], sources, `${seed}|${key}`, usedTexts)) {
      if (a.src === "drill") {
        if (!drillTry.includes(a.ref)) continue;
        const d = deps.drillById.get(a.ref);
        if (!d || usedIds.has(d.id) || drillAuxKey(d) !== key) continue;
        q = questionFromDrill(d);
      } else {
        if (textTries >= AUX_TEXT_TRIES_PER_KEY) continue;
        const file = await deps.loadText(a.ref);
        if (!file) continue;
        if (a.src === "manual") {
          for (const row of laterPartRows(file, key, usedIds)) (touchesDeferred(row) ? deferred : later).push({ row, file });
        }
        const own = rowsForKey(file, a.src, key, usedIds).filter((r) => {
          if (!touchesDeferred(r)) return true;
          deferred.push({ row: r, file });
          return false;
        });
        if (!own.length) continue;
        textTries++;
        for (const r of seededOrder(own, (x) => x.id, `${seed}|${key}`)) {
          q = questionFromRow(r, file, `${seed}|${r.id}`);
          if (q) break;
        }
        if (q) usedTexts.add(a.ref);
      }
      if (q) break;
    }
    if (!q) {
      for (const { row, file } of seededOrder(later, (x) => x.row.id, `${seed}|${key}|later`)) {
        if (usedIds.has(row.id)) continue;
        q = questionFromRow(row, file, `${seed}|${row.id}`);
        if (q) {
          usedTexts.add(file.textId);
          break;
        }
      }
    }
    // 使わないドリルを除くと材料が無くなる鍵だけ：除いたドリルで作る（そのドリルがこの鍵の唯一の材料のとき。F1 N1）
    if (!q && avoided.length) {
      for (const id of auxDrillTries(key, { drills: avoided, manual: [], auto: [] }, seed)) {
        const d = deps.drillById.get(id);
        if (!d || usedIds.has(d.id) || drillAuxKey(d) !== key) continue;
        q = questionFromDrill(d);
        if (q) break;
      }
    }
    // 後回しにした組み合わせの先生の問題：ほかの出どころで作れないときだけ（F2 の6回目の確認 ②）
    if (!q && deferred.length) {
      for (const { row, file } of seededOrder(deferred, (x) => x.row.id, `${seed}|${key}|deferred`)) {
        if (usedIds.has(row.id)) continue;
        q = questionFromRow(row, file, `${seed}|${row.id}`);
        if (q) {
          usedTexts.add(file.textId);
          break;
        }
      }
    }
    if (q) {
      usedIds.add(q.id);
      out.push(q);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 今日の文法の1回分（3.3）

export interface PlanInput {
  /** 文法の問題の索引（fetchDrillIndex） */
  index: readonly DrillIndexRow[];
  /** 索引の目録（読めなければ null。そのときは鍵の候補を作らず、ドリルだけで組む） */
  manifest: AuxManifest | null;
  /** 公開中の教材（null なら全部） */
  published: ReadonlySet<string> | null;
  snapshot: LearningSnapshot;
  /** 学び始めの出発点の単元（dojoLocal）。全部の範囲のときだけ使う */
  startPoint?: string | null;
  /**
   * 最後にドリルを始めた単元（dojoLocal）。全部の範囲のときだけ使う。
   * 2026-12-14 S2 から、取得の層（todayGrammarData.ts）は渡さない（いまの単元を動かさない。設計 7節 F3）。引数は残す
   */
  lastTopic?: string | null;
  /**
   * 問題の範囲（省略時は全部＝今までと同じ）。単元の範囲は from〜to の候補だけ（記録の有無を問わない）を出し、
   * 期日の復習も範囲の中のものだけを混ぜる。教材の範囲はここでは問題を組まない（items は空。planTextScope が受け持つ）
   */
  range?: DojoRange;
  /** 単元の題名（無ければ ID のまま） */
  topicTitle?: (topicId: string) => string | undefined;
  now?: Date;
  rng?: () => number;
  size?: number;
  minNew?: number;
  /**
   * この画面を開いている間に答えた qid（ドリルの id と語×意味の鍵。2026-12-14 F2）。書き込みが返る前に次の回を組むと、
   * 学習の記録（snapshot）にまだ載っていないので、答えたばかりの問題が新しい問題として出ていた（画面確認 V4 3.9）。
   * - 記録にまだ無いもの（pendingAnswered）は「記録がある」として数える（進み・rangeLeft・いまの単元）
   * - 答えたものは、新しい問題にも補充（前に答えた問題の枠＝O-1）にも使わず、ほかに出す問題が無くて8問に足りないときだけ
   *   回の最後に足す（記録が古いと、答えたばかりの問題が「苦手」に見えて補充に入るため。記録に載ったかどうかは区別しない）
   * - 期日の復習には、答えたものを入れない（今日答えたものは今日の復習に出ない＝道場の復習と同じ）
   * 記録の書き方は変えない。渡さない・空なら今までと同じ結果
   */
  answered?: ReadonlySet<string>;
}

/** 答えたが、まだ学習の記録に載っていない qid（F2。PlanInput.answered） */
export function pendingAnswered(answered: ReadonlySet<string> | undefined, snapshot: LearningSnapshot): Set<string> {
  if (!answered || answered.size === 0) return new Set();
  const stats = statsOfSnapshot(snapshot);
  const boxes = boxesOfSnapshot(snapshot);
  return new Set([...answered].filter((k) => !hasRecord(stats, boxes, k)));
}

type Candidate = TodayItem & { sortKey: number };

/** 単元ごとの候補（並びは CURRICULUM。vocab- と候補の無い単元は除く） */
export function buildTodayCandidates(input: Pick<PlanInput, "index" | "manifest" | "published">): {
  topics: string[];
  byTopic: Map<string, Candidate[]>;
  linkedDrills: Set<string>;
} {
  const drillIds = new Set(input.index.map((r) => r.id));
  const sortOf = new Map(input.index.map((r) => [r.id, r.sort]));
  const grammarTopics = CURRICULUM.filter((t) => !t.startsWith("vocab-"));
  const byTopic = new Map<string, Candidate[]>(grammarTopics.map((t) => [t, []]));

  // 鍵の候補（出どころが1つ以上ある鍵）。結びつくドリルは鍵の候補にまとめる
  const linkedDrills = new Set<string>();
  for (const key of AUX_KEYS) {
    const info = auxKeyInfo(key);
    if (!info || !byTopic.has(info.topicId)) continue;
    const src = auxSourcesOf(input.manifest, key, input.published, drillIds);
    for (const d of input.manifest?.byKey?.[key]?.drills ?? []) if (drillIds.has(d)) linkedDrills.add(d);
    if (!hasAnySource(src)) continue;
    const sorts = src.drills.map((d) => sortOf.get(d)).filter((x): x is number => typeof x === "number");
    const sortKey = sorts.length ? Math.min(...sorts) : 100;
    byTopic.get(info.topicId)!.push({ kind: "aux", key, group: info.group, topicId: info.topicId, order: 0, sortKey });
  }
  for (const r of input.index) {
    if (linkedDrills.has(r.id)) continue;
    const list = byTopic.get(r.topicId);
    if (!list) continue;
    list.push({ kind: "drill", key: r.id, topicId: r.topicId, order: 0, sortKey: r.sort });
  }
  const topics = grammarTopics.filter((t) => byTopic.get(t)!.length > 0);
  return { topics, byTopic, linkedDrills };
}

function stripCandidate(c: Candidate, order: number): TodayItem {
  return c.kind === "drill"
    ? { kind: "drill", key: c.key, topicId: c.topicId, order }
    : { kind: "aux", key: c.key, group: c.group, topicId: c.topicId, order };
}

/**
 * 今日の文法の1回分を決める（設計書 3.3 の 1〜8）。
 * - 出発の位置：出発点の単元（並びに無ければ、並びでその後ろの最初の単元）、無ければ並びの最初
 * - いまの単元：出発の位置から後ろで、まだ記録の無い候補がある最初の単元。最後の単元が出発の位置より後ろで、
 *   まだ記録の無い候補があれば、そちら
 * - 候補の範囲：出発の位置からいまの単元の次の単元まで＋出発の位置より前の単元の記録のある候補
 * - 並び（新しい問題を取る順）：いまの単元→その次の単元→ほかの単元（並び順）。単元の中は sort の順。
 *   最後の単元を選んだとき、間の単元のまだの問題より先に、いまの単元から出すため（判断の分かれ目。W3 報告）
 * - 復習（今日の分・上限20）と新しい問題の枠（6）で composeTodaySet が8つを選ぶ。復習は範囲の中の単元のものだけを混ぜる
 *   （全部の範囲では、問題のある単元の全部＝今までと同じ）
 * - 出す順はドリルの候補を先に、鍵の候補を後に（8節 J6）。それぞれの中は選んだ順のまま。鍵は1回に1つずつ
 *
 * 範囲（2026-12-14 S2 の X1。設計 S2_sugu-mondai-sekkei.md 4.2）：
 * - 全部（省略時）：上のとおり（今までと同じ）
 * - 単元の範囲 from〜to：出発の位置は範囲の最初の単元（出発点・最後の単元は使わない）。候補は範囲の中の単元の候補だけ
 *   （記録の有無を問わない）。いまの単元は範囲の中でまだの候補がある最初の単元。並びは同じ rank（いまの単元→次→ほか）
 *   なので、新しい問題は範囲の中のまだの問題が並び順に前から出る（＝続きから）
 * - 教材の範囲：問題を組まない（items は空・rangeLeft／rangeTotal は 0）。dueToday・hasRecords・topics・progress は出す
 * - rangeLeft・rangeTotal：範囲の中の候補のうち記録の無い数・全部の数（全部の範囲は出発の位置から後ろ）
 */
export function planTodayGrammar(input: PlanInput): TodayGrammarRangePlan {
  const now = input.now ?? new Date();
  const range = input.range ?? DOJO_RANGE_DEFAULT;
  const stats = statsOfSnapshot(input.snapshot);
  const boxes = boxesOfSnapshot(input.snapshot);
  // この画面で答えたが記録にまだ無いもの（F2）は「記録がある」と数え、候補から外す
  const pending = pendingAnswered(input.answered, input.snapshot);
  const has = (k: string) => pending.has(k) || hasRecord(stats, boxes, k);
  const { topics, byTopic } = buildTodayCandidates(input);
  const progress: TodayGrammarRangePlan["progress"] = {};
  for (const t of topics) {
    const cs = byTopic.get(t)!;
    progress[t] = { seen: cs.filter((c) => has(c.key)).length, total: cs.length };
  }

  // 範囲の中の単元と、出発の位置
  const units = range.kind === "units";
  const inRangeSet = new Set(rangeTopics(range, topics));
  const inRangeTopic = (pos: number) => inRangeSet.has(topics[pos]);
  let startIdx = 0;
  const sp = units ? null : input.startPoint ?? null;
  if (units) {
    const i = topics.findIndex((t) => inRangeSet.has(t));
    startIdx = i < 0 ? topics.length : i;
  } else if (sp) {
    const spPos = CURRICULUM.indexOf(sp);
    if (spPos >= 0) {
      const i = topics.findIndex((t) => CURRICULUM.indexOf(t) >= spPos);
      startIdx = i < 0 ? Math.max(0, topics.length - 1) : i;
    }
  }
  const unseen = (t: string) => byTopic.get(t)!.some((c) => !has(c.key));

  // いまの単元（最後の単元で動かすのは全部の範囲だけ。取得の層は渡さない）
  let curIdx = topics.findIndex((t, i) => i >= startIdx && inRangeTopic(i) && unseen(t));
  let reason: TodayGrammarPlan["reason"];
  const ltPos = !units && input.lastTopic ? topics.indexOf(input.lastTopic) : -1;
  if (ltPos > startIdx && ltPos !== curIdx && unseen(topics[ltPos])) {
    curIdx = ltPos;
    reason = "lastTopic";
  } else if (curIdx === startIdx) {
    reason = sp ? "startPoint" : "start";
  } else {
    reason = "next";
  }

  // 候補の範囲と並び
  const rank = (pos: number) => (curIdx < 0 ? 2 + pos : pos === curIdx ? 0 : pos === curIdx + 1 ? 1 : 2 + pos);
  const all = new Map<string, TodayItem>();
  const rangeKeys = new Set<string>();
  const pool: TodayItem[] = [];
  // この画面で答えたもの（F2）。新しい問題にも補充にも使わず、8問に足りないときだけ最後に足す
  const laterPool: TodayItem[] = [];
  let rangeTotal = 0;
  let rangeLeft = 0;
  topics.forEach((t, pos) => {
    const inPool = units
      ? inRangeTopic(pos)
      : curIdx < 0
        ? pos >= startIdx
        : pos >= startIdx && pos <= curIdx + 1;
    const counted = units ? inRangeTopic(pos) : range.kind === "all" && pos >= startIdx;
    for (const c of byTopic.get(t)!) {
      const item = stripCandidate(c, rank(pos) * 1000 + c.sortKey);
      all.set(c.key, item);
      if (inRangeTopic(pos)) rangeKeys.add(c.key);
      if (counted) {
        rangeTotal++;
        if (!has(c.key)) rangeLeft++;
      }
      if (range.kind === "text") continue;
      if (inPool || (!units && pos < startIdx && has(c.key))) (input.answered?.has(c.key) ? laterPool : pool).push(item);
    }
  });

  // 今日の復習（ドリルの id と鍵。道場の復習と同じ決め方・上限20）。
  // 鍵は、カードの材料（出どころ）がある鍵だけを数える（作れない鍵で数がずれないように。dojoData.ts の復習の数え方と同じ。F1 B1）。
  // 索引（目録）が読めないときは、道場の復習と同じく鍵を数えない（ドリルだけ。カードの候補にも入らない。F1 R1-1）。
  // 以前は全部の鍵を数えていて、目録が読めないと「復習だけ」の数が多く出たうえ、作れない鍵が上限20の枠を使っていた
  const drillIds = new Set<string>(input.index.map((r) => r.id));
  const grammarIds = new Set<string>(drillIds);
  for (const k of AUX_KEYS) grammarIds.add(k);
  const dueIds = new Set<string>(drillIds);
  for (const k of AUX_KEYS) if (input.manifest && hasAnySource(auxSourcesOf(input.manifest, k, input.published, drillIds))) dueIds.add(k);
  const due = dueOf(input.snapshot, dueIds, now, TODAY_GRAMMAR_REVIEW_CAP);

  const size = input.size ?? TODAY_GRAMMAR_SIZE;
  const set = composeTodaySet<TodayItem>({
    warmup: [],
    // 範囲の中の単元の期日だけ（設計 7節 F1。全部の範囲では問題のある単元の全部＝今までの all.has と同じ）
    // この画面で答えたもの（F2）は、記録の読み込みが古くても今日の復習に入れない
    due: due.filter((k) => rangeKeys.has(k) && !input.answered?.has(k)),
    pool,
    key: (c) => c.key,
    order: (c) => c.order,
    stats,
    boxes,
    size,
    minNew: input.minNew ?? TODAY_GRAMMAR_MIN_NEW,
    now,
    rng: input.rng,
  });
  const picked = set.qids.map((k) => all.get(k)).filter((x): x is TodayItem => !!x);
  // 足りないときだけ、この画面で答えたばかりのもの（F2）を回の最後に足す（答えた直後の1問目には出さない）
  const fill: TodayItem[] = [];
  if (picked.length < size && laterPool.length > 0) {
    const pickedKeys = new Set(picked.map((x) => x.key));
    for (const x of [...laterPool].sort((a, b) => a.order - b.order)) {
      if (picked.length + fill.length >= size) break;
      if (!pickedKeys.has(x.key)) fill.push(x);
    }
  }
  const items = [...picked.filter((x) => x.kind === "drill"), ...picked.filter((x) => x.kind === "aux"), ...fill];

  const current =
    curIdx >= 0
      ? (() => {
          const t = topics[curIdx];
          const cs = byTopic.get(t)!;
          return { topicId: t, title: input.topicTitle?.(t) ?? t, seen: cs.filter((c) => has(c.key)).length, total: cs.length };
        })()
      : null;

  const hasRecords =
    input.snapshot.stats.some((r) => grammarIds.has(r.qid) && r.correct + r.incorrect > 0) ||
    input.snapshot.srs.some((r) => grammarIds.has(r.qid));

  return {
    items,
    parts: { review: set.parts.review, fresh: set.parts.fresh },
    current,
    reason,
    // この画面で答えたもの（F2）は数えない（道場の復習も今日解いたものを除く）。answered を渡さなければ今までと同じ
    dueToday: input.answered?.size ? due.filter((k) => !input.answered!.has(k)).length : due.length,
    hasRecords,
    rangeLeft,
    rangeTotal,
    topics,
    progress,
  };
}

// ---------------------------------------------------------------------------
// 先生の問題と傍線が重なる教材の文の問題を外す（2026-12-14 主担当の依頼。索引には61行ある）

/** 2つの傍線（終わりは含まない）が1字でも重なるか */
function spansOverlap(a: readonly [number, number], b: readonly [number, number]): boolean {
  return a[0] < b[1] && b[0] < a[1];
}

/**
 * 同じ教材の先生の問題（manual）と、同じ文で傍線が1字でも重なる教材の文の問題（auto）を外す。
 * rows は1つの教材のファイルの行（別の教材の行がまざっていても、教材 ID ごとに比べる）。先生の問題は全部残す。
 * こうすると、1回の中でも、同じ鍵をあとで出すときも、先生の問題と同じ傍線の自動の問題は出ない。
 */
export function withoutManualOverlap<T extends Pick<AuxIndexRow, "src" | "textId" | "sentenceId" | "span">>(rows: readonly T[]): T[] {
  const manual = rows.filter((r) => r.src === "manual");
  if (!manual.length) return [...rows];
  return rows.filter(
    (r) => r.src !== "auto" || !manual.some((m) => m.textId === r.textId && m.sentenceId === r.sentenceId && spansOverlap(m.span, r.span)),
  );
}

// ---------------------------------------------------------------------------
// 教材で絞るとき（G）

export interface TextScopeInput {
  /** その教材の、問題にできる行だけ（questionFromRow が null でないもの） */
  rows: readonly AuxIndexRow[];
  snapshot: LearningSnapshot;
  /** 種（並べ替え）。同じ種なら同じ結果 */
  seed: string;
  /** 前の回で出した行（もう1回で同じ行を後回しにする） */
  exclude?: ReadonlySet<string>;
  now?: Date;
  size?: number;
  /**
   * この画面を開いている間に答えた鍵（F2。PlanInput.answered と同じ扱い：新しい鍵に数えない・期日に入れない）。
   * 答えた鍵を1語でも含む行（組み合わせのカードの2語目以降も）は、8問に足りないときだけ回の最後に足す
   */
  answered?: ReadonlySet<string>;
}

/**
 * 教材で絞るときの1回分。その教材の行に出てくる鍵（組み合わせの問題は最初の部分の鍵）だけを候補にし、
 * 期日の来た鍵、まだ記録の無い鍵、箱の小さい鍵の順に、鍵ごとに1行ずつ選ぶ。
 * 鍵が size に足りないときは同じ鍵の別の行で埋める（箱と正誤を進めるのは、その回の最初の答えだけ。8節 J3）。
 * ドリルは出さない。行の並びは、前の回で出していない行を先に、種で決まる乱数の順。
 * 先生の問題と傍線が重なる教材の文の問題は外す（withoutManualOverlap）。
 */
export function planTextScope(input: TextScopeInput): TodayItem[] {
  const size = input.size ?? TODAY_GRAMMAR_SIZE;
  const now = input.now ?? new Date();
  const stats = statsOfSnapshot(input.snapshot);
  const boxes = boxesOfSnapshot(input.snapshot);
  const rowsByKey = new Map<string, AuxIndexRow[]>();
  for (const r of withoutManualOverlap(input.rows)) {
    const k = r.parts[0]?.key;
    if (!k || !auxKeyInfo(k)) continue;
    if (!rowsByKey.has(k)) rowsByKey.set(k, []);
    rowsByKey.get(k)!.push(r);
  }
  const keys = [...rowsByKey.keys()];
  const due = dueOf(input.snapshot, new Set(keys), now, Number.MAX_SAFE_INTEGER).filter((k) => !input.answered?.has(k));
  const dueRank = new Map(due.map((k, i) => [k, i]));
  const firstSeen = new Map(keys.map((k, i) => [k, i]));
  // この画面で答えた鍵（F2）は、記録の無い鍵にも箱の小さい鍵にも数えず、いちばん後ろ（3）
  const tier = (k: string) => (dueRank.has(k) ? 0 : input.answered?.has(k) ? 3 : !hasRecord(stats, boxes, k) ? 1 : 2);
  keys.sort((a, b) => {
    const ta = tier(a), tb = tier(b);
    if (ta !== tb) return ta - tb;
    if (ta === 0) return dueRank.get(a)! - dueRank.get(b)!;
    if (ta === 2) {
      const ba = boxes[a] ?? 0, bb = boxes[b] ?? 0;
      if (ba !== bb) return ba - bb;
    }
    return firstSeen.get(a)! - firstSeen.get(b)!;
  });
  // この画面で答えた鍵（F2）を1語でも含む行は、新しい問題に使わず、8問に足りないときだけ回の最後に足す。
  // 組み合わせのカード（語が2つ以上）は、1語目がまだの鍵でも、2語目以降に答えた鍵があればこちら（6回目の確認 ②）
  const answered = input.answered;
  const touchesAnswered = (r: AuxIndexRow) => !!answered && answered.size > 0 && r.parts.some((p) => answered.has(p.key));
  const queuesOf = (want: boolean) =>
    new Map(
      keys.map((k) => {
        const ordered = seededOrder(
          rowsByKey.get(k)!.filter((r) => touchesAnswered(r) === want),
          (r) => r.id,
          input.seed,
        );
        const ex = input.exclude;
        return [k, ex ? [...ordered.filter((r) => !ex.has(r.id)), ...ordered.filter((r) => ex.has(r.id))] : ordered];
      }),
    );
  const out: TodayItem[] = [];
  // 鍵の並びの順に1行ずつ、行が尽きるか size になるまで回す
  const takeFrom = (queues: Map<string, AuxIndexRow[]>) => {
    let progressed = true;
    while (out.length < size && progressed) {
      progressed = false;
      for (const k of keys) {
        if (out.length >= size) break;
        const r = queues.get(k)!.shift();
        if (!r) continue;
        progressed = true;
        const info = auxKeyInfo(k)!;
        out.push({ kind: "aux", key: k, group: info.group, topicId: r.grammarRefId ?? info.topicId, order: out.length, rowId: r.id });
      }
    }
  };
  takeFrom(queuesOf(false));
  takeFrom(queuesOf(true));
  return out;
}

/**
 * 教材の範囲の進み（2026-12-14 S2 の X1）。planTextScope と同じ数え方の鍵（先生の問題と傍線が重なる自動の行を外し、
 * 1語目の鍵）のうち、記録の無い鍵の数と全部の数。left が 0 なら、その教材の範囲をひととおり済み。
 */
export function textScopeProgress(
  rows: readonly AuxIndexRow[],
  snapshot: LearningSnapshot,
  answered?: ReadonlySet<string>,
): { left: number; total: number } {
  const stats = statsOfSnapshot(snapshot);
  const boxes = boxesOfSnapshot(snapshot);
  // この画面で答えた鍵（F2）は、記録にまだ無くても済んだと数える
  const pending = pendingAnswered(answered, snapshot);
  const keys = new Set<string>();
  for (const r of withoutManualOverlap(rows)) {
    const k = r.parts[0]?.key;
    if (k && auxKeyInfo(k)) keys.add(k);
  }
  let left = 0;
  for (const k of keys) if (!hasRecord(stats, boxes, k) && !pending.has(k)) left++;
  return { left, total: keys.size };
}

// ---------------------------------------------------------------------------
// 記録（3.5）

/** カード1問の答えの記録 */
export interface AuxAnswerRecord {
  answer: AuxCardAnswer;
  /** srs_state・word_stats に書く qid と正誤（その回でその鍵の最初の答えの部分だけ。ドリルの id は書かない） */
  writes: { qid: string; ok: boolean }[];
  /** learning_events の1行（1問に1行。組み合わせの問題も1行。8節 J18） */
  event: LearningEvent;
}

/** 手書きの問題番号（索引の行 ID `教材ID:m問題番号` の番号） */
function manualNo(id: string): number | undefined {
  const m = /:m(\d+)$/.exec(id);
  return m ? Number(m[1]) : undefined;
}

/**
 * カード1問の答えから、送る記録を組む。
 * - target_type `aux-meaning`（11字）、target_id は最初の部分の鍵
 * - correct は全部の部分が正しいとき真。chosen は選んだ選択肢、format は `aux-card`、route は today／review／text
 * - 箱と正誤は、この回でその鍵の最初の答えの部分だけ進める（answeredKeys に入っている鍵は進めない）
 * - カードの中でドリルを出したときも、ドリルの id は書かない（ctx.drill に残すだけ）
 * 応答時間 ms は logEvent が付ける。
 */
export function auxAnswerRecord(
  q: AuxCardQuestion,
  chosen: number,
  opts: { route: AuxRoute; answeredKeys: ReadonlySet<string>; boxBefore: number | null },
): AuxAnswerRecord {
  const partOk = partCorrectness(q, chosen);
  const ok = partOk.length > 0 && partOk.every(Boolean);
  const keys = q.parts.map((p) => p.key);
  const seen = new Set(opts.answeredKeys);
  const first = keys.map((k) => {
    const f = !seen.has(k);
    seen.add(k);
    return f;
  });
  const writes = keys.flatMap((k, i) => (first[i] ? [{ qid: k, ok: partOk[i] }] : []));
  const ctx: Record<string, unknown> = { src: q.src, keys, partOk };
  if (q.sentence) ctx.text = q.sentence.textId;
  if (q.parts[0]?.tokenId) ctx.token = q.parts[0].tokenId;
  const no = q.src === "manual" ? manualNo(q.id) : undefined;
  if (no !== undefined) ctx.no = no;
  if (q.drill) ctx.drill = q.drill.id;
  ctx.choices = q.choices;
  ctx.box = opts.boxBefore;
  ctx.first = first[0] ?? false;
  return {
    answer: { questionId: q.id, keys, partOk, ok, first },
    writes,
    event: {
      area: "grammar",
      action: "answer",
      targetType: "aux-meaning",
      targetId: keys[0] ?? "",
      correct: ok,
      chosen: q.choices[chosen] ?? "",
      format: "aux-card",
      route: opts.route,
      ctx,
    },
  };
}

// ---------------------------------------------------------------------------
// 結果画面の進み（H）

export interface AuxGrowthRow {
  key: string;
  /** 答える前の箱（記録が無ければ null） */
  before: number | null;
  /** 答えたあとの箱（reviewTransition と同じ。期限前の正解は動かない） */
  after: number;
  ok: boolean;
}

/**
 * 結果画面の「進んだ意味」の材料。その回でその鍵の最初の答え（first）だけを、答える前の srs_state から
 * reviewTransition で進めた箱にする（送った記録を読み直さない）。鍵ごとに1行。
 */
export function growthOfAux(
  answers: readonly Pick<AuxCardAnswer, "keys" | "partOk" | "first">[],
  srs: Readonly<Record<string, AuxSrsLike>>,
  now: Date = new Date(),
): AuxGrowthRow[] {
  const out: AuxGrowthRow[] = [];
  const done = new Set<string>();
  for (const a of answers) {
    a.keys.forEach((k, i) => {
      if (!a.first[i] || done.has(k)) return;
      done.add(k);
      const e = srs[k] ?? null;
      const t = reviewTransition(e ? { box: e.box, next_review: e.next_review, last_review: e.last_review } : null, !!a.partOk[i], now);
      out.push({ key: k, before: e ? e.box : null, after: t.box, ok: !!a.partOk[i] });
    });
  }
  return out;
}

/** 一段上がった意味（前に記録があって箱が上がった）と、はじめての意味（前に記録が無い）の数 */
export function auxGrowthCounts(rows: readonly AuxGrowthRow[]): { promoted: number; started: number } {
  let promoted = 0;
  let started = 0;
  for (const r of rows) {
    if (r.before === null) started++;
    else if (r.after > r.before) promoted++;
  }
  return { promoted, started };
}

/** 成長の1行（「2つの意味が一段上へ・はじめての意味 3」。設計書 1.5 の例の形）。言えることが無ければ null */
export function auxGrowthLine(rows: readonly AuxGrowthRow[]): string | null {
  const { promoted, started } = auxGrowthCounts(rows);
  const bits: string[] = [];
  if (promoted > 0) bits.push(TODAY_GRAMMAR_TEXT.growthPromoted(promoted));
  if (started > 0) bits.push(TODAY_GRAMMAR_TEXT.growthStarted(started));
  return bits.length ? bits.join("・") : null;
}

/** 「進んだ意味」に並べる行（箱が上がったもの。はじめて答えた意味は箱0から数える） */
export function advancedRows(rows: readonly AuxGrowthRow[]): AuxGrowthRow[] {
  return rows.filter((r) => r.after > (r.before ?? 0));
}

// ---------------------------------------------------------------------------
// 今日の分を終えた印（8節 J20。端末だけ）

export interface TodayDone {
  /** 端末の日付（YYYY-MM-DD） */
  date: string;
  /** その日に答えた問題の数 */
  n: number;
  /** その日に一段上がった意味の数 */
  promoted: number;
}

/** 端末の日付（YYYY-MM-DD） */
export function localDateStamp(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 同じ日に2回目を終えたら足す。日が変わっていれば今回の分だけ */
export function mergeTodayDone(prev: TodayDone | null, add: { n: number; promoted: number }, now: Date = new Date()): TodayDone {
  const date = localDateStamp(now);
  if (prev && prev.date === date) return { date, n: prev.n + add.n, promoted: prev.promoted + add.promoted };
  return { date, n: add.n, promoted: add.promoted };
}
