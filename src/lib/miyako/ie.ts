/**
 * 都に建てる自分の家の決まり（2026-12-16 ユーザー指示「位階に応じて、平安京、平城京に家を建てられるようにしたい」
 * 「自分の家だけ」「取り置く。場所も。近いところは住めなかったのでは？」「だんだん一条に近づけるように」
 * 「太政大臣まで行くと大きな家を作れる」「教材で河原の院を復活させていれば」）。絵は ieArt.ts、置き場所は world.ts。
 * - 土地は1町を取り置く。位が低いうちは一部を使い、残りは畑。位が上がると同じ所で家と敷地が大きくなる
 * - 広さ：三位以上1町・五位以上半町・六位以下4分の1町（平安京の標準＝ジャパンナレッジ「平安京」。難波京の
 *   734年の決まりも同じ広さ＝奈良文化財研究所「平城京に住まう人びと」の表）。平城京の決まりは残っていない（藤原京は最大4町）
 * - 場所：八位は八条から、七位は七条から……一位は一条まで、位が上がるほど宮に近づける（無位は九条だけ）。
 *   平城京で1町以上の貴族の宅地が五条以北、役人の小さな宅地が五条より南に多いこと（同じ資料）と、五位と六位の境が合う。
 *   太安万侶（従四位下・左京四条四坊）・長屋王（三位のころ・左京三条二坊）とも合う。ただし位ごとの線そのものはゲームの決まりで、
 *   位で住む所を禁じた法令は見つかっていない
 * - 太政大臣（いちばん上の段）で、読解の庭（/garden）の院をすべてよみがえらせた人は、4町の家を建てられる
 * - 家は端末に覚える（都ごとに1つ）。ほかの人の画面には出さない
 * 説明の文は AI 作成・教員未確認。
 */
import type { KyotoCapital } from "../kyoto";
import type { Rect } from "./art";
import { STORAGE_KEYS } from "../storageKeys";

/** 取り置いた土地（北西の角。big＝東西2町・南北2町の4町） */
export type Plot = { x: number; y: number; big?: boolean };
/** 家の段 0〜5 は位で決まる。6 は4町の家 */
export type Tier = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Home = Plot & { tier: Tier };
/** 土地の一辺（町） */
export const sizeOf = (p: Plot): number => (p.big ? 2 : 1);
/** 太政大臣の段（nobleData の n） */
export const DAIJO = 21;

/** 位階の段（nobleData の n＝1〜21）→ 家の段。無位・八位／七位・六位／五位／四位／三位・二位／一位 */
export const tierOf = (n: number): Tier =>
  n <= 2 ? 0 : n <= 7 ? 1 : n <= 11 ? 2 : n <= 15 ? 3 : n <= 19 ? 4 : 5;

export const LAND: Record<Tier, string> = {
  0: "4分の1町",
  1: "4分の1町",
  2: "半町",
  3: "半町",
  4: "1町",
  5: "1町",
  6: "4町",
};

const KAN = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
/** その位階の段で、いちばん北に選べる条（九条〜一条） */
export const joOf = (n: number): number =>
  n <= 1 ? 9 : n <= 2 ? 8 : n <= 3 ? 7 : n <= 7 ? 6 : n <= 11 ? 5 : n <= 15 ? 4 : n <= 17 ? 3 : n <= 19 ? 2 : 1;
/** 選べる土地の北の限り（この y から南） */
export const zoneFrom = (n: number): number => (joOf(n) === 1 ? -9 : (joOf(n) - 1) * 4);
export const zoneText = (n: number): string =>
  joOf(n) === 1 ? "都のどこでも" : joOf(n) === 9 ? "九条" : `${KAN[joOf(n)]}条から南`;

/** 「左京 七条二坊」の形の住所（大きい土地は北西の町で言う）。朱雀大路（x＝16）の東が左京、坊は大路から外へ4町ごと */
export function addressOf({ x, y }: Plot): string {
  const left = x >= 16;
  const bo = Math.floor((left ? x - 16 : 15 - x) / 4) + 1;
  return `${left ? "左京" : "右京"} ${y < 0 ? "北辺" : `${KAN[Math.floor(y / 4) + 1]}条`}${KAN[bo]}坊`;
}

