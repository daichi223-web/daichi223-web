/**
 * 助動詞の意味のカード（2026-12-14。文法道場 段階1 W1。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 3.4）。
 *
 * 見本（src/mihon/bunpouMihon.ts）の純関数を本番の形にしたもの。問題は3つの出どころから作る。
 * - ドリル（drill）：道場の助動詞の単元の意味の問題（kind が imi）のうち、問う語と答えから語×意味の鍵が1つに決まるもの
 * - 手書き（manual）：教材の読解テストの手書きの問題（索引 AuxIndexRow の src が manual）。選択肢は書いたまま
 * - 自動（auto）：教材データの助動詞の連なり（索引 AuxIndexRow の src が auto）。選択肢は明快の名前で作る（buildAuxChoices）
 *
 * 答え合わせ（auxCardThread）の並び：
 * (1) 自分の答え・判定の一言（文法の台詞 lessonLine の drillCorrect／drillWrong）・連続正解のお褒め
 * (2) 解説：ドリルは explanation、手書きは解説を1文ずつ、自動は決め手の型と本文の手がかりだけ（要約文と手がかりの note は意味の吹き出しへ）
 * (3) 接続・活用（auxInfoFor。ChatFeedback の外の吹き出し）
 * 意味の一覧・短い見分け方・くわしく（2026-12-14 W1〜W3）は、2026-12-15 K1 で「意味の吹き出し」1つの形にまとめ、
 * src/lib/kobun/auxExplainGroups.ts（auxExplainParts）が組む（先生の指摘「一つの説明が長すぎる」「全体像を見せるのも大事」）。
 * 生徒の画面に「明快」「例文集」「見本」「手書き」「自動」の語を出さない（src/tests/auxCard.test.ts・auxExplainGroups.test.ts で検査する）。
 * 画面に出す新しい文（意味が1つの語の1文・決め手の行の言い方・自動の問い文）は下書き・教員未確認。
 *
 * 純関数。DOM・通信に触れない。単語データの大きな JSON は読まない。
 */
import type { GrammarDrill } from "@/lib/kobun/types";
import type { ChatBubble } from "@/lib/quiz/chatThread";
import type { TeacherId } from "@/lib/teachers";
import type { AuxIndexRow, AuxTextFile } from "@/lib/kobun/auxIndexTypes";
import { AUX_TABLE, GENERAL_MEANINGS } from "@/lib/kobun/auxTable";
import {
  auxKeyInfo,
  auxKeyOfAnswer,
  isAuxKey,
  isDistractorExcluded,
  meikaiGroupByKey,
  meikaiGroupOf,
  meikaiMeaningIndex,
  type MeikaiGroup,
} from "@/lib/kobun/auxKeys";
import { AUXILIARY_INFO } from "@/lib/kobun/auxiliaryInfo";
import { lessonLine } from "@/lib/teacherLessonLines";
import { isPoliteStage } from "@/lib/teacherTone";
import { streakPraise } from "@/lib/answerStreak";
import { splitSentences } from "@/lib/splitSentences";

export type AuxSource = "drill" | "manual" | "auto";

/** 問う語1つ */
export interface AuxCardPart {
  /** 本文の形 */
  form: string;
  /** 語×意味の鍵（jm:…） */
  key: string;
  tokenId?: string;
}

export interface AuxCardQuestion {
  /** 記録用：ドリルは drill.id、教材は AuxIndexRow.id */
  id: string;
  src: AuxSource;
  /** 問う語（手書きの組み合わせは2つ） */
  parts: AuxCardPart[];
  prompt: string;
  choices: string[];
  answerIndex: number;
  /** 教材の問題：本文の1文と前後の文、傍線 */
  sentence?: { textId: string; title: string; text: string; prev?: string; next?: string; span: [number, number] };
  /** ドリルの問題：ドリルの行（context・prompt・explanation をそのまま出す） */
  drill?: GrammarDrill;
  explain?: string;
  decider?: AuxIndexRow["decider"];
  /** 解説ページの単元 */
  topicId: string;
}

// ---------------------------------------------------------------------------
// 例文集の見分け方の文（例文集の意味の表と短い見分け方のデータは auxExplainGroups.ts が読む）

