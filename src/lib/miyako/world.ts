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
  hall,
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

/** 絵の控えの鍵・範囲・描き方 */
type Art = readonly [string, Rect, () => void];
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
  /** その場で働く人 */
  hito?: readonly [number, number];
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
export type Label = { p: Pt; t: string; now: boolean };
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
const H = (w: number, d: number, o?: HallOpts): Art => [
  "hall" + [w, d, JSON.stringify(o || {})],
  [
    (-(w + d) * A) / 1.6 - 16,
    (-(w + d) * A) / 4 - 72,
    ((w + d) * A) / 1.6 + 16,
    ((w + d) * A) / 4 + 22,
  ],
  () => hall(-w / 2, -d / 2, w / 2, d / 2, o),
];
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
    r: [17.1, 1.2, 18.9, 3.5],
    wall: true,
    yard: "#f8f3e6",
    parts: [
      [18, 1.9, H(1.05, 0.6, { wz: 12, rh: 20, ...HIWA })],
      [17.4, 2.75, H(0.3, 0.75, { wz: 9, rh: 11, pz: 3, ...HIWA })],
      [18.6, 2.75, H(0.3, 0.75, { wz: 9, rh: 11, pz: 3, ...HIWA })],
    ],
    trees: 0,
    fl: [
      [17.75, 2.6],
      [18.25, 2.6],
    ],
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
    id: "shinden",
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
  {
    cap: "平安京",
    id: "aoi",
    name: "賀茂祭",
    r: [22, -2.6, 30, -1.7],
    fest: true,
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
    last: 8,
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
    first: 9,
    last: 22,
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
        const X = x + (x % 1 ? 0.2 : 0.3),
          Y = y + (y % 1 ? 0.2 : 0.3);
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
  const blocked = (X: number, Y: number) =>
    sites.some(
      (s) =>
        (!s.fest && inR(s.r, X, Y, 0.05)) ||
        (s.palace ?? []).some((p) => inR(p, X, Y, -0.02)),
    );
  for (let i = 0; i < FOLK; i++) {
    const R = mul(1000 + i * 7);
    const k = Math.trunc(((i + R()) / FOLK) * cells.length);
    const c = cells[k],
      hz = R() < 0.5,
      big = R() < 0.5;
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
        blocked(q[0], q[1]),
      )
    )
      continue;
    folk.push({
      at: k,
      item: {
        d: 99,
        walk: { a: at(0), b: at(1), t, v, out },
        ox: i % 29 === 0,
        kind: [1, 2, 3, 1, 5, 3][i % 6],
        col: i,
      },
    });
  }
  const plan = { cells, folk };
  PLANS.set(capital, plan);
  return plan;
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

  const drawDone = (s: Site) => {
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
        Math.min(P(a, b)[1] + 6, mid[1] - (s.ichi ? 30 : 72)),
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
      if (done || now) labels.push({ p: at, t: s.name, now });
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

    const { cells, folk } = townPlan(st.capital);
    const grown =
      st.built >= cap.last
        ? 1
        : (st.built - cap.first + f) / (cap.last - cap.first + 1);
    const n = Math.round(cells.length * (0.1 + 0.9 * grown));
    cells.forEach(({ x, y, q }, i) => {
      const X = x + (q - 0.5) * 0.05,
        v = Math.trunc(q * 997);
      if (i >= n) {
        if (v % 9 === 0) add(X, y, TREE.k);
        else if (v % 23 === 0) add(X, y, TREE.m);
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

    // 町の人は、受け持つ家の所まで町が広がると現れる
    for (const w of folk) if (w.at < n) items.push(w.item);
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
    add(
      x,
      y,
      R() < 0.45
        ? TREE.m
        : R() < 0.8
          ? TREE.k
          : R() < 0.4 || bloom(x, y)
            ? TREE.s
            : TREE.w,
    );
  }
  let k = 0;
  const ring = (x: number, y: number) => {
    clouds.push({
      p: P(x, y),
      w: [420, 540, 660][k % 3],
      n: 1,
      sp: 20,
      seed: 200 + k,
      t: "",
    });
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
