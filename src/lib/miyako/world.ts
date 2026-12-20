/**
 * みんなの都（/kyoto）の組み立て。段階（lib/kyoto.ts）の進みから、名所・家並み・人・金雲の置き場所を決める。描くのは scene.ts。
 * 名所の位置は、条坊の記録（何条何坊何町）と、今の遺跡・寺の緯度経度を町の座標に直した値の両方で合わせた（2026-12-15 ユーザー「地図（位置）は正確に」。
 * 1 = 1町。x＝西端から東へ 0〜32、y＝北端から南へ 0〜36。平城京は外京 x 32〜44、平安京は北辺 y −2〜0。根拠と確かさは
 * E:/A2A/_work/kobun-kyoto/layout/ と kokugo-vault の下書き「平城京・平安京の名所の位置」）。宇治の平等院だけは遠いので、方角を合わせて雲の向こうに描く。
 * 建物は見えるように実物より大きく描いている。寺の中の細かい並び・家・木・畑・井戸・人・金雲は飾りで、史実の写しではない。
 * 同じ進みなら毎回同じ町になる（乱数は種を固定）。
 */
import { KYOTO_STAGES, type KyotoCapital } from "@/lib/kyoto";
import {
  A,
  C,
  P,
  box,
  gate,
  hatake,
  hitoSprite,
  house,
  ido,
  kiMaru,
  maki,
  matsu,
  mul,
  pagoda,
  poly,
  roof,
  sakura,
  spr,
  tana,
  wallSeg,
  yanagi,
  type HallOpts,
  type Pt,
  type Rect,
  type Sprite,
} from "./art";

import {
  DAIRI,
  DAIRI_R,
  INNER,
  KAIRO_AT,
  NANTEI,
  NORTH_YARDS,
  TAG_FIRST,
  WATARI,
  at as dairiPt,
  dairiProgress,
  rectOf,
} from "./dairi";
import { BASHO, basyoReady, miyakoOf } from "./dekigoto";
import { AREBEI, ARE_IE, ARE_MON, HASHI, IORI_E, ITAMON, KEMURI, KUSAMURA, KUZURE, NOBE, TAKAGI, TAKE, TOJIMON, TSUKA, TSUYUKUSA, YAMA } from "./dekigotoArt";
import { HEIJOKYU, kyuProgress, kyuRect, type Kyu } from "./heijokyu";
import { isOji, sizeOf, zoneFrom, type Home, type Plot } from "./ie";
import { homeParts, plotRect } from "./ieArt";
import { MY_TERA, type TeraTier } from "./tera";
import { IORI, MY_IORI, ioriOf } from "./iori";
import { H, small, type Art } from "./parts";

export type Site = {
  cap: KyotoCapital;
  id: string;
  name: string;
  /** 敷地（町） */
  r: Rect;
  wall?: boolean;
  yard?: string;
  pond?: Rect;
  ichi?: boolean;
  fest?: boolean;
  open?: boolean;
  parts?: readonly (readonly [number, number, Art])[];
  /** 1棟ずつ建てて、1棟ずつ説明が出る所（内裏） */
  bldg?: boolean;
  /** 平城宮の中の区画（heijokyu.ts の図の位置で描く） */
  kyu?: Kyu;
  trees?: number;
  palace?: readonly Rect[];
  /** 都から遠い所。手前に雲を置き、方角だけ合わせて近くに描く */
  far?: boolean;
  fl?: readonly Pt[];
};
export type WorldState = {
  capital: KyotoCapital;
  /** 完成した段階の数（平城京から通して） */
  built: number;
  /** 造っている段階の、材木（問題数）と大工（人数）の進み 0〜1 */
  wood: number;
  men: number;
  /** 現場に残っている材木の割合 0〜1（日の出に積まれ、日の入りまでに使い切る） */
  stock: number;
  /** 自分の家 */
  home?: Home | null;
  /** 出家した人の住む寺（tera.ts。name＝名所の名・tier＝寺での立場）。あれば家の代わりに描く */
  tera?: { name: string; tier: TeraTier } | null;
  /** 住んでいる山里の庵（iori.ts の id。都に住んでいれば null）。無ければ山里への札も出さない */
  iori?: string | null;
};
type Walk = {
  a: Pt;
  b: Pt;
  t: number;
  v: number;
  once?: boolean;
  /** 朝は門を開ける鼓の何時間後に出て、夕方は閉じる鼓の何時間後に帰るか */
  out: Pt;
};
export type Item = {
  /** 奥行き（x + y。小さいほど奥＝先に描く） */
  d: number;
  p?: Pt;
  s?: Sprite;
  /** 組み上がる途中の建物（進み 0〜1 と、半分の幅・奥行きを出すための大きさ） */
  rise?: number;
  hw?: number;
  hd?: number;
  /** 縮めて描いた建物の倍率（shrink） */
  rk?: number;
  /** その場で働く人 */
  hito?: readonly [number, number];
  /** 人の大きさ（内裏は実寸なので小さく） */
  hs?: number;
  ham?: number;
  /** 道を歩く人・牛車 */
  walk?: Walk;
  ox?: boolean;
  kind?: number;
  col?: number;
  /** 材木を運ぶ人の道のり */
  route?: readonly Pt[];
  t?: number;
};
export type Cloud = {
  p: Pt;
  w: number;
  n: number;
  sp: number;
  seed: number;
  t: string;
};
/** min＝この大きさ以上に寄ったときだけ出す小さい名札、max＝そこまで寄ったら消す */
/** sub＝都の外への札に書く方角と距離（横書きの板にする） */
export type Label = { p: Pt; t: string; sub?: string; now: boolean; min?: number; max?: number; mine?: boolean };
/** 自分の家の名札 */
export const MY_HOME = "わが家";
/** 都の外の雲林院・町の中の家の名札が出る大きさ */
const PLACE_SCALE = { out: 0.42, town: 1 };
/** 内裏の1棟ずつの名札と説明が出る大きさ */
export const BLDG_SCALE = 1.7;
type Ground = { r: Rect; c: string } | { r: Rect; pond: number };
type Cap = {
  first: number;
  last: number;
  areas: readonly Rect[];
  canal: readonly (readonly [number, number, number])[];
  /** 鴨川の流れ（x と y。今の川筋をもとにした目安） */
  kamo?: readonly Pt[];
  road: string;
  sento: string;
  bounds: Rect;
};
export type World = {
  st: WorldState;
  cap: Cap;
  items: Item[];
  clouds: Cloud[];
  /** 夜に灯のともる家 */
  lamps: Pt[];
  labels: Label[];
  ground: Ground[];
  focus: Pt;
  founded: boolean;
  roadOn: boolean;
  roadNow: boolean;
  f: number;
};

const NO = (id: string): number =>
  KYOTO_STAGES.findIndex((s) => s.id === id) + 1;
const HB: Rect = [-95, -110, 95, 60];
const G = (w: number): Art => ["gate" + w, HB, () => gate(w)],
  PG = (t: number, s: number): Art => [
    "pag" + t + s,
    [-40, -150, 40, 32],
    () => pagoda(t, s),
  ];
