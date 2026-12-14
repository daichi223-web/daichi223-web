/**
 * 今日の文法の取得と組み立て（2026-12-14。文法道場 段階1 W3。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 3.2〜3.4）。
 *
 *   loadAuxManifest・loadAuxTextFile … 問題の候補の索引（public/bunpou/jodoshi/。scripts/build-aux-index.ts の生成物）を読む。覚えておく
 *   loadTodayGrammarPlan            … 今日の文法の1回分（入力を60秒覚える。道場ホームと今日の文法の画面で同じ結果を使う）。
 *                                     2026-12-14 S2 の X1 で範囲（range）を受けるようにした
 *   buildTodaySession               … 1回分からドリルの本体とカードの問題を組む
 *   buildDojoRangeSession           … 範囲の1回分（単元の範囲・全部は上の2つ、教材の範囲は buildTextScopeSession）
 *   buildAuxQuestionsForKeys        … 鍵の箱から出どころを決めてカードの問題を作る（復習 W4 も使う）
 *   listTextScopes・buildTextScopeSession … 教材で絞る（公開中の教材だけ）
 *   readTodayDone・writeTodayDone・readLastText・writeLastText … 端末の道しるべ
 * 決め方そのものは todayGrammar.ts の純関数。ここは通信と端末だけ。
 */
import type { GrammarDrill } from "@/lib/kobun/types";
import type { AuxIndexRow, AuxManifest, AuxTextFile } from "@/lib/kobun/auxIndexTypes";
import { fetchJsonAsset } from "@/lib/fetchJson";
import {
  fetchDrillIndex,
  fetchDrillsByIdsOrThrow,
  fetchDrillsForTopics,
  loadAuxManifest as loadAuxManifestShared,
  publishedAuxTexts,
  type DrillIndexRow,
} from "@/lib/kobun/dojoData";
import { EMPTY_SNAPSHOT, loadLearningSnapshot, type LearningSnapshot } from "@/lib/learningSnapshot";
import { learningVersion } from "@/lib/learningVersion";
import { readDojoStartPoint } from "@/lib/kobun/dojoLocal";
import { DOJO_RANGE_DEFAULT, type DojoRange } from "@/lib/kobun/dojoRange";
import { topicMetaFromIndex } from "@/lib/kobun/grammarTopicMeta";
import { questionFromRow, type AuxCardQuestion } from "@/lib/kobun/auxCard";
import { STORAGE_KEYS } from "@/lib/storageKeys";
import {
  assembleAuxQuestions,
  auxDrillWants,
  auxSourcesOf,
  boxesOfSnapshot,
  dueDrillIdsOf,
  planTextScope,
  planTodayGrammar,
  srsMapOf,
  textScopeProgress,
  type AuxSrsLike,
  type TodayDone,
  type TodayGrammarPlan,
  type TodayGrammarRangePlan,
} from "@/lib/kobun/todayGrammar";

const AUX_BASE = "/bunpou/jodoshi";
/** 1回分を覚えておく時間（learningSnapshot と同じ） */
const PLAN_TTL_MS = 60_000;

// ---------------------------------------------------------------------------
// 索引

/**
 * 目録（public/bunpou/jodoshi/index.json）。読めたら覚える。読めなければ例外（次の呼び出しで取り直す）。
 * 2026-12-14 F1：復習の数え方も使うので、本体は dojoData.ts に移した（ここは同じ関数を書き出し直すだけ）。
 */
export const loadAuxManifest = loadAuxManifestShared;
/** 公開中の教材（読解のホームと同じ条件。全部見られる端末・公開の表が無いときは null＝全部） */
const publishedTexts = publishedAuxTexts;

const textFileCache = new Map<string, Promise<AuxTextFile>>();

function isTextFile(v: unknown, textId: string): v is AuxTextFile {
  const f = v as AuxTextFile | null;
  return !!f && f.schema === 1 && f.textId === textId && Array.isArray(f.rows) && Array.isArray(f.order) && typeof f.sentences === "object";
}

/** 教材ごとのファイル（public/bunpou/jodoshi/<教材ID>.json）。読めたら覚える。読めなければ例外 */
export function loadAuxTextFile(textId: string): Promise<AuxTextFile> {
  const hit = textFileCache.get(textId);
  if (hit) return hit;
  const p = fetchJsonAsset<unknown>(`${AUX_BASE}/${encodeURIComponent(textId)}.json`).then((r) => {
    if (!r.ok) throw new Error(`aux text ${textId}: ${r.kind}`);
    if (!isTextFile(r.data, textId)) throw new Error(`aux text ${textId}: bad shape`);
    return r.data;
  });
  textFileCache.set(textId, p);
  p.catch(() => {
    if (textFileCache.get(textId) === p) textFileCache.delete(textId);
  });
  return p;
}