/** 生徒の画面に出さない内部の言い方（出典の本の名前・データの名前） */
const INTERNAL_WORDS = /明快|例文集|見本/;

/**
 * 例文集の decider_rule を画面に出す形にする。内部の言い方（「明快古典文法は…」）を含む文だけを外し、ほかの文は一字も変えない。
 * 2026-12-14 時点で当たるのは mashi-2 の最後の1文だけ（seed の文を直すかは W1 報告に書いた。seed は変えていない）。
 */
export function displayRule(rule: string): string {
  const ss = splitSentences(rule);
  const kept = ss.filter((s) => !INTERNAL_WORDS.test(s));
  return kept.length === ss.length ? rule : kept.join("");
}

// ---------------------------------------------------------------------------
// 共通

// FNV-1a（32bit）。同じ seed なら同じ値（readingTest.ts と同じ式。単語データを読まないよう、ここにも置く）
function hash(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
function seededOrder<T>(xs: T[], key: (x: T) => string, seed: string): T[] {
  return xs
    .map((x) => ({ x, h: hash(`${seed}|${key(x)}`) }))
    .sort((a, b) => a.h - b.h)
    .map((o) => o.x);
}

/** 鍵の明快の語（無ければ null） */
function groupOfKey(key: string): MeikaiGroup | null {
  const info = auxKeyInfo(key);
  return info ? meikaiGroupByKey(info.group) : null;
}

/** 本文の形から、その明快の語の中の AUX_TABLE の語の名前（「らる」「むず」）。決まらなければ語の最初の名前（auxExplainGroups.ts も使う） */
export function auxNameOf(g: MeikaiGroup, form: string): string {
  const e = AUX_TABLE.find((x) => x.forms.includes(form) && meikaiGroupOf(x) === g);
  return e?.name ?? Object.keys(g.auxNames)[0];
}

/** 組み合わせの選択肢（「完了・推量」）を語ごとに分ける。分けられなければ null（auxExplainGroups.ts も使う） */
export function splitChoice(choice: string, n: number): string[] | null {
  if (n <= 1) return [choice];
  const pieces = choice.split("・");
  return pieces.length === n ? pieces : null;
}

// ---------------------------------------------------------------------------
// 選択肢

/**
 * 自動の問題の選択肢を明快の名前で作る。
 * 正解の名前、同じ語のほかの明快の意味、同じ形のほかの語の明快の意味、一般の意味（過去・完了・推量・断定・打消・受身・使役・存続）の順で、
 * 名前が重ならず、正解やほかの誤答と明快の同じ意味に当たらないように誤答を3つ選ぶ。つ・ぬ の「並列」は誤答に使わない。
 * 並べ替えは seed で決まる（同じ種なら同じ並び）。鍵が無ければ空。
 */
export function buildAuxChoices(key: string, form: string, seed: string): { choices: string[]; answerIndex: number } {
  const info = auxKeyInfo(key);
  const g = info ? meikaiGroupByKey(info.group) : null;
  if (!info || !g) return { choices: [], answerIndex: -1 };
  const correct = info.meaning;
  const own = g.meanings.map((m) => m.name).filter((n) => n !== correct && !isDistractorExcluded(g.key, n));
  const homographs: string[] = [];
  for (const e of AUX_TABLE) {
    if (!e.forms.includes(form)) continue;
    const gx = meikaiGroupOf(e);
    if (!gx || gx.key === g.key) continue;
    for (const m of gx.meanings) if (!isDistractorExcluded(gx.key, m.name) && !homographs.includes(m.name)) homographs.push(m.name);
  }
  const pool = [...seededOrder(own, (x) => x, seed), ...seededOrder(homographs, (x) => x, seed), ...GENERAL_MEANINGS];
  const wrongs: string[] = [];
  const usedIdx = new Set<number>([info.meaningIndex]);
  for (const m of pool) {
    if (wrongs.length >= 3) break;
    if (m === correct || wrongs.includes(m)) continue;
    // 正解の語の中で、正解やほかの誤答と同じ明快の意味に当たる名前は並べない（む の 婉曲 と 仮定 など）
    const idx = meikaiMeaningIndex(g, m);
    if (idx !== null && usedIdx.has(idx)) continue;
    if (idx !== null) usedIdx.add(idx);
    wrongs.push(m);
  }
  const choices = seededOrder([correct, ...wrongs], (x) => x, seed);
  return { choices, answerIndex: choices.indexOf(correct) };
}

/**
 * 選択肢の2つ以上が、その明快の語の同じ意味に当たるか（真なら出さない）。
 * 手書き・ドリルの選択肢は書いたまま使うので、明快で1つにまとめた意味（婉曲 と 仮定 など）が並ぶ問題はこれで外す。
 */
export function choicesConflict(groupKey: string, choices: string[]): boolean {
  const g = meikaiGroupByKey(groupKey);
  if (!g) return false;
  const seen = new Set<number>();
  for (const c of choices) {
    const idx = meikaiMeaningIndex(g, c);
    if (idx === null) continue;
    if (seen.has(idx)) return true;
    seen.add(idx);
  }
  return false;
}

/** 組み合わせの問題で、2つの選択肢が語ごとに明快の同じ意味の組になるか */
function partsChoicesConflict(parts: AuxCardPart[], choices: string[]): boolean {
  const groups = parts.map((p) => groupOfKey(p.key));
  const seen = new Set<string>();
  for (const c of choices) {
    const pieces = splitChoice(c, parts.length);
    if (!pieces) continue;
    const idx = pieces.map((piece, i) => (groups[i] ? meikaiMeaningIndex(groups[i]!, piece) : null));
    if (idx.some((x) => x === null)) continue;
    const sig = idx.join(",");
    if (seen.has(sig)) return true;
    seen.add(sig);
  }
  return false;
}

// ---------------------------------------------------------------------------
// 問題を作る

/**
 * 索引の行から問題を作る。自動は問い文と選択肢をここで作り（選択肢の並びは seed で決まる）、手書きは書いたまま使う。
 * 作れないとき（鍵が一覧に無い・文が無い・傍線が合わない・選択肢が明快の同じ意味で重なる・正解が鍵と合わない）は null。
 */
export function questionFromRow(row: AuxIndexRow, file: AuxTextFile, seed: string): AuxCardQuestion | null {
  if (!row.parts.length || !row.parts.every((p) => isAuxKey(p.key))) return null;
  const text = file.sentences[row.sentenceId];
  if (text === undefined || text.slice(row.span[0], row.span[1]) !== row.spanText) return null;
  const at = file.order.indexOf(row.sentenceId);
  const prev = at > 0 ? file.sentences[file.order[at - 1]] : undefined;
  const next = at >= 0 && at + 1 < file.order.length ? file.sentences[file.order[at + 1]] : undefined;
  const parts: AuxCardPart[] = row.parts.map((p) => ({ form: p.form, key: p.key, ...(p.tokenId ? { tokenId: p.tokenId } : {}) }));
  const topicId = row.grammarRefId ?? auxKeyInfo(parts[0].key)!.topicId;
  const sentence = {
    textId: file.textId,
    title: file.title,
    text,
    ...(prev !== undefined ? { prev } : {}),
    ...(next !== undefined ? { next } : {}),
    span: row.span,
  };

  if (row.src === "auto") {
    if (parts.length !== 1) return null;
    const p = parts[0];
    const { choices, answerIndex } = buildAuxChoices(p.key, p.form, seed);
    if (choices.length < 3 || answerIndex < 0) return null;
    // 問い文は読解テストの自動問題の言い方から、傍線の番号を外したもの（下書き・教員未確認）
    const prompt =
      row.spanText !== p.form
        ? `傍線部「${row.spanText}」の中の${row.nth ?? ""}助動詞「${p.form}」の文法的意味として最も適当なものを選べ。`
        : `傍線部の助動詞「${p.form}」の文法的意味として最も適当なものを選べ。`;
    return { id: row.id, src: "auto", parts, prompt, choices, answerIndex, sentence, ...(row.decider ? { decider: row.decider } : {}), topicId };
  }

  // 手書き：書いたまま。選択肢が明快の同じ意味で重なる問題・正解が鍵と合わない問題は出さない
  const choices = row.choices ?? [];
  const answerIndex = row.answerIndex ?? -1;
  if (!row.prompt || choices.length < 2 || answerIndex < 0 || answerIndex >= choices.length) return null;
  if (parts.length === 1) {
    const g = groupOfKey(parts[0].key)!;
    if (choicesConflict(g.key, choices)) return null;
    if (meikaiMeaningIndex(g, choices[answerIndex]) !== auxKeyInfo(parts[0].key)!.meaningIndex) return null;
  } else {
    if (partsChoicesConflict(parts, choices)) return null;
    const pieces = splitChoice(choices[answerIndex], parts.length);
    if (!pieces) return null;
    const ok = parts.every((p, i) => meikaiMeaningIndex(groupOfKey(p.key)!, pieces[i]) === auxKeyInfo(p.key)!.meaningIndex);
    if (!ok) return null;
  }
  return {
    id: row.id,
    src: "manual",
    parts,
    prompt: row.prompt,
    choices,
    answerIndex,
    sentence,
    ...(row.explain ? { explain: row.explain } : {}),
    topicId,
  };
}

/** ドリルの問う語（context の【】、なければ問い文の「」）と答えから決まる鍵と形 */
function drillAuxMatch(drill: GrammarDrill): { key: string; form: string } | null {
  if (!/^jodoshi-/.test(drill.topicId) || drill.kind !== "imi") return null;
  const answers = (Array.isArray(drill.answer) ? drill.answer : [drill.answer]).filter((a): a is string => typeof a === "string" && !!a);
  if (!answers.length || !drill.choices?.length) return null;
  const forms = [
    ...[...(drill.context ?? "").matchAll(/【([^】]+)】/g)].map((m) => m[1]),
    ...[...drill.prompt.matchAll(/「([^」]+)」/g)].map((m) => m[1]),
  ];
  for (const form of forms) {
    const keys = answers.map((a) => auxKeyOfAnswer(form, a));
    const k = keys[0];
    if (!k || !keys.every((x) => x === k)) continue;
    // 選択肢の2つが明快の同じ意味に当たるドリルは結びつけない
    const g = groupOfKey(k);
    if (!g || choicesConflict(g.key, drill.choices)) return null;
    return { key: k, form };
  }
  return null;
}

/**
 * ドリルが結びつく語×意味の鍵（助動詞の単元の kind が imi のドリルで、問う語と答えから鍵が1つに決まり、
 * 選択肢の2つが明快の同じ意味に当たらないもの）。結びつかなければ null。
 * 本番の DB の行が seed と同じとは限らないので、画面でドリルを取ったときもこれでもう一度確かめる（設計書 3.2）。
 */
export function drillAuxKey(drill: GrammarDrill): string | null {
  return drillAuxMatch(drill)?.key ?? null;
}

/** ドリルからカードの問題を作る（選択肢・問い文・解説はドリルのまま）。結びつかなければ null */
export function questionFromDrill(drill: GrammarDrill): AuxCardQuestion | null {
  const m = drillAuxMatch(drill);
  if (!m || !drill.choices) return null;
  const answers = Array.isArray(drill.answer) ? drill.answer : [drill.answer];
  const answerIndex = drill.choices.findIndex((c) => answers.includes(c));
  if (answerIndex < 0) return null;
  return {
    id: drill.id,
    src: "drill",
    parts: [{ form: m.form, key: m.key }],
    prompt: drill.prompt,
    choices: drill.choices,
    answerIndex,
    drill,
    ...(drill.explanation ? { explain: drill.explanation } : {}),
    topicId: drill.topicId,
  };
}

/**
 * 部分ごとの正誤。1語の問題は [選んだ番号が正解か]。組み合わせの問題は、選んだ選択肢を語ごとに分け、
 * 語ごとに明快の同じ意味か（名前が同じか）で決める。分けられなければ全部 false。
 */
export function partCorrectness(q: AuxCardQuestion, chosen: number): boolean[] {
  if (chosen === q.answerIndex) return q.parts.map(() => true);
  if (q.parts.length <= 1) return q.parts.map(() => false);
  const picked = q.choices[chosen] !== undefined ? splitChoice(q.choices[chosen], q.parts.length) : null;
  const right = splitChoice(q.choices[q.answerIndex], q.parts.length);
  if (!picked || !right) return q.parts.map(() => false);
  return q.parts.map((p, i) => {
    if (picked[i] === right[i]) return true;
    const g = groupOfKey(p.key);
    const idx = g ? meikaiMeaningIndex(g, picked[i]) : null;
    return idx !== null && idx === auxKeyInfo(p.key)?.meaningIndex;
  });
}

// ---------------------------------------------------------------------------
// 接続・活用

/** 活用形の名前（接続の文の中で、区切りの無いまま次の語が続くところに「・」を入れるため） */
const FORM_NAMES = /(未然形|連用形|終止形|連体形|已然形|命令形)(?=[^\s・、/()（）])/g;

/**
 * 意味ごとに「 / 」で分けて書かれた文（例「体言・連体形 (断定) / 終止形ラ変連体形 (伝聞推定)」）から、
 * 印「(断定)」などのある1つを取り出し、印の括弧を外す。分かれていない文はそのまま。
 * 分かれているのに印の合う1つが無いときは undefined（取り出せない形の文は出さない。F1 B2）。
 */
function pickByMark(s: string | undefined, mark: string): string | undefined {
  if (!s || !s.includes(" / ")) return s;
  const hits = s.split(" / ").filter((x) => x.trimEnd().endsWith(mark));
  if (hits.length !== 1) return undefined;
  const picked = hits[0].trimEnd().slice(0, -mark.length).trimEnd();
  return picked || undefined;
}

/**
 * 接続・活用の1文（src/lib/kobun/auxiliaryInfo.ts の AUXILIARY_INFO。データは変えずに、明快の語の行で分けて引く）。
 * - 明快の語の名前に意味の札がある語（なり（断定）・なり（伝聞推定）など）は、文が「 / 」で意味ごとに分かれていれば、
 *   その意味の印「(断定)」「(伝聞推定)」のある方だけを取り出し、印の括弧は外して出す（F1 B2。V1 の画面の確かめで
 *   「(伝聞推定)」の印が残っていた）。取り出せないときは、その行（接続・活用）を出さない。
 *   活用の文は断定・伝聞推定の印が無い1つの文なので、なり（伝聞推定）では出さない（判断の分かれ目。W1 報告）
 * - 接続の文の中で、活用形の名前のすぐあとに区切りの無いまま次の語が続くところ（なり の「終止形ラ変連体形」）に、
 *   同じ文で使われている区切りの「・」を入れる（語は足さない。どの活用形に接続するかは変えない。F1 B2）
 * - たり（断定）：今のデータに値が無い（AUXILIARY_INFO.たり は完了の値）ので null（9節 T5）
 * - auxName がその鍵の語でなければ null
 */
export function auxInfoFor(key: string, auxName: string): string | null {
  const info = auxKeyInfo(key);
  const g = info ? meikaiGroupByKey(info.group) : null;
  if (!info || !g || !(auxName in g.auxNames)) return null;
  if (g.key === "たり（断定）") return null;
  const a = AUXILIARY_INFO[auxName];
  if (!a) return null;
  let connection = a.connection;
  let conjugationType = a.conjugationType;
  const tag = /（([^）]+)）$/.exec(g.key)?.[1];
  if (tag) {
    const mark = `(${tag})`;
    connection = pickByMark(connection, mark);
    if (conjugationType && !conjugationType.includes(" / ") && g.key === "なり（伝聞推定）") conjugationType = undefined;
    else conjugationType = pickByMark(conjugationType, mark);
  }
  if (connection) connection = connection.replace(FORM_NAMES, "$1・");
  if (!connection && !conjugationType) return null;
  const segs = [connection ? `接続：${connection}` : "", conjugationType ? `活用：${conjugationType}` : ""].filter(Boolean);
  return `「${auxName}」の${segs.join("\n")}`;
}

// ---------------------------------------------------------------------------
// 答え合わせ

/** 決め手の行の見出し（下書き・教員未確認。🔑 の吹き出しと、意味の吹き出しの「この文の決め手」で使う） */
export const AUX_DECIDER_HEADING = "この文の決め手";

/** 語1つ分の答え合わせ（組み合わせの問題は語ごとに1つ。最初の1つに判定と解説が入る） */
export interface AuxCardThreadGroup {
  /** ChatFeedback の見出しに出す語（「む・むず」など。明快の語の見出し） */
  lemma: string;
  /** この語の鍵 */
  key: string;
  /** ChatFeedback に渡す吹き出し（判定と解説。2語目以降は空） */
  bubbles: ChatBubble[];
  /** 接続・活用の1文（ChatFeedback の外で同じ見た目の吹き出しにする。無ければ出さない） */
  info?: string;
}

/** 意味が1つの語の1文（設計書 3.4 の例「「き」の意味は「過去」の1つ。」。下書き・教員未確認。意味の吹き出しの見出しに使う） */
export function singleMeaningLine(auxName: string, meaning: string): string {
  return `「${auxName}」の意味は「${meaning}」の1つ。`;
}

/**
 * 答え合わせの吹き出し（ChatFeedback に渡す）と、接続・活用の1文を、語ごとに組む。
 * 判定の一言は文法の台詞（ドリルと同じ drillCorrect／drillWrong。voice が false なら中立の「正解。」「正しくは「〜」。」）。
 * 意味の吹き出し（意味の全体・見分け方・この文の決め手）は auxExplainParts（auxExplainGroups.ts）が同じ語の並びで組む。
 */
export function auxCardThread(
  q: AuxCardQuestion,
  chosen: number,
  opts: { teacher: TeacherId; voice: boolean; streak?: number; stage?: number },
): AuxCardThreadGroup[] {
  const ok = chosen === q.answerIndex;
  const correctLabel = q.choices[q.answerIndex] ?? "";
  const say = lessonLine(ok ? "drillCorrect" : "drillWrong", { 正解: correctLabel }, `aux:${q.id}`, opts.teacher, opts.voice, opts.stage);
  const head: ChatBubble[] = [
    { side: "me", kind: "answer", text: q.choices[chosen] ?? "（無回答）" },
    { side: "teacher", kind: "verdict", text: say, verdict: ok ? "ok" : "ng" },
  ];
  const praise = ok ? streakPraise(opts.teacher, opts.streak, `aux:${q.id}`, opts.voice && !isPoliteStage(opts.teacher, opts.stage)) : null;
  if (praise) head.push({ side: "teacher", kind: "text", text: praise });

  // (2) 解説
  if (q.src === "drill") {
    const ex = (q.drill?.explanation ?? q.explain ?? "").trim();
    if (ex) head.push({ side: "teacher", kind: "text", text: ex });
  } else if (q.src === "manual") {
    for (const t of splitSentences(q.explain ?? "")) head.push({ side: "teacher", kind: "text", text: t });
  } else if (q.decider) {
    // 自動：決め手の型と本文の手がかり（cues の text）だけ。要約文と手がかりの note は意味の吹き出しの「この文」の最後へ（下書き・教員未確認の言い方）
    const cues = (q.decider.cues ?? []).map((c) => c.text?.trim()).filter((t): t is string => !!t);
    const cueText = cues.length ? `：${cues.map((t) => `「${t}」`).join("")}` : "";
    head.push({ side: "teacher", kind: "text", text: `🔑 ${AUX_DECIDER_HEADING}（${q.decider.type}）${cueText}` });
  }

  const groups: AuxCardThreadGroup[] = [];
  for (const p of q.parts) {
    const info = auxKeyInfo(p.key);
    const g = info ? meikaiGroupByKey(info.group) : null;
    if (!info || !g) continue;
    const infoLine = auxInfoFor(p.key, auxNameOf(g, p.form));
    groups.push({ lemma: g.label, key: p.key, bubbles: [], ...(infoLine ? { info: infoLine } : {}) });
  }

  if (!groups.length) return [{ lemma: q.parts[0]?.form ?? "", key: q.parts[0]?.key ?? "", bubbles: head }];
  return [{ ...groups[0], bubbles: head }, ...groups.slice(1)];
}