const HIWA = { cL: C.hiwada, cD: C.hiwadaD };
// 名所：r＝敷地（町）、wall＝築地塀、parts＝[x,y,絵]。大きさの分からない寺は敷地も飾り
export const SITES: readonly Site[] = [
  // 平城京
  {
    cap: "平城京",
    id: "heijo-suzakumon",
    name: "朱雀門",
    r: [15.2, 7.5, 16.8, 8.5],
    parts: [[16, 8, G(1.15)]],
    palace: [
      [12, 0, 20, 8],
      [20, 0, 22, 6],
    ],
  },
  {
    cap: "平城京",
    id: "heijo-daigokuden",
    name: "大極殿",
    r: [15, 1.2, 17, 3.7],
    wall: true,
    yard: C.michi,
    parts: [
      [
        16,
        2.1,
        H(1.45, 0.75, { two: true, pz: 10, wz: 15, rh: 20, shibi: true }),
      ],
      [15.25, 3.1, H(0.25, 0.7, { wz: 9, rh: 9, pz: 2 })],
      [16.75, 3.1, H(0.25, 0.7, { wz: 9, rh: 9, pz: 2 })],
    ],
  },
  ...HEIJOKYU.map((k): Site => ({ cap: "平城京", id: k.id, name: k.name, r: kyuRect(k.px), yard: "#f3e9cc", kyu: k })),
  {
    cap: "平城京",
    id: "heijo-ichi",
    name: "西市",
    r: [9, 30, 11, 32],
    ichi: true,
  },
  {
    cap: "平城京",
    id: "heijo-ichi",
    name: "東市",
    r: [25, 30, 27, 32],
    ichi: true,
  },
  {
    cap: "平城京",
    id: "kofukuji",
    name: "興福寺",
    r: [40.2, 8.2, 43.8, 11.8],
    wall: true,
    parts: [
      [41.4, 10.8, H(1.2, 0.75, {})],
      [43.3, 10.9, PG(5, 1)],
      [41.4, 9.5, H(0.8, 0.45, { wz: 10, rh: 12 })],
    ],
    trees: 4,
  },
  {
    cap: "平城京",
    id: "daibutsu",
    name: "東大寺",
    r: [45.6, 5, 49.2, 8.7],
    wall: true,
    parts: [
      [
        47.4,
        6.5,
        H(2, 1.25, { two: true, pz: 8, wz: 20, rh: 26, shibi: true, pw: 2 }),
      ],
      [46.2, 8, PG(7, 0.8)],
      [48.6, 8, PG(7, 0.8)],
    ],
    trees: 3,
  },
  {
    cap: "平城京",
    id: "toshodaiji",
    name: "唐招提寺",
    r: [8.1, 16.1, 9.9, 17.9],
    wall: true,
    parts: [
      [9.05, 17.25, H(1.15, 0.6, { pz: 6, rh: 18 })],
      [9.05, 16.5, H(0.8, 0.35, { wz: 9, rh: 10, pz: 2 })],
    ],
    trees: 5,
  },
  // 平安京
  {
    cap: "平安京",
    id: "rajomon",
    name: "羅城門",
    r: [15.1, 35.5, 16.9, 36.5],
    parts: [[16, 36, G(1.3)]],
  },
  {
    cap: "平安京",
    id: "daidairi",
    name: "大内裏",
    r: [12.2, -1.8, 19.8, 7.8],
    open: true,
    parts: [
      [16, 4.4, H(1.5, 0.8, { two: true, pz: 9, shibi: true })],
      [15.25, 5.9, H(0.35, 1.3, { wz: 9, rh: 9, pz: 2 })],
      [16.75, 5.9, H(0.35, 1.3, { wz: 9, rh: 9, pz: 2 })],
      [16, 8, G(1.15)],
      [14.3, 4.8, H(1, 0.6, {})],
    ],
    palace: [[12, -2, 20, 8]],
  },
  {
    cap: "平安京",
    id: "toji",
    name: "西寺",
    r: [12.2, 32.2, 13.8, 35.8],
    wall: true,
    parts: [
      [13, 34.8, H(1, 0.6, {})],
      [13, 33.9, H(0.8, 0.45, { wz: 10, rh: 12 })],
      [12.45, 35.45, PG(5, 0.9)],
    ],
    trees: 3,
  },
  {
    cap: "平安京",
    id: "toji",
    name: "東寺",
    r: [18.2, 32.2, 19.8, 35.8],
    wall: true,
    parts: [
      [19, 34.8, H(1, 0.6, {})],
      [19, 33.9, H(0.8, 0.45, { wz: 10, rh: 12 })],
      [19.55, 35.45, PG(5, 1)],
    ],
    trees: 3,
  },
  { cap: "平安京", id: "ichi", name: "西市", r: [10, 26, 12, 28], ichi: true },
  { cap: "平安京", id: "ichi", name: "東市", r: [20, 26, 22, 28], ichi: true },
  {
    cap: "平安京",
    id: "shinsenen",
    name: "神泉苑",
    r: [18.1, 8.2, 19.9, 11.8],
    wall: true,
    yard: C.kusa,
    pond: [18.3, 9.5, 19.7, 11.6],
    parts: [[19, 8.8, H(0.95, 0.45, { wz: 10, rh: 12, ...HIWA })]],
    trees: 5,
  },
  {
    cap: "平安京",
    id: "dairi",
    name: "内裏",
    r: DAIRI_R,
    yard: "#f3e9cc",
    bldg: true,
  },
  {
    cap: "平安京",
    id: "shinden",
    name: "高陽院",
    r: [22.15, 4.1, 24, 6],
    wall: true,
    yard: C.kusa,
    pond: [22.4, 5, 23.8, 5.9],
    parts: [
      [23.1, 4.5, H(0.75, 0.45, { wz: 9, rh: 13, pz: 3, post: C.ki, ...HIWA })],
      [23.75, 4.75, H(0.3, 0.4, { wz: 8, rh: 9, pz: 3, post: C.ki, ...HIWA })],
    ],
    trees: 4,
  },
  {
    cap: "平安京",
    id: "shinden",
    name: "堀河院",
    r: [22.15, 8.1, 23.1, 10],
    wall: true,
    yard: C.kusa,
    pond: [22.3, 9.1, 23, 9.9],
    parts: [
      [
        22.65,
        8.55,
        H(0.55, 0.42, { wz: 9, rh: 12, pz: 3, post: C.ki, ...HIWA }),
      ],
    ],
    trees: 2,
  },
  {
    cap: "平安京",
    // 2026-12-18 に「貴族の邸宅」から、東三条殿の段階へ移した
    id: "higashisanjo",
    name: "東三条殿",
    r: [24.1, 8.1, 24.95, 10],
    wall: true,
    yard: C.kusa,
    pond: [24.2, 9.1, 24.85, 9.9],
    parts: [
      [
        24.52,
        8.55,
        H(0.55, 0.42, { wz: 9, rh: 12, pz: 3, post: C.ki, ...HIWA }),
      ],
    ],
    trees: 2,
  },
  // 2026-12-18 教材に出る寺社・邸宅（位置は E:/A2A/_work/kobun-machi/jisha-research.md の「地図の座標への直し方」）。
  // 仁和寺・北野天満宮は京の北西の外。仁和寺の点 (−3.0, −5.7) は地図の北の角に近い
  {
    cap: "平安京",
    id: "ninnaji",
    name: "仁和寺",
    r: [-3.9, -6.4, -2.1, -5.0],
    wall: true,
    parts: [
      [-2.85, -5.45, H(0.8, 0.45, {})],
      [-3.45, -6.0, H(0.6, 0.35, { wz: 10, rh: 12 })],
    ],
    trees: 3,
  },
  {
    cap: "平安京",
    id: "kitano",
    name: "北野天満宮",
    r: [10.4, -4.7, 11.6, -3.5],
    wall: true,
    yard: C.kusa,
    parts: [[11, -4.2, H(0.7, 0.45, { wz: 10, rh: 13, pz: 3, post: C.shu, ...HIWA })]],
    trees: 4,
  },
  {
    cap: "平安京",
    id: "aoi",
    name: "賀茂祭",
    r: [22, -2.6, 30, -1.7],
    fest: true,
  },
  // 土御門殿は左京一条四坊十五・十六町（x 31〜32、y 0〜2）。法成寺はその東、東京極大路と鴨川の間の二町四方（x 32〜34、y 0〜2）
  {
    cap: "平安京",
    id: "tsuchimikado",
    name: "土御門殿",
    r: [31.1, 0.2, 31.85, 1.95],
    wall: true,
    yard: C.kusa,
    pond: [31.2, 1.15, 31.75, 1.85],
    parts: [[31.47, 0.6, H(0.5, 0.38, { wz: 9, rh: 12, pz: 3, post: C.ki, ...HIWA })]],
    trees: 2,
  },
  {
    cap: "平安京",
    id: "hojoji",
    name: "法成寺",
    r: [32.25, 0.15, 33.95, 1.95],
    wall: true,
    yard: C.kusa,
    pond: [32.45, 1.0, 33.75, 1.7],
    parts: [
      [33.35, 0.55, H(1.1, 0.45, {})],
      [32.6, 0.5, H(0.4, 0.3, { wz: 9, rh: 10, pz: 2 })],
    ],
    trees: 3,
  },
  {
    cap: "平安京",
    id: "byodoin",
    name: "宇治の平等院",
    far: true,
    r: [18.3, 42, 21.7, 45.4],
    yard: C.kusa,
    pond: [18.9, 42.3, 21.5, 45.1],
    parts: [
      [19.3, 43.7, H(0.6, 0.85, { two: true, wz: 10, rh: 14, shibi: true })],
      [19.2, 42.85, H(0.28, 0.7, { wz: 9, rh: 8, pz: 2 })],
      [19.2, 44.55, H(0.28, 0.7, { wz: 9, rh: 8, pz: 2 })],
    ],
    trees: 6,
  },
  {
    cap: "平安京",
    id: "hosshoji",
    name: "法勝寺（白河）",
    r: [43.8, 6.5, 46.2, 9.9],
    wall: true,
    yard: C.kusa,
    pond: [44.1, 8.1, 45.9, 9.7],
    parts: [
      [45, 7.3, H(1.3, 0.7, {})],
      [45, 8.9, PG(9, 1.15)],
    ],
    trees: 4,
  },
  {
    cap: "平安京",
    id: "sanjusangendo",
    name: "蓮華王院",
    r: [34.2, 26.9, 35.9, 30.9],
    wall: true,
    parts: [[35.05, 28.9, H(0.7, 3.1, { wz: 12, rh: 15 })]],
    trees: 5,
  },
];
/** 町がすべて埋まったときの町の人の数（2026-12-15 ユーザー「人が多すぎだな」で、試作の約740人から減らした） */
const FOLK = 170;