// ---------------------------------------------------------------------------
// 今日の文法の1回分

/**
 * 1回分を決める入力（2026-12-14 S2 の X1 から、計画は覚えず入力だけを覚える。範囲を変えたら古い計画が返らないように）。
 * snapshotOk＝学習の記録が読めたか（読めなかったときは EMPTY_SNAPSHOT で続け、その中身は覚えない＝次に取り直す）
 */
interface TodayContext {
  index: DrillIndexRow[];
  manifest: AuxManifest | null;
  published: Set<string> | null;
  snapshot: LearningSnapshot;
  snapshotOk: boolean;
}

let ctxCache: { ctx: TodayContext; at: number; version: number } | null = null;
let ctxInflight: { promise: Promise<TodayContext>; version: number } | null = null;

function loadTodayContext(opts?: { fresh?: boolean }): Promise<TodayContext> {
  const version = learningVersion();
  if (!opts?.fresh && ctxCache && ctxCache.version === version && Date.now() - ctxCache.at < PLAN_TTL_MS) {
    return Promise.resolve(ctxCache.ctx);
  }
  if (!opts?.fresh && ctxInflight && ctxInflight.version === version) return ctxInflight.promise;
  const promise = (async () => {
    let snapshotOk = true;
    const [index, snapshot, manifest, published] = await Promise.all([
      fetchDrillIndex(),
      // 学習の記録が読めないときは、記録なしとして問題を出す（単語の startTodaySession と同じ。設計 7節 F2）
      loadLearningSnapshot(opts?.fresh ? { fresh: true } : undefined).catch((e) => {
        console.warn("[today] learning snapshot load failed:", e);
        snapshotOk = false;
        return EMPTY_SNAPSHOT;
      }),
      // 索引が読めないときは、鍵の候補を作らずドリルだけで組む（助動詞の意味のドリルもドリルのまま出る）
      loadAuxManifest().catch((e) => {
        console.warn("[today] aux index load failed:", e);
        return null;
      }),
      publishedTexts(),
    ]);
    const ctx: TodayContext = { index, manifest, published, snapshot, snapshotOk };
    if (snapshotOk && learningVersion() === version) ctxCache = { ctx, at: Date.now(), version };
    return ctx;
  })();
  ctxInflight = { promise, version };
  const clear = () => {
    if (ctxInflight?.promise === promise) ctxInflight = null;
  };
  promise.then(clear, clear);
  return promise;
}

/** 入力から1回分を決める（範囲を問わず毎回。純関数で軽い）。answered＝この画面で答えた qid（F2） */
function planOf(ctx: TodayContext, range: DojoRange, answered?: ReadonlySet<string>): TodayGrammarRangePlan {
  return planTodayGrammar({
    index: ctx.index,
    manifest: ctx.manifest,
    published: ctx.published,
    snapshot: ctx.snapshot,
    startPoint: readDojoStartPoint()?.topicId ?? null,
    // 最後に開いた単元で、いまの単元を動かさない（範囲が生徒の選択を表すため。設計 7節 F3）。lastTopic は一覧の行にだけ使う
    lastTopic: null,
    topicTitle: (id) => topicMetaFromIndex(id)?.title,
    range,
    ...(answered ? { answered } : {}),
  });
}

/**
 * 今日の文法の1回分（失敗したら例外）。入力（索引・学習の記録・目録・公開中の教材）を60秒覚える（回答を記録したら捨てる。learningVersion）。
 * fresh: 覚えた中身を使わずに、学習の記録から取り直す。
 * range: 問題の範囲（省略時は全部＝今までと同じ。画面は readDojoRange() を渡す）。
 *   教材の範囲のときは items が空で、rangeLeft・rangeTotal はその教材の鍵で数える（教材が読めない・公開中でなければ 0）。
 *   問題は buildDojoRangeSession（または buildTextScopeSession）で組む。
 * 学習の記録が読めないときは、記録なしとして決める（例外にしない。設計 7節 F2）。
 */
