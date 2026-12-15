/**
 * 自分の家の絵（決まりは ie.ts）。敷地を 0〜1 の四角と見て、建物・塀・木の置き場所を返す。
 * 平城京の三位以上は、長屋王邸のような正殿と脇殿の並び（塀で囲む）。寝殿・対の屋・渡殿・釣殿は平安京だけ。
 * 建物の数・大きさ・木は飾りで、史実の写しではない。
 */
import type { KyotoCapital } from "../kyoto";
import {
  A,
  C,
  P,
  hatake,
  house,
  ido,
  kiMaru,
  line,
  matsu,
  sakura,
  wallSeg,
  type HallOpts,
  type Rect,
} from "./art";
import { halfRoad, sizeOf, type Plot, type Tier } from "./ie";
import { H, small, type Art } from "./parts";

/** 建物を縮める倍率（半町までの家と塀・1町の家・4町の家） */
const K = 1.9;
const K_CHO = 2.3;
const K_BIG = 1.2;
type Part = readonly [number, number, Art, number?];
type HomeArt = {
  ground: ({ r: Rect; c: string } | { r: Rect; pond: true })[];
  parts: Part[];
};

/** 道に掛からない敷地 */
export function plotRect(p: Plot): Rect {
  const { x, y } = p,
    n = sizeOf(p);
  const m = (n: number, dir: "ns" | "ew") => halfRoad(n, dir) + 0.03;
  return [x + m(x, "ns"), y + m(y, "ew"), x + n - m(x + n, "ns"), y + n - m(y + n, "ew")];
}

const HIWA: HallOpts = { cL: C.hiwada, cD: C.hiwadaD, post: C.ki, pz: 3, wz: 9, rh: 13 };
const ITA: HallOpts = { cL: C.ita, cD: C.itaD, post: C.ki, pz: 1, wz: 8, rh: 9, ov: 0.08 };
const KAWARA: HallOpts = { pz: 4, wz: 10, rh: 14 };
const TREE: Record<"m" | "k" | "s", Art> = {
  m: small(1.5, ["matsu", [-16, -34, 16, 6], matsu]),
  k: small(1.5, ["kimaru", [-14, -28, 14, 6], kiMaru]),
  s: small(1.5, ["sk0", [-16, -30, 16, 6], () => sakura(0)]),
};
const IDO: Art = small(1.5, ["ido", [-10, -14, 10, 8], ido]);
const HUT = (v: number): Art => small(1.4, [`h${v}`, [-26, -30, 26, 16], () => house(v)]);
const FIELD = (v: number): Art => [`hata${v}`, [-24, -14, 24, 14], () => hatake(v)];

/** 板塀の1区切り（柱5本） */
const fence = (len: number, dir: "x" | "y"): Art =>
  small(2, [
    `kaki${dir}${len.toFixed(3)}`,
    [-60, -14, 60, 34],
    () => {
      const at = (u: number, z: number) =>
        dir === "x" ? P(len * 2 * u, 0, z) : P(0, len * 2 * u, z);
      for (let i = 0; i <= 5; i++) line(at(i / 5, 0), at(i / 5, 8), C.ki, 1.5);
      for (const z of [3, 6.5]) line(at(0, z), at(1, z), C.itaD, 1.6);
    },
  ]);
const tsuiji =
  (roofC: string, roofD: string) =>
  (len: number, dir: "x" | "y"): Art =>
    small(K, [
      `iewall${roofC}${dir}${len.toFixed(3)}`,
      [-A, -22, A, A / 2 + 12],
      () => wallSeg(len * K, dir, roofC, roofD),
    ]);

/** 囲い。gaps＝門の所（辺と、その真ん中の位置 0〜1） */
function around(
  r: Rect,
  art: (len: number, dir: "x" | "y") => Art,
  gaps: readonly (readonly ["n" | "s" | "e" | "w", number])[],
  width: number,
  /** 敷地の実際の一辺（町） */
  W: number,
): Part[] {
  const [a, b, c, d] = r,
    out: Part[] = [];
  for (const [side, x, y, len, dir] of [
    ["n", a, b, c - a, "x"],
    ["w", a, b, d - b, "y"],
    ["e", c, b, d - b, "y"],
    ["s", a, d, c - a, "x"],
  ] as const) {
    const n = Math.max(2, Math.round((len * W) / 0.1)),
      l = len / n;
    for (let i = 0; i < n; i++) {
      const m = (i + 0.5) / n;
      if (gaps.some((g) => g[0] === side && Math.abs(m - g[1]) * len * W < width)) continue;
      out.push(dir === "x" ? [x + l * i, y, art(l * W, dir), (l * W) / 2] : [x, y + l * i, art(l * W, dir), (l * W) / 2]);
    }
  }
  return out;
}

