/**
 * 助動詞の意味のカードの答え合わせを、意味の全体が見える吹き出しにまとめる組み立て（2026-12-15。文法道場 K1。画面 = AuxMeaningGroups.tsx）。
 *
 * 先生の指摘（「一つの説明が長すぎる」「文字数の多いコメントがある」「吹き出しはだして。全体像を見せるのも大事」）を受けて、
 * 今の「意味の一覧」（senses）・「短い見分け方」（distinguish）・「くわしく」（Kuwashiku）の3つを、1つの形にまとめる：
 * - 吹き出しの中に、その語（または文末・文中の側）の意味を**すべて**名前で並べる（全体像）
 * - 「この文」「あなたの答え」の意味だけ最初から開き、ほかは名前だけ（押すと開く）
 * - 開いた中身：短い見分け方（太字の1行）→ この文の決め手（自動の問題の要約文と手がかりの note。「この文」の意味だけ）
 *   → 意味の中の「くわしく ▸」（最初は閉じる。押すと長い見分け方＝例文集の decider_rule を1文ずつ）。
 *   7回目の画面確認（V6）で、けり の不正解で吹き出し1つが約1200pxになり「まだ長い」ため、長い見分け方を既定で閉じた（2026-12-15 主担当の決定）。
 *   接続・活用の吹き出しが出るときは、接続・活用の吹き出しに出る中身だけを述べる文を外す
 * - 選んだ答えがその語の意味に無いとき（けり の問題で「完了」など）は、最初の吹き出しの見出しのすぐ下に1行で知らせる（notice）
 * - む・むず、らむ、けむ は「文末」「文中」の2つの吹き出しに分け、正解と答えがどちらにあっても2つとも出す（主担当の決定・教員未確認）
 *
 * 文法の中身（意味の名前・判定・見分け方の文）はデータのまま使う。新しく足す文は見出し（AUX_EXPLAIN_HEADINGS）だけ。
 * 記録（語×意味の鍵・箱・logEvent）には触れない。純関数。DOM・通信に触れない。
 *
 * 例文集の意味の表（auxCardMeanings.json）と短い見分け方（auxShortDeciders.json）は、ここだけが読む（段B で auxCard.ts から移した。
 * corpusRowsFor・shortFor の式は auxCard.ts にあったものと同じ）。auxNameOf・splitChoice は auxCard.ts のものを使う。
 * auxCard.ts はこのファイルを import しない（循環を作らない）。画面は auxCardThread と auxExplainParts を同じ問題・同じ答えで呼び、語の並びで合わせる。
 */
import type { AuxIndexDecider } from "@/lib/kobun/auxIndexTypes";
import { auxKeyInfo, meikaiGroupByKey, meikaiMeaningIndex, type MeikaiGroup } from "@/lib/kobun/auxKeys";
import {
  AUX_DECIDER_HEADING,
  auxInfoFor,
  auxNameOf,
  displayRule,
  singleMeaningLine,
  splitChoice,
  type AuxCardQuestion,
} from "@/lib/kobun/auxCard";
import { splitSentences } from "@/lib/splitSentences";
import auxMeaningsData from "@/data/auxCardMeanings.json";
import auxShortData from "@/data/auxShortDeciders.json";

// ---------------------------------------------------------------------------
// 見出しと分け方（下書き・教員未確認）

/**
 * 吹き出しの1行目（見出し）。下書き・教員未確認。
 * - all：1つの吹き出しの語。今の「意味の一覧」の見出し（ChatFeedback の senses）と同じ言い方
 * - single：意味が1つの語。今の1文（singleMeaningLine）と同じ
 * - end・mid：む・むず、らむ、けむ の文末・文中（語は問題の語に合わせる：む／むず）
 */
export const AUX_EXPLAIN_HEADINGS = {
  all: (label: string, n: number) => `「${label}」の意味（全部で${n}つ）`,
  single: (auxName: string, meaning: string) => singleMeaningLine(auxName, meaning),
  end: (auxName: string) => `文末の「${auxName}」`,
  mid: (auxName: string) => `文中の「${auxName}」（下に語が続く）`,
  /** 開いた中身の「この文の決め手」の小見出し（🔑 の吹き出しと同じ言い方） */
  decider: AUX_DECIDER_HEADING,
  /** 選んだ答えがその語の意味に無いときの1行（語と答えは問題に合わせる）。下書き・教員未確認 */
  notMeaning: (answer: string, auxName: string) => `あなたの答え〈${answer}〉は「${auxName}」の意味にはありません。`,
} as const;

