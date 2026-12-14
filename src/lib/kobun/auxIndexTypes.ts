/**
 * 助動詞の意味のカードの「問題の候補の索引」の型（2026-12-14。文法道場 段階1 W1。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 3.2）。
 *
 * 索引は scripts/build-aux-index.ts（W2）が教材データから作る生成物（public/bunpou/jodoshi/index.json と public/bunpou/jodoshi/<教材ID>.json）。
 * 手で直さない。教材の本文データを直したら作り直す。ここは型だけ（実行するコードは無い）。
 */

/** 決め手（analysis の decider の写し） */
export interface AuxIndexDecider {
  type: string;
  summary: string;
  cues: { type: string; text?: string; note: string }[];
}

/** 教材の問題1つ（自動か手書き）。教材の本文データの直しで変わりうるので、学習の記録の鍵には使わない */
export interface AuxIndexRow {
  /** 記録用の ID。自動は `教材ID:トークンID`、手書きは `教材ID:m問題番号` */
  id: string;
  src: "auto" | "manual";
  textId: string;
  sentenceId: string;
  /** 傍線の範囲（文の originalText の中の文字位置。終わりは含まない） */
  span: [number, number];
  spanText: string;
  /** 問う語。自動は1つ、手書きの組み合わせの問題は2つ */
  parts: { form: string; key: string; tokenId?: string }[];
  /** 自動：傍線の中に同じ形が2つ以上あるとき「2つ目の」 */
  nth?: string;
  /** 手書きだけ：問い文・選択肢・正解・解説（手書きのまま） */
  prompt?: string;
  choices?: string[];
  answerIndex?: number;
  explain?: string;
  /** 自動だけ：この箇所の決め手（analysis の decider の写し） */
  decider?: AuxIndexDecider;
  /** 解説ページの単元（トークンの grammarRefId。無ければ鍵の単元） */
  grammarRefId?: string;
}

/** public/bunpou/jodoshi/<教材ID>.json */
export interface AuxTextFile {
  schema: 1;
  textId: string;
  title: string;
  source?: string;
  /** 問題の文と前後の文だけ（文ID から originalText） */
  sentences: Record<string, string>;
  /** 文の並び（前後の文を引くため） */
  order: string[];
  rows: AuxIndexRow[];
}

/** public/bunpou/jodoshi/index.json */
export interface AuxManifest {
  schema: 1;
  /** 鍵ごとの出どころ。auto・manual は教材ID の一覧、drills はドリルの id の一覧 */
  byKey: Record<string, { auto: string[]; manual: string[]; drills: string[] }>;
  /** 教材ごとの題名と数 */
  texts: Record<string, { title: string; source?: string; auto: number; manual: number }>;
  /** 外した数（理由ごと） */
  excluded: Record<string, number>;
  /** 生成に使ったファイルの要約値（古い索引を見つけるため。教材ID ごとに texts・analysis・manual） */
  inputs: Record<string, { texts: string; analysis: string | null; manual: string | null }>;
}
