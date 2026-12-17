/**
 * 出家した人が都に住む寺の決まり（2026-12-17 ユーザー指示「出家の段も作りこみたい。家でなく、寺に住める。住職になれるように」。
 * 選んだ形＝寺の長は寺ごとの名＋「今で言う住職」・住む寺は地図にある寺だけ・修行の段の最後を「寺の長」に）。
 * 根拠は kokugo-vault の下書き「奈良・平安の寺の仕組みと僧の身分」「奈良・平安の寺の建物と僧の暮らし」（00-inbox/_解説下書き/古典常識/）。
 * - 平安京の中に建てられた寺は東寺・西寺だけ（京都市埋蔵文化財研究所『リーフレット京都』392・上村和直 2015）。ほかは地図の外側の寺
 * - 寺の長の呼び名：東大寺・興福寺・西寺＝別当、東寺＝長者、平等院＝執印（日本大百科全書。出典は1つ）。唐招提寺・法勝寺・蓮華王院は
 *   分かっていないので「寺の長」とだけ言う
 * - 寺での立場は修行の段で決まる：僧房に住む（1〜6段）→ 三綱（7段）→ 自分の坊（8段〜）→ 寺の長（16段）。
 *   「位の高い僧が寺の中に自分の院・坊を持った」のは平安時代の院家・子院から（推定）。段との対応はゲームの決まり
 * - 大きな寺（国の大寺・官寺と御願寺＝東大寺・興福寺・東寺・西寺・法勝寺）では、自分の坊を建てられるのは僧綱（権律師＝11段）から
 *   （2026-12-17 ユーザー指示「大きな寺に建てる身分を限定して」→ 選択）。大寺の院家は貴族出身・位の高い僧のものだった
 *   （世界大百科事典「院家」）ことに合わせたゲームの決まり。住む（僧房）のは誰でもできる
 * - 住む寺は端末に覚える（都ごとに1つ）。還俗しても消さず、また出家すれば同じ寺に戻る
 * 説明の文は AI 作成・教員未確認。
 */
import { KYOTO_STAGES, type KyotoCapital } from "../kyoto";
import { STORAGE_KEYS } from "../storageKeys";

/** 地図の名札（world.ts の MY_HOME と同じ扱い） */
export const MY_TERA = "わが寺";

export type Tera = {
  capital: KyotoCapital;
  /** 地図の名所の名（world.ts の SITES の name） */
  name: string;
  /** 建った段階の id（この段階が完成していれば住める） */
  stage: string;
  /** 寺の長の呼び名（分からない寺は null） */
  head: string | null;
  /** 大きな寺（自分の坊は僧綱から） */
  big: boolean;
  text: string;
};

export const TERAS: readonly Tera[] = [
  {
    capital: "平城京",
    name: "東大寺",
    big: true,
    stage: "daibutsu",
    head: "別当",
    text: "聖武天皇の願いで大仏を造った寺。寺の長は別当で、良弁が初めとされる（始まりの年は752年とも、延暦年間とも言われる）。",
  },
  {
    capital: "平城京",
    name: "興福寺",
    big: true,
    stage: "kofukuji",
    head: "別当",
    text: "藤原氏の寺。僧は、講堂を三方から囲む長い僧房に住んだ。維摩会の寺で、寺の長の別当は藤原氏の長者が決めた。",
  },
  {
    capital: "平城京",
    name: "唐招提寺",
    big: false,
    stage: "toshodaiji",
    head: null,
    text: "唐から来た鑑真が開いた、戒律を学ぶ寺。奈良・平安時代の寺の長の呼び名は分かっていない。",
  },
  {
    capital: "平安京",
    name: "東寺",
    big: true,
    stage: "toji",
    head: "長者",
    text: "平安京の中に建てられた二つの寺の一つ。823年に空海が賜り、真言の僧50人が住んだ。寺の長は長者と呼び、のちに一の長者から四の長者まで置いた。",
  },
  {
    capital: "平安京",
    name: "西寺",
    big: true,
    stage: "toji",
    head: "別当",
    text: "東寺と対になる国の寺。僧を取りまとめる僧綱の役所（僧綱所）が置かれた。寺の長は別当。",
  },
  {
    capital: "平安京",
    name: "宇治の平等院",
    big: false,
    stage: "byodoin",
    head: "執印",
    text: "藤原頼通が別荘を寺に改めた。寺の長は執印と呼び、初めは園城寺の明尊が務めた。",
  },
  {
    capital: "平安京",
    name: "法勝寺（白河）",
    big: true,
    stage: "hosshoji",
    head: null,
    text: "白河天皇が願って建てた寺。池の中島に八角九重の塔があった。寺の長の呼び名は分かっていない。",
  },
  {
    capital: "平安京",
    name: "蓮華王院",
    big: false,
    stage: "sanjusangendo",
    head: null,
    text: "後白河上皇が御所の中に建てた寺。寺の長の呼び名は分かっていない。",
  },
];