export const CAPS: Record<KyotoCapital, Cap> = {
  平城京: {
    first: 1,
    last: 13,
    areas: [
      [0, 0, 32, 36],
      [32, 4, 44, 20],
    ],
    canal: [
      [11.6, -3, 39],
      [26, 0, 36],
    ],
    sento: "heijo-sento",
    road: "heijo-suzaku",
    bounds: [-4, -4, 52, 40],
  },
  平安京: {
    first: 14,
    last: 32,
    areas: [[0, -2, 32, 36]],
    canal: [
      [22, -2, 36],
      [10, -2, 36],
    ],
    kamo: [
      [34.4, -12],
      [35, -3],
      [35, 15],
      [34.5, 18],
      [33.2, 21.5],
      [33, 30],
      [33, 50],
    ],
    sento: "heian-sento",
    road: "suzaku",
    bounds: [-4, -6, 49, 47],
  },
};
/** 地図のどこかが変わる段階の id（名所・遷都・大路・花の都）。段階を足したときの抜けをテストで見つける */
export const DRAWN_STAGE_IDS: ReadonlySet<string> = new Set([
  ...SITES.map((s) => s.id),
  ...Object.values(CAPS).flatMap((c) => [c.sento, c.road]),
  "hana",
]);

/** 鴨川の、その y での x（川の無い都は遠くの値） */
export const kamoAt = (cap: Cap, y: number): number => {
  const k = cap.kamo;
  if (!k) return 999;
  const i = Math.max(
    1,
    Math.min(
      k.length - 1,
      k.findIndex((p) => p[1] >= y),
    ),
  );
  const [a, b] = [k[i - 1], k[i]];
  const t = Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1])));
  return a[0] + (b[0] - a[0]) * t;
};

/** 内裏の絵の縮め方 */
const DK = 4;
const DH = (r: Rect, o: HallOpts): Art =>
  small(DK, H(+((r[2] - r[0]) * DK).toFixed(2), +((r[3] - r[1]) * DK).toFixed(2), { ov: 0.08, ...o }));

/** 平城宮の建物の絵の縮め方 */
const KYU = 2.6;

const inR = (r: Rect, x: number, y: number, m = 0): boolean =>
  x > r[0] - m && x < r[2] + m && y > r[1] - m && y < r[3] + m;
const TREE: Record<"m" | "k" | "s" | "w" | "y", Art> = {
  m: ["matsu", [-16, -34, 16, 6], matsu],
  k: ["kimaru", [-14, -28, 14, 6], kiMaru],
  s: ["sk0", [-16, -30, 16, 6], () => sakura(0)],
  w: ["sk1", [-16, -30, 16, 6], () => sakura(1)],
  y: ["yana", [-14, -28, 14, 6], yanagi],
};
const MAKI = (n: number): Art => [`maki${n}`, [-16, -24, 26, 8], () => maki(n)];
const pile = (stock: number) => Math.max(1, Math.round(10 * stock));
const MON: Art = [
  "mon",
  [-40, -45, 40, 20],
  () => {
    box(-0.2, -0.1, 0.2, 0.1, 0, 11, C.go, C.goD);
    poly(
      [P(-0.1, 0.1, 0), P(0.1, 0.1, 0), P(0.1, 0.1, 9), P(-0.1, 0.1, 9)],
      "#7c5b41",
    );
    roof(-0.27, -0.18, 0.27, 0.18, 11, 8, "x", 0, C.kawara, C.kawaraD, {
      n: 6,
      up: 1,
    });
  },
];
const TANA = (i: number, j: number): Art => {
  const c = (i + j * 3) % 4;
  return [`tana${c}`, [-24, -32, 24, 16], () => tana(c)];
};

type Cell = { x: number; y: number; o: number; q: number };
type Folk = { at: number; item: Item };
const PLANS = new Map<KyotoCapital, { cells: Cell[]; folk: Folk[] }>();
/** 都ごとの家並みの割り付けと町の人。進みによらないので、1度だけ作って使い回す */
function townPlan(capital: KyotoCapital): { cells: Cell[]; folk: Folk[] } {
  const hit = PLANS.get(capital);
  if (hit) return hit;
  const cap = CAPS[capital],
    sites = SITES.filter((s) => s.cap === capital),
    R = mul(7);
  // 家並み：1町を 2×2 に割り、朱雀大路と宮の近くから埋まる
  const cells: Cell[] = [];
  for (const [a, b, c, d] of cap.areas)
    for (let x = a; x < c; x += 0.5)
      for (let y = b; y < d; y += 0.5) {
        // 大路の手前（北と西）の家は、道に出ないように少し引く
        const X = x + (x % 1 ? (isOji(x + 0.5) ? 0.13 : 0.2) : 0.3),
          Y = y + (y % 1 ? (isOji(y + 0.5) ? 0.13 : 0.2) : 0.3);
        if (
          sites.some(
            (s) =>
              (!s.fest && inR(s.r, X, Y, 0.22)) ||
              (s.palace ?? []).some((p) => inR(p, X, Y, 0.05)),
          )
        )
          continue;
        if (
          (Math.abs(X - 16) < 0.7 && Y > 8) ||
          cap.canal.some((k) => Math.abs(X - k[0]) < 0.3)
        )
          continue;
        cells.push({
          x: X,
          y: Y,
          o: Math.abs(X - 16) * 0.9 + Y * 0.55 + R() * 11,
          q: R(),
        });
      }
  cells.sort((p, q) => p.o - q.o);
  const folk: Folk[] = [];
  // 町の人：家の並び順に受け持ち、そこまで町が広がると現れる。名所と宮の中・池は通らない
  const blocked = (X: number, Y: number, ox: boolean) =>
    sites.some(
      (s) =>
        (!s.fest && inR(s.r, X, Y, 0.05)) ||
        (s.palace ?? []).some((p) => inR(p, X, Y, ox ? 0.1 : -0.02)), // 牛車は、塀に掛かる塀ぎわも通らない
    );
  for (let i = 0; i < FOLK; i++) {
    const R = mul(1000 + i * 7);
    const k = Math.trunc(((i + R()) / FOLK) * cells.length);
    const c = cells[k],
      hz = R() < 0.5,
      // 牛車は小路より幅があるので、大路だけを通る
      ox = i % 29 === 0,
      big = R() < 0.5 || ox;
    const rd = (k: number) => (big ? Math.round(k / 4) * 4 : Math.round(k));
    const x = hz ? c.x : rd(c.x),
      y = hz ? rd(c.y) : c.y,
      len = 1 + R() * 2.5,
      t = R(),
      v = 0.16 + R() * 0.12,
      // 起きて出てくる時刻と、家へ帰る時刻
      out: Pt = [R() * 1.5, R() * 1.5 - 0.5];
    const ar = cap.areas.find((r) => inR(r, x, y, 0.01));
    if (!ar) continue;
    const m = hz ? x : y,
      p0 = Math.max(hz ? ar[0] : ar[1], m - len),
      p1 = Math.min(hz ? ar[2] : ar[3], m + len);
    const at = (k: number): Pt =>
      hz ? [p0 + (p1 - p0) * k, y] : [x, p0 + (p1 - p0) * k];
    if (
      Array.from({ length: 13 }, (_, k) => at(k / 12)).some((q) =>
        blocked(q[0], q[1], ox),
      )
    )
      continue;
    folk.push({
      at: k,
      item: {
        d: 99,
        walk: { a: at(0), b: at(1), t, v, out },
        ox,
        kind: [1, 2, 3, 1, 5, 3][i % 6],
        col: i,
      },
    });
  }
  const plan = { cells, folk };
  PLANS.set(capital, plan);
  return plan;
}