export async function loadTodayGrammarPlan(opts?: {
  fresh?: boolean;
  range?: DojoRange;
  /** この画面を開いている間に答えた qid（ドリルの id と語×意味の鍵）。書き込みが返る前でも新しい問題に数えない（F2。PlanInput.answered） */
  answered?: ReadonlySet<string>;
}): Promise<TodayGrammarRangePlan> {
  const range = opts?.range ?? DOJO_RANGE_DEFAULT;
  const ctx = await loadTodayContext(opts?.fresh ? { fresh: true } : undefined);
  const plan = planOf(ctx, range, opts?.answered);
  if (range.kind !== "text") return plan;
  const p = await textProgressOf(range.textId, ctx, opts?.answered).catch(() => null);
  return p ? { ...plan, rangeLeft: p.left, rangeTotal: p.total } : plan;
}

/** 教材の範囲の進み（公開中でない・目録に無い・読めないときは null） */
async function textProgressOf(textId: string, ctx: TodayContext, answered?: ReadonlySet<string>): Promise<{ left: number; total: number } | null> {
  if (!ctx.manifest?.texts[textId] || (ctx.published && !ctx.published.has(textId))) return null;
  const file = await loadAuxTextFile(textId);
  return textScopeProgress(usableRows(file, "progress"), ctx.snapshot, answered);
}

/** 教材のファイルの行のうち、問題にできる行（questionFromRow が null でないもの） */
function usableRows(file: AuxTextFile, seed: string): AuxIndexRow[] {
  return file.rows.filter((r) => questionFromRow(r, file, `${seed}|${r.id}`) !== null);
}

/**
 * 範囲の1回分を組む（2026-12-14 S2 の X1。X2 の問題の画面が使う）。失敗したら例外。
 * - 単元の範囲・全部：loadTodayGrammarPlan({ range }) と buildTodaySession（今の今日の文法と同じ組み方）
 * - 教材の範囲：buildTextScopeSession（今の「教材で絞る」と同じ。公開中でない・目録に無い教材は TextScopeUnavailableError）。
 *   plan は期日の数（dueToday）などのために全部と同じ入力で決め、rangeLeft・rangeTotal は教材の鍵で数える
 * exclude・seed は教材の範囲だけに使う（もう1回で前の回の行を後回しにする）。
 */
export async function buildDojoRangeSession(
  range: DojoRange,
  opts?: { fresh?: boolean; exclude?: ReadonlySet<string>; seed?: string; answered?: ReadonlySet<string> },
): Promise<{ plan: TodayGrammarRangePlan; session: TodaySession; textTitle?: string }> {
  const plan = await loadTodayGrammarPlan({ fresh: opts?.fresh, range, answered: opts?.answered });
  if (range.kind !== "text") return { plan, session: await buildTodaySession(plan, opts?.answered ? { answered: opts.answered } : undefined) };
  const s = await buildTextScopeSession(range.textId, { exclude: opts?.exclude, seed: opts?.seed, answered: opts?.answered });
  const { title, rangeLeft, rangeTotal, ...session } = s;
  return { plan: { ...plan, rangeLeft, rangeTotal }, session, textTitle: title };
}

/** 1回分の中身（画面が使う） */
export interface TodaySession {
  /** ドリルの段（出す順） */
  drills: GrammarDrill[];
  /** 間違えたときの「一段手前」の候補（ドリルの単元のドリル全部。取れなければ空） */
  supportBank: GrammarDrill[];
  /** カードの段（出す順） */
  cards: AuxCardQuestion[];
  /** 答える前の箱と srs_state（カードの鍵だけ） */
  boxes: Record<string, number>;
  srs: Record<string, AuxSrsLike>;
}

/**
 * 1回分から、ドリルの本体とカードの問題を組む（失敗したら例外）。
 * answered＝この画面で答えた qid（省略できる。2026-12-15 F2 の6回目の確認 ② の残り）。カードを作るとき、
 * 答えた鍵が別の語にある組み合わせの先生の問題と、答えたドリルは、ほかの出どころで作れないときだけ使う
 */
