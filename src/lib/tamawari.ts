/**
 * 賜り物（2026-12-21、ユーザー指示「アワードを家に飾れるように」「古文常識的な物」「持ち物とか」
 * 「単語の連続正解や、文法のクリアなどで」「教材は家が復活する」）。
 *
 * 学習の達成ごとに古文常識の持ち物を1つ賜り、都の地図の自分の家の札（「賜り物の棚」）に飾る。
 * - 単語：クイズをまたいで続けた連続正解（10・30・50）、単語王（330問全問正解）、単語最強王（多義語200問全問正解）
 * - 文法：文法道場の分野（用言・助動詞・助詞・敬語・識別）の単元をすべてクリア
 * 記録は端末だけ（STORAGE_KEYS.tamawariItems）。id は記録の鍵なので変えない・使い回さない。
 * 説明の文は AI 作成・教員未確認。根拠は国語 Vault の教材本文・語彙DB・人物の調査で確かめた範囲だけ。
 * 絵は Codex の依頼19（E:\A2A\_work\kobun-chat-feedback\共同作業_Claude_Codex.md）で public/tamawari/<id>.webp に入れる。
 */
import { STORAGE_KEYS } from "./storageKeys";

export type TamawariId =
  | "hiougi"
  | "yokobue"
  | "biwa"
  | "roku-onzo"
  | "onshi-onzo"
  | "suzuribako"
  | "shaku"
  | "takimono"
  | "kanmuri"
  | "sou-no-koto";

/** 文法道場の分野（topicMeta の category と同じ名前） */
export type GrammarField = "用言" | "助動詞" | "助詞" | "敬語" | "識別";

export interface TamawariItem {
  id: TamawariId;
  name: string;
  yomi: string;
  /** 絵の中の物が分からないとき（絵が届く前など）に出す1字 */
  mark: string;
  /** もらえる条件（棚の🔒の下に出す） */
  how: string;
  /** 説明（AI 作成・教員未確認） */
  text: string;
  /** 教材・作品とのつながり（無ければ省く） */
  link?: string;
}

/** 単語クイズの連続正解で賜る数 */
export const STREAK_STEPS: readonly { n: number; id: TamawariId }[] = [
  { n: 10, id: "hiougi" },
  { n: 30, id: "yokobue" },
  { n: 50, id: "biwa" },
];

export const FIELD_ITEMS: Readonly<Record<GrammarField, TamawariId>> = {
  用言: "suzuribako",
  助動詞: "shaku",
  助詞: "takimono",
  敬語: "kanmuri",
  識別: "sou-no-koto",
};

/** 棚に並べる順 */
export const TAMAWARI_ITEMS: readonly TamawariItem[] = [
  {
    id: "hiougi",
    name: "檜扇",
    yomi: "ひおうぎ",
    mark: "扇",
    how: "単語クイズで10問続けて正解する",
    text: "檜の薄い板を重ねて、糸でとじた扇。貴族が手に持つもので、女性の檜扇は衵扇（あこめおうぎ）といい、彩色した。",
  },
  {
    id: "yokobue",
    name: "横笛",
    yomi: "よこぶえ",
    mark: "笛",
    how: "単語クイズで30問続けて正解する",
    text: "竹で作った横笛。笛を吹くことは貴族のたしなみで、宴の管絃の遊びでも奏でた。",
    link: "教材「袴垂、保昌にあふこと」では、保昌が笛を吹きながら夜道を悠然と歩いていく。",
  },
  {
    id: "biwa",
    name: "琵琶",
    yomi: "びわ",
    mark: "琶",
    how: "単語クイズで50問続けて正解する",
    text: "四本の弦を撥で弾く楽器。箏の琴などと合わせて、管絃の遊びで奏でた。",
    link: "教材「霧の中のかいま見」では、月の光と霧の中で、姫君たちが琵琶と琴を弾いている。",
  },
  {
    id: "roku-onzo",
    name: "禄の御衣",
    yomi: "ろくのおんぞ",
    mark: "衣",
    how: "単語クイズで330問すべて正解する（単語王）",
    text: "ほうびとして与える衣。衣をかぶせるようにして与えることから「かづけもの」とも言う（「かづく」〈下二段〉＝ほうびの衣を与える）。",
    link: "教材「燕の子安貝」では、中納言が喜んで「御衣脱ぎてかづけたまひつ」と、くらつ麻呂に自分の衣を与えている。",
  },
  {
    id: "onshi-onzo",
    name: "恩賜の御衣",
    yomi: "おんしのぎょい",
    mark: "賜",
    how: "多義語モードで200問すべて正解する（単語最強王）",
    text: "帝から賜った衣。菅原道真は大宰府に移されたあとも、帝から賜った御衣を大切にした。",
    link: "道真の詩「九月十日」（『菅家後集』）に「恩賜の御衣今此に在り　捧持して毎日余香を拝す」（いただいた御衣は今ここにある。毎日ささげ持って、残り香を拝んでいる）。",
  },
  {
    id: "suzuribako",
    name: "硯箱",
    yomi: "すずりばこ",
    mark: "硯",
    how: "文法道場「用言」の単元をすべてクリアする",
    text: "硯・墨・筆などを入れておく箱。蒔絵で飾ったものもあり、手紙や歌を書くときにそばに置いた。",
  },
  {
    id: "shaku",
    name: "笏",
    yomi: "しゃく",
    mark: "笏",
    how: "文法道場「助動詞」の単元をすべてクリアする",
    text: "束帯の正装のとき、手に持つ細長い板。位の高い貴族が儀式に臨むときの持ち物。",
  },
  {
    id: "takimono",
    name: "薫物",
    yomi: "たきもの",
    mark: "香",
    how: "文法道場「助詞」の単元をすべてクリアする",
    text: "香を練り合わせて作ったもの。たいて衣に香りをしみこませた（たきしめる）ので、物語では香りでその人と分かる場面が多い。",
  },
  {
    id: "kanmuri",
    name: "冠",
    yomi: "かんむり",
    mark: "冠",
    how: "文法道場「敬語」の単元をすべてクリアする",
    text: "束帯や衣冠のときに頭にかぶるもの。男子は元服して初めて冠をかぶり、一人前のしるしとした。",
    link: "『伊勢物語』の第一段「初冠」は、元服したばかりの男の話から始まる。",
  },
  {
    id: "sou-no-koto",
    name: "箏の琴",
    yomi: "そうのこと",
    mark: "箏",
    how: "文法道場「識別」の単元をすべてクリアする",
    text: "十三本の弦の琴。弦ごとに柱（じ）を立てて音を合わせ、指にはめた爪で弾く。",
  },
];