/** 東西の大路の名札（[y, 名前]）。一条大路は、平安京では宮の北の端を通る */
export const OJI: Record<KyotoCapital, readonly (readonly [number, string])[]> = {
  平城京: [
    [0, "一条北大路"],
    [4, "一条南大路"],
    ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n * 4, `${KAN[n]}条大路`] as const),
  ],
  平安京: [
    [-2, "一条大路"],
    [0, "土御門大路"],
    [4, "中御門大路"],
    ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n * 4, `${KAN[n]}条大路`] as const),
  ],
};

/** 南北の大路の名札（[x, 名前]）。名前の並びは _work/kobun-kyoto/layout の調査による（道祖・木辻は位置が推定） */
export const OJI_NS: Record<KyotoCapital, readonly (readonly [number, string])[]> = {
  平城京: [
    ...[4, 3, 2, 1].map((n) => [16 - n * 4, `西${KAN[n]}坊大路`] as const),
    [16, "朱雀大路"],
    ...[1, 2, 3, 4, 5, 6, 7].map((n) => [16 + n * 4, `東${KAN[n]}坊大路`] as const),
  ],
  平安京: [
    [0, "西京極大路"],
    [4, "木辻大路"],
    [8, "道祖大路"],
    [12, "西大宮大路"],
    [16, "朱雀大路"],
    [20, "東大宮大路"],
    [24, "西洞院大路"],
    [28, "東洞院大路"],
    [32, "東京極大路"],
  ],
};
/** その線が大路か（4町ごとと、平安京の北の端の一条大路） */
export const isOji = (n: number): boolean => ((n % 4) + 4) % 4 === 0 || n === -2;
/**
 * 道の中心から端まで（町）。小路・大路・二条大路の順に広い。大路は、家並みの中でも道と分かるように
 * 実際の幅（平城京 約14〜25m・平安京 約24〜36m）より広く描く
 */
export const halfRoad = (n: number, dir: "ns" | "ew"): number =>
  !isOji(n) ? 0.07 : dir === "ew" && n === 8 ? 0.26 : 0.19;

/**
 * 名高い邸宅のあった所 [x0, y0, x1, y1]。土地を選ぶときと自分の家の説明に出す。町の番号は京都市埋蔵文化財研究所・
 * 京都市「平安貴族邸跡」・前川2020 ほか（河原院は4町とする説による。8町とする史料もある）
 */
const INN: Record<KyotoCapital, readonly (readonly [Rect, string])[]> = {
  平城京: [[[20, 8, 22, 10], "長屋王の家"]],
  平安京: [
    [[30, 22, 32, 24], "源融の河原院"],
    [[20, 6, 22, 8], "嵯峨天皇の冷泉院"],
    [[22, 4, 24, 6], "藤原頼通の高陽院"],
    [[22, 8, 23, 10], "藤原兼通の堀河院"],
    [[24, 8, 25, 10], "藤原兼家の東三条殿"],
    [[31, 0, 32, 2], "藤原道長の土御門殿"],
    [[14, 12, 16, 16], "上皇の御所の朱雀院"],
  ],
};
export function innAt(cap: KyotoCapital, p: Plot): string | null {
  const n = sizeOf(p);
  return (
    INN[cap].find(([r]) => p.x < r[2] && p.x + n > r[0] && p.y < r[3] && p.y + n > r[1])?.[1] ?? null
  );
}
/** 4町の土地を選ぶとき、初めに示す所（河原院・長屋王の家のあった所） */
export const BIG_FIRST: Record<KyotoCapital, Plot> = {
  平城京: { x: 20, y: 8, big: true },
  平安京: { x: 30, y: 22, big: true },
};