export async function buildTodaySession(plan: TodayGrammarPlan, opts?: { answered?: ReadonlySet<string> }): Promise<TodaySession> {
  const ctx = await loadTodayContext();
  const drillIds = plan.items.filter((x) => x.kind === "drill").map((x) => x.key);
  const auxKeys = plan.items.filter((x) => x.kind === "aux").map((x) => x.key);
  const boxes = boxesOfSnapshot(ctx.snapshot, auxKeys);
  const srs = srsMapOf(ctx.snapshot, auxKeys);
  const topicIds = [...new Set(plan.items.filter((x) => x.kind === "drill").map((x) => x.topicId))];
  // カードには、同じ回のドリルの段のドリルと、期日の来ているドリルを使わない（F1 N1。復習と同じ考え方）。
  // 今日の文法のドリルの段には鍵に結びつくドリルが入らない（buildTodayCandidates が鍵の候補にまとめる）ので、
  // 同じ回の中で重なることは今の作りでは起きないが、期日のドリルは復習の画面にドリルとしても出るので避ける
  const avoidDrillIds = new Set([...drillIds, ...dueDrillIdsOf(ctx.snapshot), ...(opts?.answered ?? [])]);
  const deferKeys = opts?.answered && opts.answered.size > 0 ? opts.answered : undefined;
  const [drills, supportBank, cards] = await Promise.all([
    fetchDrillsByIdsOrThrow(drillIds),
    topicIds.length ? fetchDrillsForTopics(topicIds) : Promise.resolve([]),
    buildAuxQuestionsForKeys(auxKeys, boxes, { avoidDrillIds, ...(deferKeys ? { deferKeys } : {}) }),
  ]);
  return { drills, supportBank, cards, boxes, srs };
}

// ---------------------------------------------------------------------------
// カードの問題（3.4）

/**
 * 鍵ごとに、箱から出どころの段を決めて（stageFor・sourceOrder）カードの問題を1つ作る。並びは keys のまま。
 * 決め方は todayGrammar.ts の assembleAuxQuestions（代わりの順・2語目の扱い・教材を試す上限はそちらのコメント）。
 * ここは目録・公開中の教材・ドリルの取得と、教材のファイルの読み込みだけ。
 * 出どころが1つも無い鍵（目録・公開中の教材・DB のドリルで見て）は飛ばす。それ以外の鍵は必ず1問作られる（F1 B1）。
 * 失敗したら例外（ドリルの取得）。教材のファイルが読めないときは、その教材を飛ばす。
 * avoidDrillIds＝カードに使わないドリルの id（省略できる。F1 N1。扱いは assembleAuxQuestions のコメント）。
 * deferKeys＝後回しにする鍵（省略できる。F2。この画面で答えた鍵。扱いは AuxQuestionDeps.deferKeys のコメント）。
 */
export async function buildAuxQuestionsForKeys(
  keys: string[],
  boxes: Record<string, number>,
  opts?: { seed?: string; avoidDrillIds?: ReadonlySet<string>; deferKeys?: ReadonlySet<string> },
): Promise<AuxCardQuestion[]> {
  if (!keys.length) return [];
  const seed = opts?.seed ?? String(Date.now());
  const [manifest, published, index] = await Promise.all([
    loadAuxManifest().catch(() => null),
    publishedTexts(),
    fetchDrillIndex(),
  ]);
  const drillIdSet = new Set(index.map((r) => r.id));
  const sourcesByKey = new Map(keys.map((key) => [key, auxSourcesOf(manifest, key, published, drillIdSet)]));
  const avoidDrillIds = opts?.avoidDrillIds;
  const wantDrills = [...new Set(keys.flatMap((key) => auxDrillWants(key, sourcesByKey.get(key)!, seed, avoidDrillIds)))];
  const drills = wantDrills.length ? await fetchDrillsByIdsOrThrow(wantDrills) : [];
  return assembleAuxQuestions(keys, boxes, {
    sourcesOf: (key) => sourcesByKey.get(key)!,
    drillById: new Map(drills.map((d) => [d.id, d])),
    loadText: (textId) => loadAuxTextFile(textId).catch(() => null),
    seed,
    ...(avoidDrillIds ? { avoidDrillIds } : {}),
    ...(opts?.deferKeys ? { deferKeys: opts.deferKeys } : {}),
  });
}

// ---------------------------------------------------------------------------
// 教材で絞る（G）

/** 教材で絞るシートに並べる教材（公開中だけ。前に選んだ教材を先頭に。並びは目録のまま）。失敗したら例外 */
export async function listTextScopes(): Promise<{ textId: string; title: string; source?: string; count: number }[]> {
  const [manifest, published] = await Promise.all([loadAuxManifest(), publishedTexts()]);
  const list = Object.entries(manifest.texts)
    .filter(([id, t]) => (!published || published.has(id)) && t.auto + t.manual > 0)
    .map(([textId, t]) => ({ textId, title: t.title, ...(t.source ? { source: t.source } : {}), count: t.auto + t.manual }));
  const last = readLastText();
  const at = last ? list.findIndex((x) => x.textId === last) : -1;
  if (at > 0) list.unshift(...list.splice(at, 1));
  return list;
}