const BY_ID = new Map(TAMAWARI_ITEMS.map((t) => [t.id, t]));

export function tamawariItem(id: TamawariId): TamawariItem {
  const t = BY_ID.get(id);
  if (!t) throw new Error(`賜り物が無い: ${id}`);
  return t;
}

/** 絵（Codex の依頼19。届くまでは無い） */
export const tamawariImage = (id: TamawariId): string => `/tamawari/${id}.webp`;

// ── 記録（端末） ──

export type TamawariRecord = Partial<Record<TamawariId, string>>;

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** もらった物と日付。壊れた値・知らない id は捨てる */
export function readTamawari(): TamawariRecord {
  const raw = storage()?.getItem(STORAGE_KEYS.tamawariItems);
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: TamawariRecord = {};
    for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
      if (BY_ID.has(k as TamawariId) && typeof d === "string") out[k as TamawariId] = d;
    }
    return out;
  } catch {
    return {};
  }
}

/** 端末の日付（YYYY-MM-DD） */
export function localDate(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** まだ持っていない物だけを記録し、新しくもらった物を返す（持っている物は日付を変えない） */
export function grantTamawari(ids: readonly TamawariId[], now: Date = new Date()): TamawariId[] {
  if (ids.length === 0) return [];
  const rec = readTamawari();
  const fresh = ids.filter((id, i) => !rec[id] && ids.indexOf(id) === i);
  if (fresh.length === 0) return [];
  for (const id of fresh) rec[id] = localDate(now);
  try {
    storage()?.setItem(STORAGE_KEYS.tamawariItems, JSON.stringify(rec));
  } catch {
    return [];
  }
  return fresh;
}

// ── 単語クイズの連続正解（クイズをまたいで数える。間違えたら0） ──

export function readWordStreak(): number {
  const n = Number(storage()?.getItem(STORAGE_KEYS.tamawariWordStreak) ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 連続の数 → その数で賜る物（ちょうどその数に届いたときだけ） */
export function streakItemsAt(count: number): TamawariId[] {
  return STREAK_STEPS.filter((s) => s.n === count).map((s) => s.id);
}

// 同じ問題の答え合わせが描き直されても1回だけ数え、2回目からは1回目の結果を返す
// （lib/answerStreak の noteAnswer と同じ考え方。描画の中から呼ばれるため）
let counted = new WeakMap<object, TamawariId[]>();

/**
 * 単語クイズで1問答えたときに呼ぶ。連続の数を進め（不正解なら0）、届いた数の物を賜る。
 * この問題で新しくもらった物を返す（無ければ空）。同じ問題なら何度呼んでも同じ値で、数は1回しか進まない。
 */
export function noteWordAnswerForTamawari(question: object, correct: boolean, now: Date = new Date()): TamawariId[] {
  const before = counted.get(question);
  if (before) return before;
  const next = correct ? readWordStreak() + 1 : 0;
  try {
    storage()?.setItem(STORAGE_KEYS.tamawariWordStreak, String(next));
  } catch {
    /* 書けない端末では数えない */
  }
  const got = correct ? grantTamawari(streakItemsAt(next), now) : [];
  counted.set(question, got);
  return got;
}

/** テスト用 */
export function resetTamawariCountedForTest(): void {
  counted = new WeakMap();
}

// ── 文法道場の分野 ──

/**
 * 分野ごとに、問題のある単元がすべてクリアなら、その分野の物を返す。
 * topics＝分野の並びにある単元（DOJO_RANGE_TOPICS）、hasDrills＝問題がある単元か、isClear＝単元がクリアか。
 */
export function grammarFieldItems(
  topics: readonly string[],
  categoryOf: (id: string) => string | undefined,
  hasDrills: (id: string) => boolean,
  isClear: (id: string) => boolean
): TamawariId[] {
  const out: TamawariId[] = [];
  for (const [field, item] of Object.entries(FIELD_ITEMS) as [GrammarField, TamawariId][]) {
    const units = topics.filter((t) => categoryOf(t) === field && hasDrills(t));
    if (units.length > 0 && units.every(isClear)) out.push(item);
  }
  return out;
}
