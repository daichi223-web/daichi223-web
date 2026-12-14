/**
 * 助動詞の「語×意味」の鍵（2026-12-14。文法道場 段階1 W1。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 3.1）。
 *
 * 鍵は「jm:」（jodoshi meaning）＋例文集の meaning_key（例 jm:mu-1）。例文集に行の無い語（ず・き・まほし・たし・らし・たり（断定））は
 * 同じ形の新しい鍵（jm:zu-1 など。src/data/auxMeikai.json の newKeys）。srs_state・word_stats の qid にそのまま書く（DB は変えない）。
 * 今ある qid（単語「1-1」、ドリル「jodoshi-mu-01」、旧例文事典「reibun-…」）には「:」が無いので重ならない（src/tests/auxKeys.test.ts で確かめる）。
 *
 * 意味の名前・数・並びは『明快古典文法』の表にそろえた src/data/auxMeikai.json（先生の確認前）。
 * - 明快で1つにまとめた意味（む の 仮定・婉曲＝mu-4・mu-5）は from の先頭の jm:mu-4 だけを鍵にする（8節 J2）
 * - つ・ぬ の「並列」（例文集の行が無い）と まし の「推量(単純)」（mashi-4。明快の表に無い）は鍵にしない
 * - る・らる、す・さす・しむ、む・むず は例文集が語を分けていないので、語をまたいで同じ鍵になる
 *
 * 純関数とデータだけ。DOM・通信に触れない。単語データの大きな JSON は読まない（auxTable.ts を使う）。
 */
import meikaiData from "@/data/auxMeikai.json";
import { AUX_TABLE, normalizeAuxMeaning, type AuxEntry } from "@/lib/kobun/auxTable";

/** 鍵の接頭辞 */
export const AUX_KEY_PREFIX = "jm:";

/** 明快の意味1つに当たる例文集の行 */
export interface MeikaiFrom {
  /** 例文集の meaning_key（例 mu-4） */
  key: string;
  /** 例文集の語（「む」「つ」「る・らる」など） */
  jodoshi: string;
  change?: string;
}

/** 明快の語1つ（auxMeikai.json の groups の1行） */
export interface MeikaiGroup {
  /** 語の名前（「む・むず」「なり（断定）」など。鍵の group） */
  key: string;
  /** 見出しに出す語 */
  label: string;
  /** 意味の数 */
  n: number;
  /** AUX_TABLE の語 → 例文集の語（例文集に行が無ければ null） */
  auxNames: Record<string, string | null>;
  /** なり・たり を分ける、AUX_TABLE の行の意味 */
  auxHas?: string;
  /** 鍵の単元（解説ページ・今日の文法の単元） */
  topicId: string;
  /** 例文集の語で単元が分かれるとき（つ・ぬ） */
  topicIdByJodoshi?: Record<string, string>;
  /** 例文集に行の無い意味の新しい鍵（意味の名前 → meaning_key の形） */
  newKeys?: Record<string, string>;
  meanings: { name: string; from: MeikaiFrom[] }[];
}

interface MeikaiFile {
  groups: MeikaiGroup[];
  aliases: Record<string, Record<string, string>>;
  excluded: { key: string; jodoshi: string; group: string }[];
  distractorExclude: { group: string; name: string }[];
}

const MEIKAI = meikaiData as unknown as MeikaiFile;

/** 明快の語の一覧（auxMeikai.json の並び） */
export const MEIKAI_GROUPS: readonly MeikaiGroup[] = MEIKAI.groups;

const GROUP_BY_KEY = new Map(MEIKAI.groups.map((g) => [g.key, g]));

/** 明快の語の名前（「む・むず」など）から語の行を引く */
export function meikaiGroupByKey(key: string): MeikaiGroup | null {
  return GROUP_BY_KEY.get(key) ?? null;
}

/** AUX_TABLE の行が当たる明快の語（なり・たり は行の意味で分ける。む と むず、つ と ぬ は明快では1つ） */
export function meikaiGroupOf(entry: AuxEntry | null | undefined): MeikaiGroup | null {
  if (!entry) return null;
  return MEIKAI.groups.find((g) => entry.name in g.auxNames && (!g.auxHas || entry.meanings.includes(g.auxHas))) ?? null;
}

/** 誤答に使わない意味（つ・ぬ の 並列）か */
export function isDistractorExcluded(groupKey: string, name: string): boolean {
  return MEIKAI.distractorExclude.some((x) => x.group === groupKey && x.name === name);
}

/** 鍵にしない例文集の意味（まし の 推量(単純)＝mashi-4） */
export const EXCLUDED_MEANING_KEYS: readonly string[] = MEIKAI.excluded.map((x) => x.key);

/**
 * 語（選択肢・答え・品詞分解の意味）に当たる明快の意味の番号（g.meanings の位置）。1つに決まらなければ null。
 * 明快の名前と同じ語 → 対応表（auxMeikai.json の aliases） → 明快の名前を「・」で分けた片方と同じ語、の順で見る。
 * どれでも当たらなければ、品詞分解の略記・別表記をそろえた語（normalizeAuxMeaning）でもう一度見る。
 * まし の「推量」（明快の表に無い）は当たらない（null）。
 */