const NO = (id: string): number => KYOTO_STAGES.findIndex((s) => s.id === id) + 1;

/** 今の都で住める寺（その段階が完成している寺） */
export const terasFor = (capital: KyotoCapital, built: number): Tera[] =>
  TERAS.filter((t) => t.capital === capital && NO(t.stage) > 0 && NO(t.stage) <= built);

export const teraOf = (capital: KyotoCapital, name: string | undefined): Tera | undefined =>
  name ? TERAS.find((t) => t.capital === capital && t.name === name) : undefined;

/** 寺の長の呼び名（「東大寺別当」「平等院執印」。分からない寺は「〇〇の長」） */
export function headTitle(t: Tera): string {
  const short = t.name.replace(/^宇治の/, "").replace(/（.*）$/, "");
  return t.head ? `${short}${t.head}` : `${short}の長`;
}

/** 寺での立場 0＝僧房に住む・1＝三綱・2＝自分の坊・3＝寺の長（修行の段 n＝1〜16 から） */
export type TeraTier = 0 | 1 | 2 | 3;
/** 自分の坊を建てられる段（大きな寺は僧綱＝権律師から） */
export const BO_FROM = { small: 8, big: 11 } as const;
const boFrom = (big: boolean): number => (big ? BO_FROM.big : BO_FROM.small);
export const teraTierOf = (n: number, big = false): TeraTier =>
  n >= 16 ? 3 : n >= boFrom(big) ? 2 : n >= 7 ? 1 : 0;

export const TIER_NAME: Record<TeraTier, string> = {
  0: "僧房に住む",
  1: "三綱として寺を回す",
  2: "自分の坊をもつ",
  3: "寺の長",
};

/** その立場の暮らし */
export function placeText(tier: TeraTier, t: Tera): string {
  if (tier === 0)
    return "僧房の一室に住む。奈良の大寺では、僧は細長い僧房を小部屋に仕切って住み、食堂にそろって食事をした。";
  if (tier === 1) return "三綱の一人として、僧の作法や日々の事務、建物の管理を受け持つ。寺の長の下で寺を回す役目。";
  if (tier === 2)
    return t.big
      ? "大きな寺の中に自分の坊（院）をもつ。大寺の院は、位の高い僧が弟子や児を置いて暮らす所だった。"
      : "寺の中に自分の坊（院）をもつ。平安時代には、身分の高い僧が寺の中に自分の院・坊をもち、弟子や児を置いて暮らした。";
  return `${headTitle(t)}として寺を治める。寺の長は、僧綱の僧が兼ねることが多かった。今で言う住職。`;
}

/** 次に変わること（いちばん上なら null） */
export function nextTeraText(n: number, big = false): string | null {
  if (n < 7) return "修行の段が「三綱」になると、寺の役につく。";
  if (big && n < BO_FROM.big)
    return "大きな寺では、修行の段が「権律師（法橋）」になると、寺の中に自分の坊をもてる。";
  if (n < BO_FROM.small) return "修行の段が「伝灯大法師位」になると、寺の中に自分の坊をもてる。";
  if (n < 16) return "修行の段が「寺の長」になると、この寺の長になる。";
  return null;
}

type Teras = Partial<Record<KyotoCapital, string>>;

export function readTeras(): Teras {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEYS.kyotoTera) ?? "{}") as Record<string, unknown> | null;
    const out: Teras = {};
    for (const c of ["平城京", "平安京"] as const) {
      const n = v?.[c];
      if (typeof n === "string" && teraOf(c, n)) out[c] = n;
    }
    return out;
  } catch {
    return {};
  }
}
/** 住む寺を覚える。覚えたあとの全部を返す */
export function writeTera(capital: KyotoCapital, name: string): Teras {
  const all = { ...readTeras(), [capital]: name };
  try {
    localStorage.setItem(STORAGE_KEYS.kyotoTera, JSON.stringify(all));
  } catch {
    /* 保存できない端末では、開いている間だけ */
  }
  return all;
}