/**
 * 文末・文中で2つの吹き出しに分ける語（明快の語の名前 → 例文集の meaning_key）。主担当の決定（2026-12-15）・教員未確認。
 * ほかの語には広げない。明快で1つにまとめた意味（む の 仮定・婉曲＝mu-4・mu-5）は同じ側に置く。
 */
export const AUX_POSITION_SPLIT: Readonly<Record<string, { end: readonly string[]; mid: readonly string[] }>> = {
  "む・むず": { end: ["mu-1", "mu-2", "mu-3"], mid: ["mu-4", "mu-5"] },
  らむ: { end: ["ramu-1", "ramu-2"], mid: ["ramu-3"] },
  けむ: { end: ["kemu-1", "kemu-2"], mid: ["kemu-3"] },
};

// ---------------------------------------------------------------------------
// 型

/** 開いた中身の長い見分け方（例文集の行1つ） */
export interface AuxExplainRuleBlock {
  /** 明快で1つにまとめた意味の、行ごとの名前（例文集の意味の名前のまま。行が1つなら無し） */
  sub?: string;
  /** 例文集の decider_type */
  type: string;
  /** decider_rule を1文ずつ（内部の言い方を含む文と、接続・活用の吹き出しが出るときの接続だけの文は外す） */
  lines: string[];
}

/**
 * 意味1つの開いた中身。画面の並びは 短い見分け方 → この文の決め手 → 「くわしく ▸」（押すと長い見分け方）。
 * 意味を開いたときに最初に見えるのは短い見分け方とこの文の決め手まで。長い見分け方は意味ごとの「くわしく」で開く（最初は閉じる）。
 */
export interface AuxExplainBody {
  /** この文の決め手（自動の問題の「この文」の意味だけ。要約文と手がかりの note） */
  decider?: AuxIndexDecider;
  /** 短い見分け方（auxShortDeciders.json。明快で1つにまとめた意味は merged の文） */
  short?: { text: string; type: string };
  /** 長い見分け方（「くわしく」の中。最初は閉じる） */
  rules: AuxExplainRuleBlock[];
}

/** 吹き出しの中の意味1つ */
export interface AuxExplainMeaning {
  /** 明快の意味の名前 */
  label: string;
  /** 明快の語の中の意味の番号（g.meanings の位置） */
  index: number;
  current: boolean;
  chosen?: boolean;
  /** 最初から開くか（「この文」「あなたの答え」だけ。中身が無ければ false） */
  open: boolean;
  /** 開いた中身。無ければ null（「▸」を出さず名前だけ） */
  body: AuxExplainBody | null;
}

/** 吹き出し1つ */
export interface AuxExplainBalloon {
  /** all＝語の全部、end＝文末、mid＝文中 */
  side: "all" | "end" | "mid";
  heading: string;
  /** 見出しだけで足りる（意味が1つで中身も無い語）。画面は意味の行を並べない */
  headingOnly: boolean;
  /** 見出しのすぐ下の1行（選んだ答えがその語の意味に無いとき。最初の吹き出しだけ） */
  notice?: string;
  meanings: AuxExplainMeaning[];
}

/** 語1つ分（組み合わせの問題は語ごとに1つ） */
export interface AuxExplainPart {
  key: string;
  /** 明快の語の名前（「む・むず」） */
  group: string;
  balloons: AuxExplainBalloon[];
}

// ---------------------------------------------------------------------------
// データ（例文集の意味の表＝seed の生成物、短い見分け方＝AI の下書き・先生未確認）

/** 例文集の意味の1行（src/data/auxCardMeanings.json） */
export interface AuxCardMeaningRow {
  meaningKey: string;
  jodoshi: string;
  meaning: string;
  deciderRule: string;
  deciderType: string;
  sort: number;
}

interface AuxShortRow {
  meaningKey: string;
  type: string;
  short: string;
}
interface MergedShort {
  group: string;
  meikai: string;
  type: string;
  short: string;
}
const MEANING_ROWS = (auxMeaningsData as { rows: AuxCardMeaningRow[] }).rows;
const ROW_BY_KEY = new Map(MEANING_ROWS.map((r) => [r.meaningKey, r]));
const SHORT_DATA = auxShortData as unknown as { rows: AuxShortRow[]; merged?: MergedShort[] };
const SHORT_BY_KEY = new Map(SHORT_DATA.rows.map((r) => [r.meaningKey, r]));
const MERGED_SHORTS = SHORT_DATA.merged ?? [];