export function meikaiMeaningIndex(g: MeikaiGroup, word: string): number | null {
  const names = g.meanings.map((m) => m.name);
  const look = (w: string): number | null => {
    if (!w) return null;
    const exact = names.indexOf(w);
    if (exact >= 0) return exact;
    const alias = MEIKAI.aliases[g.key]?.[w];
    if (alias && names.includes(alias)) return names.indexOf(alias);
    const part = names.flatMap((n, i) => (n.split("・").includes(w) ? [i] : []));
    return part.length === 1 ? part[0] : null;
  };
  const direct = look(word);
  if (direct !== null) return direct;
  const auxName = Object.keys(g.auxNames)[0];
  const norm = normalizeAuxMeaning(word, auxName);
  return norm !== word ? look(norm) : null;
}

/** 鍵1つの中身 */
export interface AuxKeyInfo {
  /** 鍵（例 jm:mu-1） */
  key: string;
  /** 例文集の meaning_key の形（例 mu-1。新しい鍵は zu-1 など） */
  meaningKey: string;
  /** 明快の語の名前（「む・むず」） */
  group: string;
  /** 見出しに出す語 */
  label: string;
  /** 明快の意味の名前（「推量」） */
  meaning: string;
  /** g.meanings の位置 */
  meaningIndex: number;
  /** 例文集の語（from の jodoshi）。例文集に行の無い新しい鍵は null */
  jodoshi: string | null;
  /** 例文集に行があるか（無い語＝ず・き・まほし・たし・らし・たり（断定）） */
  corpus: boolean;
  /** 鍵の単元（設計書 3.1 の既定の案） */
  topicId: string;
}

/** 明快の意味1つの鍵（例文集の語ごとに1つ。つ・ぬ は2つ、む の 仮定・婉曲 は mu-4 だけ） */
function keysOfMeaning(g: MeikaiGroup, index: number): AuxKeyInfo[] {
  const m = g.meanings[index];
  const base = { group: g.key, label: g.label, meaning: m.name, meaningIndex: index };
  if (!m.from.length) {
    const mk = g.newKeys?.[m.name];
    return mk ? [{ ...base, key: AUX_KEY_PREFIX + mk, meaningKey: mk, jodoshi: null, corpus: false, topicId: g.topicId }] : [];
  }
  const out: AuxKeyInfo[] = [];
  const seenJodoshi = new Set<string>();
  for (const f of m.from) {
    if (seenJodoshi.has(f.jodoshi)) continue; // 同じ語の2つ目の行（mu-5）は鍵にしない
    seenJodoshi.add(f.jodoshi);
    out.push({
      ...base,
      key: AUX_KEY_PREFIX + f.key,
      meaningKey: f.key,
      jodoshi: f.jodoshi,
      corpus: true,
      topicId: g.topicIdByJodoshi?.[f.jodoshi] ?? g.topicId,
    });
  }
  return out;
}

const KEY_INFOS: AuxKeyInfo[] = MEIKAI.groups.flatMap((g) => g.meanings.flatMap((_, i) => keysOfMeaning(g, i)));
const INFO_BY_KEY = new Map(KEY_INFOS.map((k) => [k.key, k]));

/** 鍵の一覧（56個。auxMeikai.json の語・意味の並び） */
export const AUX_KEYS: readonly string[] = KEY_INFOS.map((k) => k.key);

/** 語×意味の鍵か（AUX_KEYS にあるものだけ真。接頭辞が同じでも一覧に無ければ偽） */
export function isAuxKey(s: string | null | undefined): s is string {
  return typeof s === "string" && INFO_BY_KEY.has(s);
}

/** 鍵の中身（無ければ null） */
export function auxKeyInfo(key: string): AuxKeyInfo | null {
  return INFO_BY_KEY.get(key) ?? null;
}

/** 同じ明快の語の鍵（明快の意味の並び） */
export function auxKeysOfGroup(groupKey: string): AuxKeyInfo[] {
  return KEY_INFOS.filter((k) => k.group === groupKey);
}

/**
 * AUX_TABLE の行と意味から鍵を決める。
 * 明快の語を行から決め、意味から明快の意味を1つ決め、その意味の例文集の行のうち問われた語の行（auxNames[語] と jodoshi が同じもの）の
 * meaning_key を使う。同じ語の行が無ければ先頭。例文集の行が無ければ新しい鍵。決まらなければ null（並列・まし の推量 など）。
 */
export function auxKeyFor(entry: AuxEntry | null | undefined, meaning: string): string | null {
  const g = meikaiGroupOf(entry);
  if (!g || !entry) return null;
  const index = meikaiMeaningIndex(g, normalizeAuxMeaning(meaning, entry.name)) ?? meikaiMeaningIndex(g, meaning);
  if (index === null) return null;
  const keys = keysOfMeaning(g, index);
  if (!keys.length) return null;
  const own = g.auxNames[entry.name] ?? entry.name;
  return (keys.find((k) => k.jodoshi === own) ?? keys[0]).key;
}

/**
 * 本文の形と答え（意味の語）から鍵を決める。形が同じ助動詞（に＝ぬ／なり、ぬ＝ぬ／ず など）は、
 * 答えから鍵が1つに決まるときだけ返す（決まらない・2つ以上なら null）。
 * 答えは品詞分解の名前（「婉曲」）でも明快の名前（「仮定・婉曲」）でもよい。
 */
export function auxKeyOfAnswer(form: string, answer: string): string | null {
  const keys = new Set<string>();
  for (const e of AUX_TABLE) {
    if (!e.forms.includes(form)) continue;
    const k = auxKeyFor(e, answer);
    if (k) keys.add(k);
  }
  return keys.size === 1 ? [...keys][0] : null;
}