/** W＝敷地の一辺（町） */
export function homeParts(capital: KyotoCapital, tier: Tier, W: number): HomeArt {
  const big = tier === 6;
  const B = (w: number, d: number, o: HallOpts): Art => small(big ? K_BIG : tier >= 4 ? K_CHO : K, H(w, d, o));
  const nara = capital === "平城京";
  const ground: HomeArt["ground"] = [{ r: [0, 0, 1, 1], c: "#e4d8ab" }];
  const parts: Part[] = [];
  const put = (...p: Part[]) => parts.push(...p);
  const fields = (...at: [number, number][]) =>
    at.forEach(([x, y], i) => put([x, y, FIELD(i % 2), -0.1]));

  if (tier <= 1) {
    ground.push({ r: [0, 0.5, 0.5, 1], c: "#efdfb9" });
    fields([0.27, 0.25], [0.75, 0.25], [0.75, 0.75]);
    if (tier === 0) put([0.2, 0.7, HUT(1)], [0.38, 0.88, small(2.4, FIELD(0))]);
    else
      put(
        ...around([0.02, 0.52, 0.48, 0.98], fence, [["s", 0.5]], 0.09, W),
        [0.23, 0.68, B(0.5, 0.3, ITA)],
        [0.38, 0.87, HUT(0)],
        [0.11, 0.87, IDO],
        [0.42, 0.58, TREE.k],
      );
    return { ground, parts };
  }
  if (tier <= 3) {
    ground.push({ r: [0, 0.5, 1, 1], c: "#d3d3a2" });
    fields([0.27, 0.25], [0.75, 0.25]);
    const main: HallOpts = { ...HIWA, rh: 11 };
    if (tier === 2)
      put(
        ...around([0.02, 0.52, 0.98, 0.98], fence, [["s", 0.5]], 0.09, W),
        [0.45, 0.7, B(0.75, 0.4, main)],
        [0.8, 0.7, B(0.35, 0.45, ITA)],
        [0.15, 0.82, HUT(4)],
        [0.85, 0.9, IDO],
        [0.12, 0.6, TREE.m],
        [0.62, 0.9, TREE.s],
      );
    else
      put(
        ...around([0.02, 0.52, 0.98, 0.98], tsuiji(C.ita, C.itaD), [["s", 0.5]], 0.08, W),
        [0.46, 0.69, B(0.85, 0.42, HIWA)],
        [0.81, 0.72, B(0.32, 0.5, { ...HIWA, rh: 9, wz: 8 })],
        [0.13, 0.72, B(0.26, 0.5, ITA)],
        [0.64, 0.9, TREE.s],
        [0.3, 0.91, TREE.m],
      );
    return { ground, parts };
  }
  ground.push({ r: [0, 0, 1, 1], c: nara ? "#ecdfba" : "#d3d3a2" });
  if (nara) {
    const K2: HallOpts = { ...HIWA, pz: 4, wz: 10, rh: 14 };
    const top = tier >= 5;
    put(
      ...around([0.02, 0.02, 0.98, 0.98], tsuiji(C.kawara, C.kawaraD), [["s", 0.5]], 0.09, W),
      [0.5, 0.98, B(0.3, 0.16, { ...KAWARA, pz: 1, wz: 12, rh: 8, ov: 0.1 })],
      [0.5, 0.45, B(top ? 0.95 : 0.85, 0.46, K2)],
      [0.5, 0.18, B(0.75, 0.28, { ...HIWA, rh: 9 })],
      [0.17, 0.58, B(0.24, 0.62, { ...HIWA, rh: 9 })],
      [0.83, 0.58, B(0.24, 0.62, { ...HIWA, rh: 9 })],
      [0.12, 0.88, TREE.m],
      [0.88, 0.88, TREE.k],
    );
    if (top)
      put([0.16, 0.2, B(0.26, 0.32, { ...HIWA, rh: 8 })], [0.84, 0.2, B(0.26, 0.32, { ...HIWA, rh: 8 })]);
    if (big)
      put(
        [0.5, 0.72, B(0.5, 0.2, { ...HIWA, rh: 8 })],
        [0.07, 0.4, HUT(4)],
        [0.93, 0.4, HUT(7)],
        [0.3, 0.9, TREE.m],
        [0.7, 0.9, TREE.s],
      );
    return { ground, parts };
  }
  // 寝殿造：真ん中に寝殿、東（と西）に対の屋、南に池。門は東と西
  ground.push({ r: [0.24, 0.6, 0.78, 0.9], pond: true });
  const tai: HallOpts = { ...HIWA, rh: 10 },
    wata: HallOpts = { ...HIWA, rh: 5, wz: 6, ov: 0.05, pz: 2 },
    mon: HallOpts = { ...HIWA, rh: 8, wz: 11, ov: 0.1, pz: 2 };
  put(
    ...around([0.02, 0.02, 0.98, 0.98], tsuiji(C.hiwada, C.hiwadaD), [["e", 0.52], ["w", 0.52]], 0.08, W),
    [0.98, 0.52, B(0.16, 0.28, mon)],
    [0.02, 0.52, B(0.16, 0.28, mon)],
    [0.5, 0.36, B(0.78, 0.46, { ...HIWA, wz: 10, rh: 15 })],
    [0.69, 0.33, B(0.16, 0.1, wata)],
    [0.83, 0.36, B(0.28, 0.56, tai)],
    [0.12, 0.88, TREE.m],
    [0.88, 0.88, TREE.s],
  );
  if (tier >= 5)
    put(
      [0.31, 0.33, B(0.16, 0.1, wata)],
      [0.17, 0.36, B(0.28, 0.56, tai)],
      [0.5, 0.12, B(0.7, 0.2, { ...HIWA, rh: 8, wz: 7 })],
      [0.83, 0.66, B(0.2, 0.2, { ...HIWA, rh: 8, wz: 6, ov: 0.08 })],
      [0.17, 0.66, B(0.2, 0.2, { ...HIWA, rh: 8, wz: 6, ov: 0.08 })],
    );
  else put([0.18, 0.35, TREE.k], [0.2, 0.18, HUT(4)]);
  if (big) {
    // 池の中島と松、まわりの木。塩竈の浦を写した庭
    ground.push({ r: [0.42, 0.7, 0.54, 0.78], c: "#cfd6a0" });
    put(
      [0.48, 0.75, TREE.m],
      [0.45, 0.73, TREE.k],
      [0.07, 0.2, HUT(4)],
      [0.93, 0.2, HUT(7)],
      [0.08, 0.76, TREE.m],
      [0.93, 0.78, TREE.k],
      [0.26, 0.94, TREE.s],
      [0.76, 0.93, TREE.m],
      [0.5, 0.94, TREE.k],
    );
  }
  return { ground, parts };
}