/** 教材で絞るで指定された教材が、公開中でない・目録に無い（通信の失敗とは分けて、画面は「出せる問題がない」にする。F1 B4） */
export class TextScopeUnavailableError extends Error {
  readonly textId: string;
  constructor(textId: string) {
    super(`text not available: ${textId}`);
    this.name = "TextScopeUnavailableError";
    this.textId = textId;
  }
}

/**
 * 教材で絞った1回分（その教材の助動詞の意味だけ。ドリルは出さない）。失敗したら例外。
 * 公開中でない教材・目録に無い教材は TextScopeUnavailableError にする。exclude＝前の回で出した行（もう1回で後回しにする）。
 * 問題が1つ以上できたときだけ、その教材を「前に選んだ教材」（writeLastText）に覚える（F1 B4。出せなかった教材は覚えない）。
 * 2026-12-14 S2 の X1：学習の記録が読めないときは記録なしとして組む（設計 7節 F2）。rangeLeft・rangeTotal＝その教材の鍵の進み
 * （textScopeProgress。答える前の記録で数える）。
 */
export async function buildTextScopeSession(
  textId: string,
  opts?: { exclude?: ReadonlySet<string>; seed?: string; answered?: ReadonlySet<string> },
): Promise<TodaySession & { title: string; rangeLeft: number; rangeTotal: number }> {
  const [manifest, published, snapshot] = await Promise.all([
    loadAuxManifest(),
    publishedTexts(),
    loadLearningSnapshot().catch((e) => {
      console.warn("[today] learning snapshot load failed:", e);
      return EMPTY_SNAPSHOT;
    }),
  ]);
  if (!manifest.texts[textId] || (published && !published.has(textId))) throw new TextScopeUnavailableError(textId);
  const file = await loadAuxTextFile(textId);
  const seed = opts?.seed ?? String(Date.now());
  const byId = new Map<string, AuxCardQuestion>();
  const rows: AuxIndexRow[] = [];
  for (const r of file.rows) {
    const q = questionFromRow(r, file, `${seed}|${r.id}`);
    if (!q) continue;
    byId.set(r.id, q);
    rows.push(r);
  }
  const items = planTextScope({ rows, snapshot, seed, exclude: opts?.exclude, answered: opts?.answered });
  const cards = items.flatMap((x) => (x.kind === "aux" && x.rowId && byId.has(x.rowId) ? [byId.get(x.rowId)!] : []));
  const keys = [...new Set(cards.flatMap((c) => c.parts.map((p) => p.key)))];
  if (cards.length) writeLastText(textId);
  const progress = textScopeProgress(rows, snapshot, opts?.answered);
  return {
    drills: [],
    supportBank: [],
    cards,
    boxes: boxesOfSnapshot(snapshot, keys),
    srs: srsMapOf(snapshot, keys),
    title: file.title,
    rangeLeft: progress.left,
    rangeTotal: progress.total,
  };
}

// ---------------------------------------------------------------------------
// 端末の道しるべ（8節 J20）

/** 今日の文法を終えた日と、その日の数（日付を問わず、置いてある値。今日かどうかは呼び出し側が localDateStamp と比べる） */
export function readTodayDone(): TodayDone | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.dojoTodayDone);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<TodayDone> | null;
    if (!v || typeof v.date !== "string" || typeof v.n !== "number" || typeof v.promoted !== "number") return null;
    return { date: v.date, n: v.n, promoted: v.promoted };
  } catch {
    return null;
  }
}

export function writeTodayDone(v: TodayDone): void {
  try {
    localStorage.setItem(STORAGE_KEYS.dojoTodayDone, JSON.stringify(v));
  } catch {
    /* 保存できなくても学習は続ける */
  }
}

/** 教材で絞るで最後に選んだ教材（無ければ null） */
export function readLastText(): string | null {
  try {
    const v = localStorage.getItem(STORAGE_KEYS.dojoLastText);
    return v && /^[\w-]+$/.test(v) ? v : null;
  } catch {
    return null;
  }
}

export function writeLastText(textId: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.dojoLastText, textId);
  } catch {
    /* 保存できなくても学習は続ける */
  }
}