/** 明快の意味1つに当たる例文集の行（問うている語の行を先に。る・らる などは語の区別が無いので全部） */
function corpusRowsFor(g: MeikaiGroup, index: number, jodoshi: string | null): AuxCardMeaningRow[] {
  const from = g.meanings[index]?.from ?? [];
  const own = jodoshi ? from.filter((f) => f.jodoshi === jodoshi) : [];
  return (own.length ? own : from).map((f) => ROW_BY_KEY.get(f.key)).filter((r): r is AuxCardMeaningRow => !!r);
}

/** 明快の意味1つの短い見分け方（例文集の行が2つ以上なら、まとめた文 merged。行・文が無ければ null） */
function shortFor(g: MeikaiGroup, index: number, jodoshi: string | null): { text: string; type: string } | null {
  const rows = corpusRowsFor(g, index, jodoshi);
  if (!rows.length) return null;
  if (rows.length > 1) {
    const merged = MERGED_SHORTS.find((m) => m.group === g.key && m.meikai === g.meanings[index].name);
    if (merged) return { text: merged.short, type: merged.type };
  }
  const s = SHORT_BY_KEY.get(rows[0].meaningKey);
  return s ? { text: s.short, type: s.type } : null;
}

// ---------------------------------------------------------------------------
// 接続だけを述べる文

/**
 * 接続だけを述べる文か（接続・活用の吹き出しと重なるので、その吹き出しが出るときは外す）。
 * 外すのは、接続・活用の吹き出しに出る中身だけを述べる文に限る（2026-12-15 主担当の決定）：
 * 「接続は〜。」「〜に接続する。」「〜接続。」の形で、読点も括弧の注も無く、識別・区別などの一言も含まない文。
 * 読点のある文（「接続は連用形で、係助詞の結びにより…」）、括弧の注のある文（「接続は未然形（終止形接続の「まじ」と識別する）。」
 * 「終止形（ラ変型は連体形・撥音便無表記）接続。」＝吹き出しに出ない中身を含む）、接続で見分ける文（「まず接続で…」）は外さない。
 */