/** その位の人の住まい */
export const IE_TEXT: Record<KyotoCapital, Record<Tier, string>> = {
  平城京: {
    0: "位の低い役人の家は、宮から遠い五条大路より南に多い。地面に穴を掘って柱を立てた小さな建物が二、三棟と、畑や井戸があった。",
    1: "六位より下の役人の家は、五条大路より南に多い。宮で働く人は、ここから北の宮へ通った。",
    2: "五位からは貴族と呼ばれる。位に応じて土地が与えられ、貴族の広い家は五条大路より北に多い。",
    3: "『古事記』をまとめた太安万侶は従四位下で、左京の四条四坊に住んだ。墓から出た銅の板に、住所と位が刻まれている。",
    4: "位の高い貴族は、宮の近くに広い土地をもった。長屋王の家は宮のすぐ南の左京三条二坊にあり、塀で区切った中に大きな建物が並んでいた。",
    5: "位の高い貴族は、宮の近くに広い土地をもった。藤原仲麻呂の家は左京の四条二坊にあり、京の中でいちばん広い八町だった。",
    6: "平城京の前の藤原京では、右大臣の土地は四町と決められていた。平城京の長屋王の家も、四町の広さがある。",
  },
  平安京: {
    0: "六位より下の人の土地は、一町の四分の一が標準だった。四条から七条のあたりには、庶民の家や店が多い。",
    1: "六位より下の人の土地は、一町の四分の一が標準だった。板や草で屋根をふいた家に、井戸や畑がつく。",
    2: "五位からは貴族と呼ばれる。土地は半町が標準だった。主人の住む建物のほかに、家の人が働く建物がある。",
    3: "四位の人の土地も、半町が標準だった。まわりに築地塀をめぐらせ、庭に木を植える。",
    4: "三位より上の人の土地は、一町が標準だった。主人の住む寝殿を真ん中に置き、南に庭と池をつくる。この形を寝殿造という。",
    5: "寝殿の東と西に対の屋を置き、渡殿でつなぐ。南に庭と池があり、門は東と西に開く。",
    6: "左大臣の源融は、六条の東の端に河原院を建てた。四町の広さとされ、庭に陸奥の塩竈の景色を写した。のちに荒れ、『源氏物語』の「なにがしの院」とする見方もある。",
  },
};

/** 次に変わること */
export function nextText(n: number): string | null {
  if (n <= 1) return "八位になると、八条まで移れる。";
  if (n <= 2) return "七位になると、七条まで移れて、母屋のある家になる。";
  if (n <= 3) return "六位になると、六条まで移れる。";
  if (n <= 7) return "五位になると、五条まで移れて、土地が半町に広がる。";
  if (n <= 11) return "四位になると、四条まで移れて、築地塀のある家になる。";
  if (n <= 15) return "三位になると、三条まで移れて、土地が一町に広がる。";
  if (n <= 17) return "二位になると、二条まで移れる。";
  if (n <= 19) return "一位になると、一条まで移れて、建物がそろう。";
  return n < DAIJO ? "太政大臣になり、読解の庭の院をすべてよみがえらせると、四町の家を建てられる。" : null;
}

type Homes = Partial<Record<KyotoCapital, Plot>>;
const isPlot = (v: unknown): v is Plot =>
  !!v &&
  typeof v === "object" &&
  Number.isInteger((v as Plot).x) &&
  Number.isInteger((v as Plot).y);

const plain = (p: Plot): Plot => ({ x: p.x, y: p.y, ...(p.big ? { big: true } : {}) });

export function readHomes(): Homes {
  try {
    const v = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.kyotoHome) ?? "{}",
    ) as Homes | null;
    const out: Homes = {};
    for (const c of ["平城京", "平安京"] as const) {
      const p = v?.[c];
      if (isPlot(p)) out[c] = plain(p);
    }
    return out;
  } catch {
    return {};
  }
}
/** 選んだ土地を覚える。覚えたあとの全部を返す */
export function writeHome(cap: KyotoCapital, p: Plot): Homes {
  const all = { ...readHomes(), [cap]: plain(p) };
  try {
    localStorage.setItem(STORAGE_KEYS.kyotoHome, JSON.stringify(all));
  } catch {
    /* 保存できない端末では、開いている間だけ */
  }
  return all;
}