const PLOTS = new Map<KyotoCapital, Plot[]>();
/** 家を建てられる1町の土地（名所・宮・朱雀大路・堀川に掛からない所）。朱雀大路と宮に近い順（名所のすぐ隣は後ろ） */
export function plotsOf(capital: KyotoCapital): Plot[] {
  const hit = PLOTS.get(capital);
  if (hit) return hit;
  const count = new Map<string, number>();
  for (const c of townPlan(capital).cells) {
    const k = `${Math.floor(c.x)},${Math.floor(c.y)}`;
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  const sites = SITES.filter((s) => s.cap === capital && !s.kyu);
  const far = (p: Plot) =>
    Math.abs(p.x + 0.5 - 16) +
    Math.max(0, p.y - 8) +
    (sites.some((s) => inR(s.r, p.x + 0.5, p.y + 0.5, 2.5)) ? 8 : 0);
  const out = [...count]
    .filter(([, n]) => n === 4)
    .map(([k]) => {
      const [x, y] = k.split(",").map(Number);
      return { x, y };
    })
    // 町で見つける出来事の場所（dekigoto.ts）は空けておく
    .filter(
      ({ x, y }) =>
        !BASHO.some((b) => miyakoOf(b) === capital && inR([x, y, x + 1, y + 1], (b.r[0] + b.r[2]) / 2, (b.r[1] + b.r[3]) / 2)),
    )
    .sort((a, b) => far(a) - far(b) || b.x - a.x);
  PLOTS.set(capital, out);
  return out;
}
/** その位階の段（1〜21）で選べる土地。big なら、大路をまたがない 2×2 町 */
export function plotsFor(capital: KyotoCapital, n: number, big = false): Plot[] {
  const all = plotsOf(capital).filter((p) => p.y >= zoneFrom(n));
  if (!big) return all;
  const has = new Set(all.map((p) => `${p.x},${p.y}`));
  return all
    .filter(
      ({ x, y }) =>
        x % 2 === 0 &&
        y % 2 === 0 &&
        has.has(`${x + 1},${y}`) &&
        has.has(`${x},${y + 1}`) &&
        has.has(`${x + 1},${y + 1}`),
    )
    .map((p) => ({ ...p, big: true }));
}

export function makeWorld(st: WorldState): World {
  const cap = CAPS[st.capital];
  const R = mul(42);
  const f = Math.min(st.wood, st.men);
  const sites = SITES.filter((s) => s.cap === st.capital);
  const items: Item[] = [],
    clouds: Cloud[] = [],
    labels: Label[] = [],
    lamps: Pt[] = [],
    ground: Ground[] = [];
  const on = (id: string) => NO(id) <= st.built;
  // 前からその土地に自分の家があれば、出来事の家は建てない
  const mine = (r: Rect) =>
    !!st.home &&
    st.home.x < r[2] &&
    st.home.x + sizeOf(st.home) > r[0] &&
    st.home.y < r[3] &&
    st.home.y + sizeOf(st.home) > r[1];
  const basho = BASHO.filter((b) => miyakoOf(b) === st.capital && basyoReady(b.stage, st.built) && !mine(b.r));
  const cur = (id: string) => NO(id) === st.built + 1;
  const founded = st.built >= cap.first;
  const roadOn = on(cap.road),
    roadNow = cur(cap.road);
  // 花の都：造っている間は進みに合わせて桜が増える
  const bloom = (x: number, y: number) =>
    st.capital === "平安京" &&
    (on("hana") || (cur("hana") && mul(Math.round(x * 911 + y * 7919))() < f));
  let focus: Pt | null = null;

  const add = (x: number, y: number, a: Art, d = x + y) =>
    items.push({ d, p: P(x, y), s: spr(...a) });
  /** 築地塀。南の真ん中は門（gap があれば門を描かずにその幅だけ空ける） */
  const wall = (r: Rect, gap?: number) => {
    const [a, b, c, d] = r;
    const seg = (x: number, y: number, len: number, dir: "x" | "y") => {
      for (let i = 0; i < len - 1e-6; i += 0.5) {
        const l = Math.min(0.5, len - i);
        const X = dir === "x" ? x + i : x,
          Y = dir === "x" ? y : y + i;
        if (
          dir === "x" &&
          Math.abs(y - d) < 1e-6 &&
          Math.abs(X + l / 2 - (a + c) / 2) < (gap ?? 0.3)
        )
          continue;
        add(
          X,
          Y,
          [
            `wall${dir}${l.toFixed(2)}`,
            [-30, -20, 30, 20],
            () => wallSeg(l, dir),
          ],
          X + Y + l / 2,
        );
      }
    };
    seg(a, b, c - a, "x");
    seg(a, b, d - b, "y");
    seg(c, b, d - b, "y");
    seg(a, d, c - a, "x");
    if (gap === undefined) add((a + c) / 2, d, MON, (a + c) / 2 + d + 0.05);
  };

  /** 辺に沿って、長さ step の絵を並べる（gaps＝門の所は空ける） */
  const along = (
    r: Rect,
    sides: string,
    step: number,
    art: (len: number, dir: "x" | "y") => Art,
    center: boolean,
    gaps: readonly Rect[],
  ) => {
    const [a, b, c, d] = r;
    for (const [k, x, y, len, dir] of [
      ["n", a, b, c - a, "x"],
      ["w", a, b, d - b, "y"],
      ["e", c, b, d - b, "y"],
      ["s", a, d, c - a, "x"],
    ] as const) {
      if (!sides.includes(k)) continue;
      const m = Math.round(len / step),
        l = len / m;
      for (let i = 0; i < m; i++) {
        const X = dir === "x" ? x + l * (i + 0.5) : x,
          Y = dir === "x" ? y : y + l * (i + 0.5);
        if (gaps.some((g) => inR(g, X, Y, 0.01))) continue;
        if (center) add(X, Y, art(l, dir));
        else add(dir === "x" ? X - l / 2 : X, dir === "x" ? Y : Y - l / 2, art(l, dir), X + Y);
      }
    }
  };
  const tsuiji = (len: number, dir: "x" | "y"): Art =>
    small(3, [
      `wall${dir}${(len * 3).toFixed(2)}`,
      [-34, -24, 34, 24],
      () => wallSeg(len * 3, dir),
    ]);

  /** 平城宮の区画：f まで建てた所（1 なら全部）。囲いは初めからある */
  const drawKyu = (k: Kyu, f: number) => {
    const { done, now } = kyuProgress(k, f);
    const gates = (k.gates ?? []).map(kyuRect);
    if (k.pond) ground.push({ r: kyuRect(k.pond), pond: 1 });
    /** 図の四角を、四方へ m だけ太らせた建物 */
    const hall = (q: Rect, n: number, m: number, o: HallOpts) => {
      const w = q[2] - q[0] + m * 2,
        d = q[3] - q[1] + m * 2;
      return {
        x: (q[0] + q[2]) / 2,
        y: (q[1] + q[3]) / 2,
        w,
        d,
        a: small(n, H(+(w * n).toFixed(2), +(d * n).toFixed(2), { ov: 0.08, ...o })),
      };
    };
    const kairo = (len: number, dir: "x" | "y"): Art =>
      hall(dir === "x" ? [0, 0, len, 0.07] : [0, 0, 0.07, len], KYU, 0, { ov: 0.02, ins: 0, wz: 9, rh: 8, pz: 2, up: 0 }).a;
    for (const w of k.fences)
      along(kyuRect(w.px), w.sides ?? "nwes", w.kairo ? 0.2 : 0.14, w.kairo ? kairo : tsuiji, !!w.kairo, gates);
    // 馬寮の出入り口は門の形が分からないので、空けるだけ
    if (k.name !== "馬寮")
      for (const g of gates) {
        const q = hall(g, KYU, 0.02, { wz: 14, rh: 11, pz: 3, post: C.shu });
        add(q.x, q.y, q.a, q.x + q.y + 0.02);
      }
    k.halls.forEach((px, i) => {
      if (i > done || (i === done && now <= 0)) return;
      const main = !!k.main && i === 0,
        dai = main && k.id === "heijo-daigokuden2",
        n = dai ? 1.7 : KYU;
      const { x, y, w, d, a } = hall(
        kyuRect(px),
        n,
        k.pad,
        dai
          ? { two: true, pz: 8, wz: 13, rh: 17, shibi: true }
          : {
              wz: main ? 14 : 11,
              rh: main ? 18 : 13,
              pz: main ? 6 : 3,
              post: k.roof === "hiwada" ? C.ki : C.shu,
              ...(k.roof === "hiwada" ? HIWA : {}),
            },
      );
      if (i < done) return add(x, y, a);
      items.push({ d: x + y, p: P(x, y), s: spr(...a), rise: now, hw: w, hd: d, rk: n });
      // 建てている棟の前で大工が働き、材木が積んである
      const m = Math.max(1, Math.round(4 * st.men));
      for (let j = 0; j < m; j++)
        items.push({
          d: x + y + d / 2 + 0.06,
          p: P(x - w / 2 + (w * (j + 0.5)) / m, y + d / 2 + 0.05),
          hito: [4, j],
          ham: j,
          hs: 0.5,
        });
      if (st.stock > 0) add(x - w / 2 - 0.05, y + d / 2 + 0.06, small(2.5, MAKI(pile(st.stock))));
    });
  };

  /** 内裏：f まで建てた所（1 なら全部）。外郭の築地は初めからある */
  const drawDairi = (f: number) => {
    const { done, now } = dairiProgress(f);
    const tags: Label[] = [];
    for (const r of NORTH_YARDS) ground.push({ r, c: "#efe2bd" });
    if (done > 0) ground.push({ r: NANTEI, c: "#fffaf0" });
    const gateRects = DAIRI.filter((g) => g.kind).map((g) => rectOf(g.px));
    along(DAIRI_R, "nwes", 0.12, tsuiji, false, gateRects);
    for (const r of NORTH_YARDS) along(r, r[2] > 18.7 ? "ws" : "wes", 0.12, tsuiji, false, []);
    if (done > KAIRO_AT)
      along(
        INNER,
        "nwes",
        0.25,
        (len, dir) => {
          const w = dir === "x" ? len : 0.075,
            d = dir === "x" ? 0.075 : len;
          return DH([0, 0, w, d], { ov: 0.02, ins: 0, wz: 10, rh: 9, pz: 3, up: 0, ...HIWA });
        },
        true,
        gateRects,
      );
    const art = (b: (typeof DAIRI)[number], r: Rect): Art => {
      if (b.kind === "outer" || b.kind === "gate") {
        const roofC = b.kind === "gate" ? HIWA : {};
        return DH(r, { ov: 0.1, wz: 16, rh: 13, pz: 4, ...roofC });
      }
      const main = b.name === "紫宸殿";
      return DH(r, { wz: main ? 17 : 12, rh: main ? 24 : 15, pz: main ? 8 : 4, post: main ? C.shu : C.ki, ...HIWA });
    };
    DAIRI.forEach((b, i) => {
      if (i > done || (i === done && now <= 0)) return;
      const r = rectOf(b.px),
        [x, y] = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
      if (i < done) add(x, y, art(b, r));
      else
        items.push({
          d: x + y,
          p: P(x, y),
          s: spr(...art(b, r)),
          rise: now,
          hw: r[2] - r[0],
          hd: r[3] - r[1],
          rk: DK,
        });
      tags.push({ p: [P(x, y)[0], P(x, y)[1] - 7], t: b.name, now: i === done, min: BLDG_SCALE });
      // 建てている棟の前で大工が働き、材木が積んである
      if (i === done) {
        const n = Math.max(1, Math.round(4 * st.men));
        for (let k = 0; k < n; k++)
          items.push({
            d: x + r[3] + 0.06,
            p: P(r[0] + ((r[2] - r[0]) * (k + 0.5)) / n, r[3] + 0.05),
            hito: [4, k],
            ham: k,
            hs: 0.4,
          });
        if (st.stock > 0) add(r[0] - 0.04, r[3] + 0.05, small(3, MAKI(pile(st.stock))));
      }
    });
    const pri = (t: Label) => {
      const k = TAG_FIRST.indexOf(t.t);
      return t.now ? -1 : k < 0 ? TAG_FIRST.length : k;
    };
    labels.push(...tags.sort((a, b) => pri(a) - pri(b)));
    const has = (name: string) => DAIRI.findIndex((b) => b.name === name) < done;
    for (const [px, p, q] of WATARI) {
      if (!has(p) || !has(q)) continue;
      const r = rectOf(px);
      add((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, DH(r, { ov: 0.04, ins: 0, wz: 7, rh: 5, pz: 3, up: 0, post: C.ki, ...HIWA }));
    }
    // 右近の橘・左近の桜と、壺（中庭）の木
    for (const [x, y, t, k, name] of [
      [655, 905, TREE.k, 3, "紫宸殿"],
      [735, 905, TREE.s, 3, "紫宸殿"],
      [488, 675, TREE.y, 4, "飛香舎"],
      [495, 580, TREE.s, 4, "凝華舎"],
      [902, 686, TREE.w, 4, "昭陽舎"],
      [890, 548, TREE.k, 4, "淑景舎"],
    ] as const)
      if (has(name)) add(...dairiPt(x, y), small(k, t));
  };

  const drawDone = (s: Site) => {
    if (s.bldg) return drawDairi(1);
    if (s.kyu) return drawKyu(s.kyu, 1);
    // 名所ごとの種（建っても、町のほかの並びが変わらない）
    const R = mul(Math.round(s.r[0] * 131 + s.r[1] * 17));
    const [a, b, c, d] = s.r;
    if (s.pond) ground.push({ r: s.pond, pond: 1 });
    for (const p of s.palace ?? []) {
      ground.unshift({ r: p, c: "#f1e4c4" });
      wall(p, 0.75);
    }
    const yard =
      s.id === "daidairi" || s.id === "heijo-suzakumon"
        ? s.palace?.[0]
        : undefined;
    if (yard) {
      for (let i = 0; i < 34; i++) {
        const X = yard[0] + 0.4 + R() * (yard[2] - yard[0] - 0.8),
          Y = yard[1] + 0.4 + R() * (yard[3] - yard[1] - 0.8);
        if (
          Math.abs(X - 16) <= 1.9 ||
          sites.some((o) => !o.open && inR(o.r, X, Y, 0.3))
        )
          continue;
        if (
          (s.parts ?? []).some(
            (q) => Math.abs(q[0] - X) < 1 && Math.abs(q[1] - Y) < 0.9,
          )
        )
          continue;
        add(X, Y, i % 3 ? TREE.m : TREE.k);
      }
    }
    if (s.wall) wall(s.r);
    for (const [x, y, k] of s.parts ?? []) add(x, y, k);
    if (s.ichi)
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++)
          add(a + 0.3 + i * 0.47, b + 0.4 + j * 0.6, TANA(i, j));
    for (let i = 0; i < (s.trees ?? 0); i++) {
      const e = i % 4,
        t = 0.12 + R() * 0.76;
      const x = e === 0 ? a + 0.22 : e === 1 ? c - 0.22 : a + (c - a) * t;
      const y = e < 2 ? b + (d - b) * t : e === 2 ? b + 0.24 : d - 0.3;
      add(x, y, i % 2 && bloom(x, y) ? TREE.s : R() < 0.6 ? TREE.m : TREE.k);
    }
    // 左近の桜・右近の橘（紫宸殿の南庭）
    if (s.fl) {
      add(s.fl[0][0], s.fl[0][1], TREE.k);
      add(s.fl[1][0], s.fl[1][1], TREE.s);
    }
  };

  const drawNow = (s: Site) => {
    const [a, b, c, d] = s.r;
    focus = focus ?? [(a + c) / 2, (b + d) / 2];
    ground.push({ r: s.r, c: "#e9d3a2" });
    if (s.bldg) return drawDairi(f);
    if (s.kyu) return drawKyu(s.kyu, f);
    if (s.pond && s.id !== "hosshoji")
      ground.push({ r: s.pond, pond: Math.max(0.02, f) });
    if (s.ichi)
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++)
          if ((i + j * 4) / 12 < f)
            add(a + 0.3 + i * 0.47, b + 0.4 + j * 0.6, TANA(i, j));
    for (const [x, y, k] of s.parts ?? []) {
      const m = k[0].match(/hall([\d.]+),([\d.]+)/);
      items.push({
        d: x + y,
        p: P(x, y),
        s: spr(...k),
        rise: f,
        hw: Number(m?.[1] ?? 0.8),
        hd: Number(m?.[2] ?? 0.8),
      });
    }
    // 現場の材木の山＝その日に使う残り、大工の人数＝人数の進み
    if (st.stock > 0)
      add(a - 0.12, d + 0.18, MAKI(pile(st.stock)), a + d + 0.6);
    const n = Math.max(1, Math.round(4 * st.men));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / 4;
      items.push({
        d: a + (c - a) * u + d + 0.22,
        p: P(a + 0.15 + (c - a - 0.3) * u, d + 0.2 + (i % 2) * 0.1),
        hito: [4, i],
        ham: i,
      });
    }
  };

  if (founded) {
    for (const s of sites) {
      const [a, b, c, d] = s.r,
        mid = P((a + c) / 2, (b + d) / 2);
      const done = on(s.id),
        now = cur(s.id);
      const at: Pt = [
        mid[0],
        s.kyu ? Math.min(P(a, b)[1] + 4, mid[1] - 44) : Math.min(P(a, b)[1] + 6, mid[1] - (s.ichi ? 30 : 72)),
      ];
      if ((done || now) && !s.fest && !s.open && (s.wall || s.ichi || s.yard))
        ground.push({ r: s.r, c: s.yard ?? "#efdfb9" });
      if (done) drawDone(s);
      if (now) drawNow(s);
      if (s.fest && (done || now)) {
        const k = done ? 14 : Math.max(2, Math.round(14 * f));
        for (let i = 0; i < k; i++)
          items.push({
            d: 99,
            walk: {
              a: [19, -2.15],
              b: [33, -2.15],
              t: i / 14,
              v: 0,
              once: true,
              out: [0.5, 0],
            },
            ox: i % 6 === 2,
            kind: [2, 1, 3, 2, 5, 5][i % 6],
            col: i,
          });
      }
      if (s.far && (done || now))
        for (let i = 0; i < 4; i++)
          clouds.push({
            p: P(19.5 + i * 3, 38.4),
            w: 330,
            n: 1,
            sp: 20,
            seed: 90 + i,
            t: "",
          });
      if (done || now) labels.push({ p: at, t: s.name, now, max: s.bldg ? BLDG_SCALE : undefined });
      else
        clouds.push({
          p: mid,
          w: Math.round(
            Math.max(90, (c - a + d - b) * A * (s.open ? 0.95 : 0.82)),
          ),
          n: s.open ? 5 : 2,
          sp: ((d - b + c - a) * A) / 4,
          seed: Math.abs(Math.trunc(a * 7 + b)),
          t: s.name,
        });
    }
    if (roadNow) {
      const y = 36 - 28 * f;
      focus = [16, y];
      for (let i = 0; i < 4; i++)
        items.push({
          d: 99,
          p: P(16 + (i % 2 ? 0.3 : -0.3), y + i * 0.12),
          hito: [4, i],
          ham: i,
        });
      if (st.stock > 0) add(15.2, y, MAKI(pile(st.stock)));
      labels.push({ p: P(15.5, y), t: "朱雀大路", now: true });
    }
    if (roadOn)
      for (let y = 9; y < 36; y++)
        if (y % 4)
          for (const x of [15.42, 16.58])
            add(x, y, y % 3 === 0 && bloom(x, y) ? TREE.s : TREE.y);

    // 町で見つける出来事の場所（dekigoto.ts）
    const NIWA: Record<string, string> = {
      mushi: "#efe2bd", ki: "#dccf9c", nakagawa: "#efe2bd", tsuiji: "#e2d3a4",
      haiin: "#bfc08a", sanjo: "#efe2bd", jimoku: "#efe2bd", kobai: "#e6dcb0", rokujo: "#e9dcb0",
      kasuga: "#dccf9c", kasugano: "#cdd292", saho: "#efe2bd", nishiichi: "#efdfb9",
      higashiichi: "#efdfb9", ochikubo: "#efe2bd", kagero: "#efe2bd", izumi: "#dccf9c", higuchi: "#dcc79a",
      shunzei: "#efe2bd", atsukane: "#efe2bd", akutagawa: "#bfc08a", heichu: "#efe2bd",
    };
    /** 北と西だけの塀（庭の場面を隠さない） */
    const oku = ([x0, y0, x1, y1]: Rect) => {
      const l = (x1 - x0) / 2,
        m = (y1 - y0) / 2;
      for (const i of [0, 1]) {
        add(x0 + i * l, y0, [`wallx${l.toFixed(2)}`, [-30, -20, 30, 20], () => wallSeg(l, "x")], x0 + i * l + y0 + l / 2);
        add(x0, y0 + i * m, [`wally${m.toFixed(2)}`, [-30, -20, 30, 20], () => wallSeg(m, "y")], x0 + y0 + i * m + m / 2);
      }
    };
    for (const b of basho) {
      const [x0, y0, x1, y1] = b.r,
        x = (x0 + x1) / 2;
      const yard = { unrin: "#efe2bd", seimei: "#efe2bd", tsurayuki: "#cfc894", ryoshu: "#dcc79a", minami: "#f3e9cc", ...NIWA }[b.id];
      if (yard) ground.push({ r: b.r, c: yard });
      if (b.id === "unrin") {
        wall([x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1]);
        add(x, y0 + 0.6, H(0.95, 0.45, { wz: 10, rh: 13, ...HIWA }));
        for (const [u, v, t] of [
          [0.25, 0.4, TREE.m],
          [1.75, 0.45, TREE.k],
          [1.7, 1.75, TREE.m],
          [0.3, 1.2, TREE.k],
        ] as const)
          add(x0 + u, y0 + v, t);
      }
      if (b.id === "seimei") {
        wall(b.r);
        add(x, y0 + 0.32, H(0.42, 0.28, { wz: 9, rh: 10, pz: 2, ...HIWA }));
        add(x1 - 0.12, y0 + 0.45, small(1.6, TREE.m));
      }
      if (b.id === "tsurayuki") {
        for (const [wx, wy, l, dir] of [
          [x0, y0, 0.3, "x"],
          [x0 + 0.45, y0, 0.3, "x"],
          [x0, y0 + 0.1, 0.25, "y"],
          [x1, y0, 0.2, "y"],
          [x1, y0 + 0.4, 0.25, "y"],
          [x0, y1, 0.16, "x"],
        ] as const)
          add(wx, wy, AREBEI(l, dir), wx + wy + l / 2);
        add(x - 0.04, y0 + 0.28, ARE_IE);
        add(x, y1, ARE_MON, x + y1 + 0.03);
        for (const [u, v] of [
          [0.12, 0.5],
          [0.62, 0.5],
          [0.66, 0.2],
          [0.3, 0.56],
        ])
          add(x0 + u, y0 + v, KUSAMURA);
      }
      if (b.id === "mushi") {
        oku(b.r);
        add(x, y0 + 0.2, H(0.5, 0.22, { wz: 9, rh: 9, pz: 3, ...HIWA }));
        add(x1 - 0.06, y0 + 0.2, small(1.6, TREE.k));
      }
      if (b.id === "ki") {
        add(x0 + 0.26, y0 + 0.24, ["h1", [-26, -30, 26, 16], () => house(1)]);
        add(x0 + 0.58, y0 + 0.5, TAKAGI);
        add(x1 - 0.08, y0 + 0.2, TREE.k);
      }
      if (b.id === "taketori") {
        add(x0 + 0.2, y0 - 0.9, YAMA(84));
        add(x0 + 1.7, y0 - 1.1, YAMA(96));
        add(x0 + 0.95, y0 + 0.9, ["h7", [-26, -30, 26, 16], () => house(7)]);
        for (const [u, v] of [
          [0.1, 0.1], [0.45, 0.25], [0.8, 0.1], [1.15, 0.3], [1.5, 0.15], [1.85, 0.4],
          [0.2, 0.6], [1.6, 0.5], [2, 0.6], [0.2, 1], [0, 1.4], [2.2, 0.2],
        ])
          add(x0 + u, y0 + v, TAKE);
      }
      if (b.id === "nakagawa") {
        ground.push({ r: [32.27, 2.1, 32.41, 8.2], c: C.mizu }, { r: [32.27, 8.2, kamoAt(cap, 8.2), 8.34], c: C.mizu });
        add(32.34, 4.05, HASHI);
        // 門は川に向く（西）
        add(x0, y0, ["wally0.28", [-30, -20, 30, 20], () => wallSeg(0.28, "y")], x0 + y0 + 0.14);
        add(x0, 4.05, ITAMON("y"));
        add(x0, 4.22, ["wally0.28", [-30, -20, 30, 20], () => wallSeg(0.28, "y")], x0 + 4.36);
        add(x + 0.1, y0 + 0.24, H(0.5, 0.26, { wz: 9, rh: 10, pz: 2, cL: C.kaya, cD: C.kayaD }));
        for (const [u, v, t] of [
          [-0.34, -0.5, TREE.y],
          [-0.34, 1.5, TREE.y],
          [0.95, 0.55, TREE.m],
        ] as const)
          add(x0 + u, y0 + v, t);
      }
      if (b.id === "tsuiji") {
        add(x, y0 + 0.3, H(0.42, 0.26, { wz: 9, rh: 10, pz: 2, ...HIWA }));
        // 南の塀の真ん中がくずれている
        for (const [wx, wy, l, dir] of [
          [x0, y0, 0.4, "x"],
          [x0 + 0.4, y0, 0.4, "x"],
          [x0, y0, 0.4, "y"],
          [x0, y0 + 0.4, 0.4, "y"],
          [x0 - 0.14, y1, 0.4, "x"],
          [x1 - 0.26, y1, 0.4, "x"],
        ] as const)
          add(wx, wy, AREBEI(l, dir), wx + wy + l / 2);
        add(x, y1, KUZURE);
        add(x1 + 0.06, y0 + 0.2, TREE.m);
      }
      if (b.id === "haiin") {
        for (const [wx, wy, l, dir] of [
          [x0, y0, 0.3, "x"],
          [x0 + 0.5, y0, 0.3, "x"],
          [x0, y0 + 0.1, 0.25, "y"],
          [x0, y0 + 0.5, 0.3, "y"],
        ] as const)
          add(wx, wy, AREBEI(l, dir), wx + wy + l / 2);
        add(x0 + 0.3, y0 + 0.28, ARE_IE);
        add(x0 + 0.02, y0 + 0.3, TREE.m);
        for (const [u, v] of [[0.08, 0.44], [0.14, 0.7], [0.5, 0.2], [0.74, 0.5], [0.66, 0.74], [0.4, 0.8], [0.3, 0.6]])
          add(x0 + u, y0 + v, KUSAMURA);
      }
      if (b.id === "sanjo") {
        oku(b.r);
        add(x, y0 + 0.4, H(0.44, 0.3, { wz: 9, rh: 10, pz: 2, ...HIWA }));
        add(x0 + 0.1, y1 - 0.12, TREE.k);
      }
      if (["ochikubo", "heichu", "atsukane", "tomonori"].includes(b.id)) {
        oku(b.r);
        add(x, y0 + 0.4, H(0.44, 0.3, { wz: 9, rh: 10, pz: 2, ...HIWA }));
        if (b.id !== "atsukane") add(x1 - 0.06, y0 + 0.14, TREE.m);
      }
      // 南の塀の真ん中に、閉じた門
      if (b.id === "kagero" || b.id === "shunzei" || b.id === "monoimi") {
        oku(b.r);
        for (const u of [x0, x + 0.17]) add(u, y1, ["wallx0.23", [-30, -20, 30, 20], () => wallSeg(0.23, "x")], u + y1 + 0.11);
        add(x, y1, b.id === "monoimi" ? TOJIMON : ITAMON("x"));
        add(x, y0 + 0.24, H(0.46, 0.26, { wz: 9, rh: 10, pz: 2, ...HIWA }));
        add(b.id === "monoimi" ? x0 + 0.06 : x1 - 0.06, y0 + 0.5, TREE.k);
      }
      if (b.id === "izumi") {
        oku(b.r);
        add(x - 0.04, y0 + 0.38, H(0.44, 0.26, { wz: 9, rh: 10, pz: 2, cL: C.kaya, cD: C.kayaD }));
        add(x0 + 0.06, y0 + 0.2, TREE.m);
      }
      if (b.id === "higuchi")
        for (const [u, v, k] of [[0.22, 0.2, 1], [0.6, 0.18, 4], [0.2, 0.6, 3], [0.6, 0.56, 2]] as const) add(x0 + u, y0 + v, [`h${k}`, [-26, -30, 26, 16], () => house(k)]);
      if (b.id === "akutagawa")
        for (const [u, v] of [[0.06, 0.3], [0.1, 0.66], [0.74, 0.2], [0.8, 0.5], [0.4, 0.8], [0.6, 0.06]]) add(x0 + u, y0 + v, KUSAMURA);
      if (b.id === "jimoku") {
        oku(b.r);
        for (const u of [x0, x + 0.17]) add(u, y1, ["wallx0.23", [-30, -20, 30, 20], () => wallSeg(0.23, "x")], u + y1 + 0.11);
        add(x, y1, ITAMON("x"));
        add(x, y0 + 0.3, H(0.5, 0.3, { wz: 9, rh: 10, pz: 2, ...HIWA }));
      }
      if (b.id === "kobai") {
        oku(b.r);
        add(x0 + 0.36, y0 + 0.2, H(0.46, 0.22, { wz: 9, rh: 9, pz: 2, ...HIWA }));
      }
      if (b.id === "rokujo") {
        oku(b.r);
        add(x, y0 + 0.36, H(1.3, 0.36, { wz: 10, rh: 12, pz: 4, ...HIWA }));
        add(x0 + 0.12, y0 + 0.3, TREE.m);
      }
      if (b.id === "kasuga") {
        add(x0 + 0.9, y0 + 0.05, TREE.m);
        add(x0 - 0.1, y0 + 0.5, TREE.k);
        add(x1 + 0.35, y0 + 0.5, ["h3", [-26, -30, 26, 16], () => house(3)]);
      }
      if (b.id === "sarusawa") {
        ground.push({ r: b.r, pond: 1 });
        for (const [u, v] of [[0.3, -0.1], [1, -0.12], [1.6, -0.1], [2.05, 0.3]]) add(x0 + u, y0 + v, TREE.y);
      }
      if (b.id === "kasugano") {
        for (const [u, v] of [[0.3, 0.4], [1.2, 0.2], [2.5, 0.3], [2.7, 1.5], [0.3, 1.9], [1.5, 2.4], [2.4, 2.3], [0.7, 1.2]]) add(x0 + u, y0 + v, KUSAMURA);
        add(x0 + 0.1, y0 + 0.1, TREE.m);
        add(x1 - 0.1, y0 + 0.2, TREE.k);
      }
      if (b.id === "saho") {
        oku(b.r);
        add(x, y0 + 0.3, H(0.62, 0.3, { wz: 9, rh: 10, pz: 3, ...HIWA }));
        add(x0 + 0.1, y0 + 0.4, TREE.k);
      }
      // 葬送の地（草の野。鳥辺野は東山のふもとで煙、蓮台野は船岡山の西で塚、化野は露のおりた草）
      if (b.no) {
        const R2 = mul(Math.round(x0 * 91 + y0 * 7) + 500);
        add(x, (y0 + y1) / 2, NOBE, -99);
        // 山：鳥辺野の東に清水山（45.9, 25）と阿弥陀ヶ峰（43.8, 29.1）、蓮台野の東に船岡山（15.4, −11.3）、化野の南西に小倉山
        for (const [mx, my, w] of {
          toribeno: [[46.6, 21.2, 96], [45.9, 25, 104], [43.8, 29.1, 110]],
          rendaino: [[15.6, -11.2, 50]],
          adashino: [[-12.6, 3.6, 96], [-11, 6.2, 76]],
        }[b.id] as [number, number, number][])
          add(mx, my, YAMA(w));
        for (const [u, v, a] of {
          toribeno: [[0.7, 0.36, KEMURI], [0.42, 0.74, KEMURI], [0.45, 0.5, TSUKA], [0.8, 0.16, TSUKA], [0.2, 0.86, TSUKA]],
          rendaino: [[0.3, 0.35, TSUKA], [0.66, 0.3, TSUKA], [0.5, 0.72, TSUKA]],
          adashino: [[0.32, 0.4, TSUKA], [0.7, 0.62, TSUKA]],
        }[b.id] as [number, number, Art][])
          add(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, a);
        for (let i = 0; i < (x1 - x0) * (y1 - y0) * 3; i++) {
          const a = i % 9 === 0 ? TREE.m : b.id === "adashino" || i % 3 === 0 ? TSUYUKUSA : KUSAMURA;
          add(x0 + R2() * (x1 - x0), y0 + R2() * (y1 - y0), a);
        }
        if (b.id === "adashino")
          for (let i = 0; i < 3; i++)
            clouds.push({ p: P(-5.6, 0.2 + i * 2.4), w: 230, n: 1, sp: 20, seed: 120 + i, t: "" });
      }
      if (b.id === "ogawa") ground.push({ r: [x - 0.09, y0, x + 0.09, y1], c: C.mizu });
      if (b.id === "ryoshu") add(x + 0.04, (y0 + y1) / 2 + 0.04, ["h2", [-26, -30, 26, 16], () => house(2)]);
      if (b.name)
        labels.push({
          p: b.no ? P(x0 + 0.3, y0 + 0.3, 4) : P(x, y0, 14),
          t: b.name,
          now: false,
          min: b.no || b.id === "unrin" ? PLACE_SCALE.out : PLACE_SCALE.town,
        });
    }

    const { cells, folk } = townPlan(st.capital);
    const grown =
      st.built >= cap.last
        ? 1
        : (st.built - cap.first + f) / (cap.last - cap.first + 1);
    const n = Math.round(cells.length * (0.1 + 0.9 * grown));
    const home = st.home;
    cells.forEach(({ x, y, q }, i) => {
      if (basho.some((b) => inR(b.r, x, y, 0.1) || (b.aki && inR(b.aki, x, y)))) return;
      // 自分の土地は町家より優先
      // 手前（南と東）の半町は空けて、門と塀が見えるようにする
      if (
        home &&
        inR([home.x, home.y, home.x + sizeOf(home) + 0.5, home.y + sizeOf(home) + 0.5], x, y)
      )
        return;
      const X = x + (q - 0.5) * 0.05,
        v = Math.trunc(q * 997);
      if (i >= n) {
        if (v % 9 === 0) add(X, y, TREE.k);
        else if (v % 23 === 0) add(X, y, TREE.m);
        return;
      }
      // 大路のすぐ南と東は、屋根や木で道が隠れないように低い物だけにする
      if (
        (x % 1 < 0.5 && isOji(Math.floor(x))) ||
        (((y % 1) + 1) % 1 < 0.5 && isOji(Math.floor(y)))
      ) {
        if (v % 3 === 0)
          add(X, y, [`hata${v % 2}`, [-24, -14, 24, 14], () => hatake(v % 2)], x + y - 0.2);
        return;
      }
      if (q < 0.2) lamps.push(P(X, y, 5));
      if (q < 0.58)
        add(X, y, [`h${v % 12}`, [-26, -30, 26, 16], () => house(v % 12)]);
      else if (q < 0.7)
        add(
          X,
          y,
          [`hata${v % 2}`, [-24, -14, 24, 14], () => hatake(v % 2)],
          x + y - 0.2,
        );
      else if (q < 0.74) add(X, y, ["ido", [-10, -14, 10, 8], ido]);
      else if (q < 0.88)
        add(
          X,
          y,
          bloom(x, y)
            ? v % 3
              ? TREE.s
              : TREE.w
            : [TREE.s, TREE.w, TREE.m, TREE.k, TREE.k][v % 5],
        );
    });

    if (home) {
      const r = plotRect(home);
      const art = homeParts(st.capital, home.tier, r[2] - r[0]);
      const at = (u: number, v: number): Pt => [
        r[0] + (r[2] - r[0]) * u,
        r[1] + (r[3] - r[1]) * v,
      ];
      for (const q of art.ground) {
        const [a, b] = at(q.r[0], q.r[1]),
          [c, d] = at(q.r[2], q.r[3]);
        ground.push("pond" in q ? { r: [a, b, c, d], pond: 1 } : { r: [a, b, c, d], c: q.c });
      }
      for (const [u, v, a, dd] of art.parts) {
        const [x, y] = at(u, v);
        add(x, y, a, x + y + (dd ?? 0));
      }
      const [lx, ly] = at(0.5, 0.5);
      lamps.push(P(lx, ly, 5));
      const [tx, ty] = at(0.3, 0.1);
      labels.push({ p: P(tx, ty, home.tier >= 4 ? 16 * sizeOf(home) : 6), t: MY_HOME, now: false, mine: true });
    }

    // 山里の庵
    const iori = st.capital === "平安京" ? ioriOf(st.iori) : undefined;
    if (iori) {
      const [x, y] = iori.p;
      for (const [u, v, w] of [[-1.9, -1.5, 96], [0.9, -2.3, 104], [2.1, -0.7, 84]] as const) add(x + u, y + v, YAMA(w));
      for (const [u, v, a] of [[-1.05, 0.1, TREE.m], [0.95, 0.25, TREE.m], [-0.8, 0.75, TAKE], [-0.95, 0.62, TAKE], [0.9, 0.8, KUSAMURA], [0.2, 1.05, KUSAMURA], [-0.3, 1.1, TSUYUKUSA]] as const) add(x + u, y + v, a);
      add(x, y, IORI_E);
      lamps.push(P(x + 0.28, y, 11));
      labels.push({ p: P(x, y, 44), t: MY_IORI, now: false, mine: true });
    }
    // 都の外の山里への札（住んでいる所には出さない）
    if (st.capital === "平安京" && st.iori !== undefined)
      for (const i of IORI) if (i !== iori) labels.push({ p: P(...i.p), t: i.name, sub: `${i.muki} 約${i.km}km`, now: false });

    // 出家した人の寺：自分の坊（立場2から）と、寺の長の坊（立場3）を寺の北側に足し、名札「わが寺」を付ける
    const tera = st.tera;
    const ts = tera ? sites.find((x) => x.name === tera.name && on(x.id)) : undefined;
    if (tera && ts) {
      const [a, b, c] = ts.r;
      const bx = a + (c - a) * 0.28,
        by = b + 0.35;
      if (tera.tier >= 2) add(bx, by, H(0.45, 0.3, { wz: 8, rh: 9, pz: 2 }));
      if (tera.tier >= 3) add(bx + 0.6, by + 0.05, H(0.35, 0.25, { wz: 8, rh: 8, pz: 2 }));
      lamps.push(P(bx, by, 5));
      labels.push({ p: P(bx, by, tera.tier >= 2 ? 12 : 6), t: MY_TERA, now: false, mine: true });
    }

    // 町の人は、受け持つ家の所まで町が広がると現れる
    // 大きな家（2×2町）は小路をふさぐので、その中を通る人は出さない
    const through = ({ a, b }: Walk) =>
      !!home &&
      Math.max(a[0], b[0]) > home.x + 0.05 &&
      Math.min(a[0], b[0]) < home.x + sizeOf(home) - 0.05 &&
      Math.max(a[1], b[1]) > home.y + 0.05 &&
      Math.min(a[1], b[1]) < home.y + sizeOf(home) - 0.05;
    for (const w of folk) if (w.at < n && !(w.item.walk && through(w.item.walk))) items.push(w.item);
  } else {
    // 遷都の前：野と川、都の来る所は金の雲
    focus = [16, 17];
    clouds.push({ p: P(16, 17), w: 560, n: 4, sp: 240, seed: 5, t: "" });
    for (let i = 0; i < 6; i++)
      clouds.push({
        p: P(4 + R() * 24, 3 + R() * 30),
        w: 300,
        n: 1,
        sp: 30,
        seed: 60 + i,
        t: "",
      });
    labels.push({ p: P(16, 17), t: `${st.capital}へ遷都`, now: true });
  }

  // 南から朱雀大路を通って現場へ材木を運ぶ
  const now = KYOTO_STAGES[st.built];
  if (now && now.capital === st.capital) {
    const site = founded ? sites.find((s) => cur(s.id) && !s.fest) : undefined;
    let route: Pt[] = [
      [16, 42],
      [16, 21],
    ];
    if (site && focus) {
      const [a, , , d] = site.r,
        [fx, fy] = focus as Pt,
        y = Math.min(36, Math.max(8, Math.ceil(d))) + 0.02;
      route =
        Math.abs(fx - 16) < 1
          ? [
              [16, 44],
              [16, Math.max(d + 0.4, fy + 1)],
            ]
          : [
              [16, 42],
              [16, y],
              [a - 0.1, y],
              [a - 0.1, d + 0.3],
            ];
    } else if (roadNow)
      route = [
        [16, 44],
        [16, 36 - 28 * f],
      ];
    for (let i = 0; i < 6; i++)
      items.push({ d: 99, route, t: (i / 6) * 2, col: i });
  }

  // 野の木と、都の外の雲
  const [x0, y0, x1, y1] = cap.bounds;
  const an = st.capital === "平安京" ? ioriOf(st.iori)?.p : undefined;
  for (let i = 0; i < ((x1 - x0) * (y1 - y0)) / 4.7; i++) {
    const x = x0 + R() * (x1 - x0),
      y = y0 + R() * (y1 - y0);
    if (
      (founded && cap.areas.some((a) => inR(a, x, y, 0.3))) ||
      sites.some((s) => inR(s.r, x, y, 0.3))
    )
      continue;
    if (
      Math.abs(x - kamoAt(cap, y)) < 0.9 ||
      cap.canal.some((k) => Math.abs(x - k[0]) < 0.4) ||
      Math.abs(x - 16) < 0.6
    )
      continue;
    const t =
      R() < 0.45
        ? TREE.m
        : R() < 0.8
          ? TREE.k
          : R() < 0.4 || bloom(x, y)
            ? TREE.s
            : TREE.w;
    if (an && Math.hypot(x - an[0], y - an[1]) < 1.6) continue;
    if (!basho.some((b) => inR(b.r, x, y, 0.5) || (b.aki && inR(b.aki, x, y, 0.2)))) add(x, y, t);
  }
  let k = 0;
  const ring = (x: number, y: number) => {
    const p = P(x, y),
      w = [420, 540, 660][k % 3];
    // 出来事の場所（雲林院）に掛かる雲は出さない
    const over = basho.some((b) => {
      const q = P((b.r[0] + b.r[2]) / 2, (b.r[1] + b.r[3]) / 2);
      const m = b.no || b.aki ? 130 : 60;
      return Math.abs(p[0] - q[0]) < w / 2 + m && Math.abs(p[1] - q[1]) < w * 0.2 + m;
    });
    // 住んでいる山里の庵と、そのまわりにも掛けない
    const q = an && P(...an);
    if (!over && !(q && Math.abs(p[0] - q[0]) < w / 2 + 170 && Math.abs(p[1] - q[1]) < w * 0.2 + 170)) clouds.push({ p, w, n: 1, sp: 20, seed: 200 + k, t: "" });
    k++;
  };
  for (const e of [5, 12, 19])
    for (let t = 0; t < 1; t += 0.12) {
      const u = t + R() * 0.05,
        w = x1 - x0 + 2 * e,
        h = y1 - y0 + 2 * e;
      ring(x0 - e + w * u, y0 - e);
      ring(x1 + e, y0 - e + h * u);
      ring(x1 + e - w * u, y1 + e);
      ring(x0 - e, y1 + e - h * u);
    }
  items.sort((p, q) => p.d - q.d);
  return {
    st,
    cap,
    items,
    clouds,
    lamps,
    labels,
    ground,
    focus: focus ?? [17.5, 5],
    founded,
    roadOn,
    roadNow,
    f,
  };
}

/** その段階の名所（完成の知らせの絵・「見に行く」の行き先）。遷都・大路・花の都には無い */
export const siteOfStage = (id: string, cap: KyotoCapital): Site | undefined =>
  SITES.find((s) => s.id === id && s.cap === cap);
export const inSite = (r: Rect, x: number, y: number): boolean =>
  inR(r, x, y, 0.06);