const SETSUZOKU_ONLY: readonly RegExp[] = [/^接続は[^、。]*。$/, /^[^、。]*に接続する。$/, /^[^、。]*接続。$/];
/** 吹き出しに出ない中身を含む印（括弧の注、識別・区別・判定の一言） */
const OTHER_CONTENT = /[（(]|識別|区別|見分|峻別|判定|確定/;
export function isSetsuzokuOnlySentence(s: string): boolean {
  const t = s.trim();
  return !OTHER_CONTENT.test(t) && SETSUZOKU_ONLY.some((re) => re.test(t));
}

// ---------------------------------------------------------------------------
// 組み立て

/** 明快の意味が文末・文中のどちらか（分ける語でなければ all） */
export function positionOfMeaning(g: MeikaiGroup, index: number): "all" | "end" | "mid" {
  const split = AUX_POSITION_SPLIT[g.key];
  if (!split) return "all";
  const keys = g.meanings[index]?.from.map((f) => f.key) ?? [];
  if (keys.length && keys.every((k) => split.end.includes(k))) return "end";
  if (keys.length && keys.every((k) => split.mid.includes(k))) return "mid";
  // 分け方の表に無い意味（データが変わったとき）。黙って落とさず、文末の側に入れる（テストで見つける）
  return "end";
}

/** 意味1つの開いた中身 */
function bodyOf(
  g: MeikaiGroup,
  index: number,
  jodoshi: string | null,
  opts: { decider?: AuxIndexDecider; infoShown: boolean },
): AuxExplainBody | null {
  const rows = corpusRowsFor(g, index, jodoshi);
  const rules: AuxExplainRuleBlock[] = rows.map((r) => {
    const lines = splitSentences(displayRule(r.deciderRule)).filter((s) => !(opts.infoShown && isSetsuzokuOnlySentence(s)));
    const block: AuxExplainRuleBlock = { type: r.deciderType, lines };
    if (rows.length > 1) block.sub = r.meaning;
    return block;
  });
  const short = shortFor(g, index, jodoshi);
  const nonEmptyRules = rules.filter((b) => b.lines.length > 0);
  if (!opts.decider && !short && !nonEmptyRules.length) return null;
  return {
    ...(opts.decider ? { decider: opts.decider } : {}),
    ...(short ? { short } : {}),
    rules: nonEmptyRules,
  };
}

/**
 * 語1つ分の吹き出しを組む（auxCardThread の語ごとの材料から）。
 * @param key 語×意味の鍵（この文の意味）
 * @param form 本文の形（見出しの語「む」「むず」を決める）
 * @param chosenIndex 間違えたとき選んだ明快の意味の番号（正解・決まらないときは null）
 * @param opts.decider この文の決め手（自動の問題の最初の語だけ）
 * @param opts.infoShown 同じ答え合わせに接続・活用の吹き出しが出るか（出るなら接続だけの文を外す）
 * @param opts.chosenOther 間違えて選んだ答えが、その語の意味のどれにも当たらないとき、その答え（見出しの下の1行に出す）
 */
export function auxExplainBalloons(
  key: string,
  form: string,
  chosenIndex: number | null,
  opts: { decider?: AuxIndexDecider; infoShown: boolean; chosenOther?: string },
): AuxExplainBalloon[] {
  const info = auxKeyInfo(key);
  const g = info ? meikaiGroupByKey(info.group) : null;
  if (!info || !g) return [];
  const cur = info.meaningIndex;
  const chosenIdx = chosenIndex !== null && chosenIndex !== cur ? chosenIndex : null;
  const auxName = auxNameOf(g, form);
  const meanings: AuxExplainMeaning[] = g.meanings.map((m, k) => {
    const body = bodyOf(g, k, info.jodoshi, { ...(k === cur && opts.decider ? { decider: opts.decider } : {}), infoShown: opts.infoShown });
    const it: AuxExplainMeaning = {
      label: m.name,
      index: k,
      current: k === cur,
      open: !!body && (k === cur || k === chosenIdx),
      body,
    };
    if (k === chosenIdx) it.chosen = true;
    return it;
  });

  // 選んだ答えがその語の意味に無いとき：最初の吹き出し（2つの語は文末の吹き出し）の見出しの下に1行
  const other = chosenIdx === null && opts.chosenOther ? opts.chosenOther : null;
  const notice = other ? { notice: AUX_EXPLAIN_HEADINGS.notMeaning(other, auxName) } : {};

  if (!AUX_POSITION_SPLIT[g.key]) {
    const single = g.meanings.length === 1;
    return [
      {
        side: "all",
        heading: single ? AUX_EXPLAIN_HEADINGS.single(auxName, g.meanings[0].name) : AUX_EXPLAIN_HEADINGS.all(g.label, g.meanings.length),
        headingOnly: single && !meanings[0].body,
        ...notice,
        meanings,
      },
    ];
  }
  // 文末・文中：正解と答えがどちらの側にあっても2つとも出す
  return (["end", "mid"] as const).map((side) => ({
    side,
    heading: side === "end" ? AUX_EXPLAIN_HEADINGS.end(auxName) : AUX_EXPLAIN_HEADINGS.mid(auxName),
    headingOnly: false,
    ...(side === "end" ? notice : {}),
    meanings: meanings.filter((m) => positionOfMeaning(g, m.index) === side),
  }));
}

/**
 * 問題と答えから、語ごとの吹き出しを組む（auxCardThread と同じ語の並び・同じ「あなたの答え」の決め方）。
 * 組み合わせの問題は、選んだ選択肢を語ごとに分けて、語ごとに「あなたの答え」を決める。決め手は最初の語だけ。
 */
export function auxExplainParts(q: AuxCardQuestion, chosen: number): AuxExplainPart[] {
  const ok = chosen === q.answerIndex;
  const picked = ok ? null : q.choices[chosen] !== undefined ? splitChoice(q.choices[chosen], q.parts.length) : null;
  const out: AuxExplainPart[] = [];
  q.parts.forEach((p, i) => {
    const info = auxKeyInfo(p.key);
    const g = info ? meikaiGroupByKey(info.group) : null;
    if (!info || !g) return;
    const chosenIndex = picked ? meikaiMeaningIndex(g, picked[i]) : null;
    const infoShown = !!auxInfoFor(p.key, auxNameOf(g, p.form));
    // 選んだ答え（組み合わせの問題はその語の分）が、その語の意味のどれにも当たらないとき
    const chosenOther = picked && chosenIndex === null && picked[i] ? picked[i] : undefined;
    const balloons = auxExplainBalloons(p.key, p.form, chosenIndex, {
      ...(i === 0 && q.decider ? { decider: q.decider } : {}),
      infoShown,
      ...(chosenOther ? { chosenOther } : {}),
    });
    out.push({ key: p.key, group: g.key, balloons });
  });
  return out;
}

// ---------------------------------------------------------------------------
// 既定で見えるもの（行数・高さの上限を確かめるため。画面 AuxMeaningGroups.tsx と同じ並び）

/** 既定で見える1かたまり */
export interface AuxExplainVisibleRow {
  /** heading＝見出し、notice＝見出しの下の1行、meaning＝意味の名前の行（押せる行。開いた意味で長い見分け方があれば、
   *  同じ行の右端に「くわしく ▸」のボタン＝detail が true）、short＝短い見分け方、decider＝この文の決め手（小見出しつきの要約文）、cue＝手がかり */
  kind: "heading" | "notice" | "meaning" | "short" | "decider" | "cue";
  text: string;
  detail?: boolean;
}

/**
 * 吹き出し1つで、最初に見えるもの（「この文」「あなたの答え」の意味だけ開き、意味の中の「くわしく」は閉じた状態）。
 * 開いた意味：意味の行（右端に「くわしく ▸」）→ 短い見分け方 → この文の決め手（要約文・手がかり）。長い見分け方は見えない。
 */
export function auxExplainDefaultRows(b: AuxExplainBalloon): AuxExplainVisibleRow[] {
  const rows: AuxExplainVisibleRow[] = [{ kind: "heading", text: b.heading }];
  if (b.notice) rows.push({ kind: "notice", text: b.notice });
  if (b.headingOnly) return rows;
  for (const m of b.meanings) {
    const opened = m.open && !!m.body;
    rows.push({ kind: "meaning", text: m.label, ...(opened && m.body!.rules.length ? { detail: true } : {}) });
    if (!opened) continue;
    if (m.body!.short) rows.push({ kind: "short", text: m.body!.short.text });
    if (m.body!.decider) {
      rows.push({ kind: "decider", text: `${AUX_EXPLAIN_HEADINGS.decider}　${m.body!.decider.summary}` });
      for (const c of m.body!.decider.cues) rows.push({ kind: "cue", text: `${c.text ? `「${c.text}」` : ""}${c.note}` });
    }
  }
  return rows;
}

/**
 * 390×844 の画面（iPhone の幅）での、吹き出し1つの高さの見積もり（px）。テストで上限を確かめるためのもので、画面の計測ではない。
 * 文字の幅は AuxMeaningGroups.tsx の大きさから：吹き出しの中は約 261px、開いた中身は左に下げて約 241px（12px の文字で約20字）。
 * 意味の行は押せる高さ 44px。文の行は 12〜12.5px・行の高さ 1.375 で約 17px。型の札は約3字分。
 */
export const AUX_EXPLAIN_LAYOUT_390 = {
  chromePx: 33,
  headingCpl: 22,
  bodyCpl: 20,
  meaningRowPx: 44,
  linePx: 17,
  tagChars: 3,
  gapPx: 4,
} as const;

export function estimateAuxBalloonPx(b: AuxExplainBalloon): { px: number; textLines: number } {
  const L = AUX_EXPLAIN_LAYOUT_390;
  const lines = (t: string, cpl: number) => Math.max(1, Math.ceil([...t].length / cpl));
  let px = L.chromePx;
  let textLines = 0;
  for (const r of auxExplainDefaultRows(b)) {
    if (r.kind === "meaning") {
      px += L.meaningRowPx;
      textLines += 1;
      continue;
    }
    const cpl = r.kind === "heading" || r.kind === "notice" ? L.headingCpl : L.bodyCpl;
    const extra = r.kind === "short" || r.kind === "decider" || r.kind === "cue" ? L.tagChars : 0;
    const n = lines(r.text + "＿".repeat(extra), cpl);
    textLines += n;
    px += n * L.linePx + (r.kind === "heading" ? 0 : L.gapPx);
  }
  return { px: Math.round(px), textLines };
}
