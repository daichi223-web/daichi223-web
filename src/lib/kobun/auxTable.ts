/**
 * 助動詞の意味の一覧（AUX_TABLE）と、意味の名前のそろえ方（2026-12-14。文法道場 段階1 W1）。
 *
 * もとは readingTest.ts の中にあった表と関数を、そのまま移したもの（中身は1文字も変えていない）。
 * readingTest.ts は単語データの大きな JSON（kobunQ.v2.slim.json）を読むので、助動詞の意味のカード・今日の文法など
 * 単語データの要らない画面はこちらを使う（読み込みを軽くするため）。readingTest.ts も同じ名前で出し直している。
 *
 * 純関数とデータだけ。DOM に触れない。
 */
import { grammarMeaningLabel } from "@/lib/kobun/grammarMeaningLabel";

// ---------------------------------------------------------------------------
// 助動詞の意味の一覧（出典＝文法道場の単元 public/grammar/jodoshi-*.json の「意味」の表）。
// forms はその助動詞の活用した形（本文の形からどの助動詞かを決めるのに使う）。
// 同じ形で意味の違う助動詞（なり＝断定／伝聞推定、ぬ＝完了／ず の連体形 など）は別の行。

export interface AuxEntry {
  /** 表示名（問い文には本文の形を出す） */
  name: string;
  meanings: string[];
  forms: string[];
}

export const AUX_TABLE: AuxEntry[] = [
  { name: "き", meanings: ["過去"], forms: ["せ", "き", "し", "しか"] },
  { name: "けり", meanings: ["過去", "詠嘆"], forms: ["けら", "けり", "ける", "けれ"] },
  { name: "つ", meanings: ["完了", "強意"], forms: ["て", "つ", "つる", "つれ", "てよ"] },
  { name: "ぬ", meanings: ["完了", "強意"], forms: ["な", "に", "ぬ", "ぬる", "ぬれ", "ね"] },
  { name: "たり", meanings: ["完了", "存続"], forms: ["たら", "たり", "たる", "たれ"] },
  { name: "り", meanings: ["完了", "存続"], forms: ["ら", "り", "る", "れ"] },
  { name: "ず", meanings: ["打消"], forms: ["ず", "ざら", "ざり", "ぬ", "ざる", "ね", "ざれ"] },
  { name: "じ", meanings: ["打消推量", "打消意志"], forms: ["じ"] },
  { name: "む", meanings: ["推量", "意志", "勧誘", "適当", "仮定", "婉曲"], forms: ["む", "め", "ん"] },
  { name: "むず", meanings: ["推量", "意志", "勧誘", "適当", "仮定", "婉曲"], forms: ["むず", "むずる", "むずれ", "んず", "んずる", "んずれ"] },
  { name: "らむ", meanings: ["現在推量", "原因推量", "伝聞", "婉曲"], forms: ["らむ", "らめ", "らん"] },
  { name: "けむ", meanings: ["過去推量", "過去の原因推量", "過去伝聞", "婉曲"], forms: ["けむ", "けめ", "けん"] },
  {
    name: "べし",
    meanings: ["推量", "意志", "当然", "可能", "命令", "適当"],
    forms: ["べく", "べから", "べし", "べき", "べかる", "べけれ", "べかり", "べう", "べか"],
  },
  {
    name: "まじ",
    meanings: ["打消推量", "打消意志", "打消当然", "不可能", "禁止", "不適当"],
    forms: ["まじく", "まじから", "まじ", "まじき", "まじかる", "まじけれ", "まじかり", "まじう"],
  },
  { name: "まし", meanings: ["反実仮想", "推量", "ためらいの意志"], forms: ["ませ", "ましか", "まし"] },
  { name: "めり", meanings: ["推定", "婉曲"], forms: ["めり", "める", "めれ"] },
  { name: "らし", meanings: ["推定"], forms: ["らし", "らしき"] },
  { name: "なり", meanings: ["断定", "存在"], forms: ["なら", "なり", "に", "なる", "なれ", "な"] },
  { name: "なり", meanings: ["伝聞", "推定"], forms: ["なり", "なる", "なれ", "な"] },
  { name: "たり", meanings: ["断定"], forms: ["たら", "たり", "と", "たる", "たれ"] },
  { name: "る", meanings: ["受身", "尊敬", "自発", "可能"], forms: ["れ", "る", "るる", "るれ", "れよ"] },
  { name: "らる", meanings: ["受身", "尊敬", "自発", "可能"], forms: ["られ", "らる", "らるる", "らるれ", "られよ"] },
  { name: "す", meanings: ["使役", "尊敬"], forms: ["せ", "す", "する", "すれ", "せよ"] },
  { name: "さす", meanings: ["使役", "尊敬"], forms: ["させ", "さす", "さする", "さすれ", "させよ"] },
  { name: "しむ", meanings: ["使役", "尊敬"], forms: ["しめ", "しむ", "しむる", "しむれ", "しめよ"] },
  { name: "まほし", meanings: ["希望"], forms: ["まほしく", "まほしから", "まほし", "まほしき", "まほしかる", "まほしけれ"] },
  { name: "たし", meanings: ["希望"], forms: ["たく", "たから", "たし", "たき", "たかる", "たけれ", "たかり"] },
  { name: "ごとし", meanings: ["比況", "例示"], forms: ["ごとく", "ごとし", "ごとき", "ごとくなら", "ごとくなり", "ごとくに", "ごとくなる", "ごとくなれ"] },
];

/** 足りないときに足す一般の意味（よく問われる意味。正解と同じものは除く） */
export const GENERAL_MEANINGS = ["過去", "完了", "推量", "断定", "打消", "受身", "使役", "存続"];

/** 品詞分解・決め手の意味の略記・別表記を、一覧の言い方にそろえる */
export function normalizeAuxMeaning(raw: string | undefined, auxName?: string): string {
  let m = grammarMeaningLabel(raw);
  m = m.replace(/（.*）$/, "").trim(); // 比況（幹）など
  const alias: Record<string, string> = { 現推: "現在推量", 完了体: "完了", 願望: "希望", 過去の伝聞: "過去伝聞" };
  m = alias[m] ?? m;
  if (auxName === "けむ" && m === "原因推量") m = "過去の原因推量";
  if (auxName === "まし" && m === "意志") m = "ためらいの意志"; // む・べし などの意志はそのまま
  return m;
}

/** 本文の形と意味から、どの助動詞か（一覧に無ければ null） */
export function auxEntryOf(surface: string, meaning: string): AuxEntry | null {
  for (const e of AUX_TABLE) {
    if (!e.forms.includes(surface)) continue;
    if (e.meanings.includes(normalizeAuxMeaning(meaning, e.name))) return e;
  }
  return null;
}
