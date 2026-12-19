/**
 * 町で見つける出来事の絵（dekigoto.ts）。人の形は art.ts の hito と同じ絵巻ふう。
 * 車の形は、2026-12-18 に一覧を見せて承認された牛車の絵（E:/A2A/_work/kobun-gissha/）から、場面に要る網代車・檳榔毛車だけを写した。
 */
import {
  C, INK, P, box, gisshaSprite, hitoSprite, house, line, nowTarget, poly, put, roof, spr, wallSeg,
  type Pt, type Rect, type Sprite,
} from "./art";
import type { Art } from "./parts";

let g: CanvasRenderingContext2D;
const oval = (x: number, y: number, rx: number, ry: number, fill: string, st: string | null = null, lw = 0.5) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, 7);
  g.fillStyle = fill;
  g.fill();
  if (st) {
    g.strokeStyle = st;
    g.lineWidth = lw;
    g.stroke();
  }
};
const path = (ps: readonly Pt[], c: string, lw: number) => {
  g.beginPath();
  ps.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
  g.strokeStyle = c;
  g.lineWidth = lw;
  g.lineJoin = g.lineCap = "round";
  g.stroke();
  g.lineCap = "butt";
};
/** 角の丸い、閉じた形 */
const curve = (p: readonly Pt[], fill: string, st: string | null = INK, lw = 0.6) => {
  const n = p.length,
    m = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  g.beginPath();
  g.moveTo(...m(p[n - 1], p[0]));
  p.forEach((q, i) => g.quadraticCurveTo(q[0], q[1], ...m(q, p[(i + 1) % n])));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (st) {
    g.strokeStyle = st;
    g.lineWidth = lw;
    g.stroke();
  }
};

type Hito = {
  kinu: string;
  kami?: string;
  kaburi?: "eboshi" | "kanmuri";
  hige?: boolean;
  warai?: boolean;
  nagagami?: boolean;
  kesa?: boolean;
};
const KAO = "#fbeedb",
  KURO = "#33291f",
  KAGE = "rgba(60,45,30,.2)";
function hito(o: Hito) {
  oval(0, 0.4, 5, 2, KAGE);
  if (o.nagagami) curve([[-4, -15], [4, -15], [5, -2], [0, -0.5], [-5, -2]], KURO, null);
  poly([[-5.8, 0], [-2.4, -10], [2.4, -10], [5.8, 0]], o.kinu, INK, 0.6);
  if (o.nagagami) {
    for (const [k, c] of [[1.2, "#fbf3e2"], [2.6, "#e9b64f"], [4, "#7fa07a"]] as const) line([-k, -0.4], [-k * 0.5, -6], c, 0.7);
  } else line([0, -9.6], [0, -0.4], "rgba(255,255,255,.55)", 1);
  if (o.kesa) path([[-2.2, -9.6], [3.4, -3.6]], "#b08a3c", 1.5);
  oval(0, -12.8, 2.8, 3, KAO, INK);
  if (o.nagagami) curve([[-3, -12], [-2.6, -16.4], [0, -16.8], [2.6, -16.4], [3, -12], [1.6, -14.4], [-1.6, -14.4]], KURO, null);
  line([-1.7, -12.9], [-0.6, -12.8], INK, 0.6);
  line([0.6, -12.8], [1.7, -12.9], INK, 0.6);
  if (o.warai) {
    g.beginPath();
    g.arc(0, -11.9, 1.25, 0, Math.PI);
    g.fillStyle = "#a8443a";
    g.fill();
  }
  if (o.hige) curve([[-1.4, -10.9], [1.4, -10.9], [0.7, -6.6], [-0.7, -6.6]], "#f4f0e6", "rgba(91,70,54,.6)", 0.35);
  if (o.kami) for (const s of [-1, 1]) oval(s * 2.5, -13.6, 0.9, 1.6, o.kami);
  if (!o.kaburi) return;
  const t = o.kaburi === "kanmuri";
  poly([[-2.4, -14.6], [-1.7, t ? -18 : -20.6], [1.5, t ? -17.6 : -20], [2.4, -14.6]], KURO, null);
  if (t) path([[1.4, -17], [4.4, -18.6], [5, -15]], KURO, 0.9);
}
/** 弓を引く人（右へ射る） */
function ite(kinu: string) {
  hito({ kinu, kaburi: "eboshi" });
  path([[-1, -8.6], [6.5, -9]], kinu, 2.4);
  g.beginPath();
  g.moveTo(5, -19);
  g.quadraticCurveTo(11.5, -9, 5, 1);
  g.strokeStyle = "#6b3d22";
  g.lineWidth = 1.2;
  g.stroke();
  path([[5, -19], [-1.5, -9], [5, 1]], "#efe6d0", 0.5);
  path([[-1.5, -9], [12, -9]], "#4a3226", 0.7);
  poly([[12, -10.2], [14.4, -9], [12, -7.8]], "#7b848a", INK, 0.3);
}
function mato() {
  oval(0, 0.5, 6, 2.2, KAGE);
  for (const s of [-1, 1]) line([s * 4, 0], [s * 2.6, -16], C.ki, 1.4);
  line([-4, -16], [4, -16], C.ki, 1.4);
  for (const [r, c] of [[6, "#fffaf0"], [4.6, KURO], [3.3, "#fffaf0"], [1.8, KURO]] as const) oval(0, -10, r * 0.8, r, c, r === 6 ? INK : null);
  path([[-9, -10.4], [0, -10]], "#4a3226", 0.8);
  path([[-9, -10.4], [-11, -11.6]], "#efe6d0", 1);
  path([[-9, -10.4], [-11, -9.2]], "#efe6d0", 1);
}
/** ねむる猫 */
function neko() {
  oval(0, 0.6, 6, 1.8, KAGE);
  curve([[-6, 0], [-6, -5], [0, -7], [6, -4.6], [6, 0], [0, 1]], "#fbf6ea");
  curve([[-2, -6.6], [2.6, -6.6], [3, -3], [-1, -3.4]], "#d99a4e", null);
  path([[5.4, -1], [2, 0.6], [-2, 0.2]], "#d99a4e", 1.7);
  for (const x of [-6.6, -3.6]) poly([[x, -5.6], [x + 0.7, -8.4], [x + 1.9, -5.8]], "#fbf6ea", INK, 0.4);
  oval(-4.4, -4, 2.8, 2.3, "#fbf6ea", INK);
  line([-5.8, -4], [-4.9, -3.7], INK, 0.5);
  line([-3.9, -3.7], [-3, -4], INK, 0.5);
  path([[-4.4, -2], [-3, -1.6]], "#b94a33", 0.9);
}
/** うずくまる犬 */
function inu() {
  const c = "#a98a66";
  oval(0, 0.6, 7, 2, KAGE);
  path([[6, -2], [8, -0.4], [4, 0.4]], c, 2);
  curve([[-6, 0], [-5, -6], [1, -7.4], [6.4, -4], [6.4, 0], [0, 1]], c);
  oval(-6, -3.4, 3, 2.6, c, INK);
  poly([[-5.6, -5.6], [-4, -5.4], [-4.2, -2.6]], "#7d6246", INK, 0.4);
  line([-7.4, -3.8], [-6.4, -3.5], INK, 0.6);
  oval(-8.6, -2.8, 0.7, 0.6, KURO);
}
/** しっぽをふる犬（k＝0・1 で向きが変わる） */
function inuo(k: number) {
  const c = "#f0e6d2";
  oval(0, 0.6, 7, 2, KAGE);
  for (const x of [-4.4, -3, 3.4, 4.8]) line([x, -4], [x, 0], "#cbb994", 1.7);
  path([[5.4, -7.6], [k ? 9.6 : 6.6, -12.4], [k ? 8 : 4, -14]], c, 2);
  curve([[-6, -3.4], [-6, -9], [0, -9], [6, -9], [6, -3.4], [0, -3]], c);
  oval(-6.6, -10.6, 3, 2.8, c, INK);
  poly([[-6.4, -13], [-4.6, -14.4], [-4.4, -11.4]], "#b39a74", INK, 0.4);
  oval(-9, -10, 0.7, 0.6, KURO);
  oval(-7.4, -11.4, 0.5, 0.5, KURO);
}
/** 川に落ちて、手をのばす法師。手前に、連歌の賞品の扇 */
function ochita() {
  const kinu = "#4f4a52";
  oval(0, 0, 10, 4.4, C.mizuL);
  curve([[-5, 0], [-3.4, -6], [0, -7], [3.4, -6], [5, 0]], kinu);
  path([[-3, -5], [-7, -11]], kinu, 2);
  path([[3, -5], [7.4, -10]], kinu, 2);
  oval(-7.2, -11.6, 1, 1, KAO, INK, 0.4);
  oval(7.6, -10.8, 1, 1, KAO, INK, 0.4);
  oval(0, -9.4, 2.9, 3, KAO, INK);
  line([-1.7, -9.8], [-0.6, -9.5], INK, 0.6);
  line([0.6, -9.5], [1.7, -9.8], INK, 0.6);
  oval(0, -8, 0.8, 0.9, "#a8443a");
  path([[-11, 1], [-6, 2.4], [0, 1.4], [6, 2.4], [11, 1]], "#fff", 1);
  poly([[9, -1], [13, -2.4], [12, 1]], "#e7c46a", INK, 0.4);
}
/** 高く巻き上げた簾の部屋。建物の東の面に付く */
function sudare() {
  const E = (v: number, z: number): Pt => P(0, v, z);
  poly([E(-0.24, 2), E(0.24, 2), E(0.24, 18), E(-0.24, 18)], "#f4cf7c", INK, 0.8);
  poly([E(-0.24, 2), E(0.24, 2), E(0.24, 6), E(-0.24, 6)], "#d8b26a", null);
  for (const v of [-0.24, 0, 0.24]) line(E(v, 2), E(v, 20), C.ki, 1.4);
  path([E(-0.25, 17.4), E(0.25, 17.4)], "#5f7a3c", 4.4);
  path([E(-0.25, 18), E(0.25, 18)], "#a9bd6c", 2);
  for (const v of [-0.16, 0.16]) path([E(v, 19.6), E(v, 12)], "#b8463a", 1);
}
/** 屋根を開けて見せる庭。ふちは金の雲の色 */
function akeru(c: string) {
  const q = [P(-0.5, -0.5), P(0, -0.46), P(0.5, -0.5), P(0.46, 0), P(0.5, 0.5), P(0, 0.46), P(-0.5, 0.5), P(-0.46, 0)];
  curve(q, c, C.kinD, 5);
  curve(q, c, C.kinL, 3);
}
/** 清涼殿の東の縁と庭 */
function niwa() {
  akeru("#f3e9cc");
  box(-0.4, -0.36, -0.16, 0.36, 0, 5, "#c99a62", "#a97b49", "#dcb883");
  for (const y of [-0.34, 0, 0.34]) line(P(-0.4, y, 5), P(-0.4, y, 26), C.ki, 2);
  poly([P(-0.4, -0.34, 8), P(-0.4, 0.34, 8), P(-0.4, 0.34, 24), P(-0.4, -0.34, 24)], "#b9bf7c", INK, 0.6);
  for (let z = 10; z < 24; z += 2) line(P(-0.4, -0.34, z), P(-0.4, 0.34, z), "rgba(80,90,40,.5)", 0.5);
  for (const y of [-0.34, 0, 0.34]) line(P(-0.4, y, 5), P(-0.4, y, 26), C.ki, 1.6);
  line(P(-0.4, -0.38, 25), P(-0.4, 0.38, 25), C.ki, 2.2);
}
function yuki() {
  akeru("#fbfdff");
  for (const [x, y, r] of [[20, 4, 9], [2, 14, 7]] as const) {
    oval(x, y, r, r * 0.4, "rgba(150,175,195,.35)");
    oval(x, y - r * 0.3, r * 0.9, r * 0.42, "#fff");
  }
}
/** 火（k＝0〜2 でゆれる） */
function honoo(k: number) {
  const w = [0, 1.6, -1.4][k];
  oval(0, -8, 34, 17, "rgba(255,170,70,.28)");
  for (const [x, h, r] of [[-10, 23, 5], [9, 25, 5.4], [0, 37, 8], [-5, 17, 4.6], [5, 18, 5]] as const)
    for (const [c, m] of [["#c8402a", 1], ["#ee8a35", 0.72], ["#fbdc72", 0.42]] as const)
      curve(
        [[x - r * m, -3], [x - r * m * 0.9, -h * m * 0.5], [x + w * m, -h * m - 3], [x + r * m * 0.9, -h * m * 0.5], [x + r * m, -3]],
        c,
        null,
      );
}
/** 馬に乗った人（左へ進む） */
function uma() {
  const col = "#9a6239",
    oku = "#7d4d2b",
    ke = "#2f211a";
  oval(0, 0.6, 13, 3, KAGE);
  for (const [x, c] of [[-6, oku], [7, oku], [-8, col], [9, col]] as const) path([[x, -9], [x - 0.6, 0]], c, 2);
  path([[10, -13], [13.4, -10], [13, -4]], ke, 2.2);
  curve([[-10, -8], [-9, -15], [0, -14], [10, -15], [11, -8], [0, -7]], col);
  curve([[-6, -10], [-8, -18], [-13, -23], [-14, -20], [-11, -9]], col);
  curve([[-11, -23.6], [-14, -23], [-18.6, -17], [-16.6, -15.4], [-12, -18]], col);
  path([[-6.6, -14], [-9, -20], [-11.6, -23.6]], ke, 1.8);
  oval(-14.2, -20.6, 0.6, 0.6, KURO);
  g.save();
  g.translate(0, -9);
  hito({ kinu: "#7a5a86", kaburi: "eboshi" });
  g.restore();
  path([[-16.6, -16.6], [-6, -15], [-1, -16]], "#b8463a", 0.7);
}

function wa(y: number, col = "#6b4632") {
  const R = 0.14,
    at = (a: number, r: number): Pt => P(r * R * Math.cos(a), y, 8 + r * R * 50 * Math.sin(a)),
    ring = Array.from({ length: 29 }, (_, i) => at((i / 28) * Math.PI * 2, 0.92));
  for (let i = 0; i < 12; i++) line(at((i * Math.PI) / 6, 0.15), at((i * Math.PI) / 6, 0.9), "#8a6048", 0.75);
  path(ring, INK, 2.6);
  path(ring, col, 1.7);
  oval(...at(0, 0), 1.7, 1.9, "#3f2a20");
}
/** 牛を外してとめた車。台（しじ）に長柄をのせている */
function kuruma(ajiro: boolean) {
  const o = ajiro
      ? { L: 0.165, W: 0.095, z1: 24, base: "#cfae72", end: "#b8965c", roof: "#c49f62", roofD: "#a5824a", sudare: "#93a05c", nuno: "#4a5f86" }
      : { L: 0.175, W: 0.1, z1: 25, base: "#f5f0e2", end: "#e8dfca", roof: "#f8f4e8", roofD: "#e3dac4", sudare: "#96404a", nuno: "#a8434f" },
    { L, W, z1 } = o,
    z0 = 9.5,
    waku = "#4a3226";
  const S = (u: number, v: number): Pt => P(-L + 2 * L * u, W, z0 + (z1 - z0) * v),
    E = (u: number, v: number): Pt => P(L, W - 2 * W * u, z0 + (z1 - z0) * v);
  curve([P(-L - 0.05, -W), P(L + 0.03, -W), P(L + 0.05, W + 0.06), P(-L, W + 0.06)], KAGE, null);
  wa(-W - 0.015, "#573827");
  box(-L - 0.02, -W, L + 0.02, W, z0 - 2, z0, "#4a3226", "#3d291f", "#5d4030");
  box(-L, -W, L, W, z0, z1, o.base, o.end);
  if (ajiro) {
    for (let i = -5; i < 10; i++)
      for (const s of [1, -1]) {
        const u0 = i / 10 + (s < 0 ? 0.5 : 0);
        const pts = Array.from({ length: 21 }, (_, q): [number, number] => [u0 + (s * q) / 40, q / 20]).filter(([u]) => u >= 0 && u <= 1);
        if (pts.length > 1) line(S(...pts[0]), S(...pts[pts.length - 1]), "rgba(98,66,28,.55)", 0.45);
      }
    poly([S(0.24, 0.48), S(0.76, 0.48), S(0.76, 0.88), S(0.24, 0.88)], "#f1e6cb", waku, 0.9);
    poly([S(0.5, 0.5), S(0.74, 0.5), S(0.74, 0.86), S(0.5, 0.86)], "#b99562", waku, 0.5);
  } else
    for (let i = 0; i < 22; i++) {
      line(S(i / 22, 0.02), S(i / 22, 0.98), "#d3c7aa", 0.45);
      line(S((i + 0.5) / 22, 0), S((i + 0.5) / 22, -0.1 - (i % 3) * 0.04), "#e9e0c8", 0.8);
    }
  for (const v of [0.02, 0.97]) line(S(0, v), S(1, v), waku, 1.1);
  for (const u of [0, 1]) line(S(u, 0), S(u, 1), waku, 1.1);
  poly([E(0.1, 0.04), E(0.9, 0.04), E(0.9, 0.94), E(0.1, 0.94)], o.sudare, waku, 0.7);
  for (let i = 1; i < 12; i++) line(E(0.1, 0.04 + i * 0.075), E(0.9, 0.04 + i * 0.075), "rgba(255,240,215,.35)", 0.35);
  for (const [a, b] of [[0.24, 0.44], [0.56, 0.76]]) poly([E(a, 0.92), E(b, 0.92), E(b + 0.02, -0.3), E(a - 0.01, -0.34)], o.nuno, INK, 0.4);
  // 屋根
  const R = L + 0.035,
    WO = W + 0.03,
    zr = (t: number) => z1 + 5 * (1 - t * t) - 0.4,
    N = 18;
  const rib = (x: number, c: string, lw: number) =>
    path(Array.from({ length: N + 1 }, (_, i) => -1 + (2 * i) / N).map((t) => P(x, t * WO, zr(t) + 0.2)), c, lw);
  for (let i = 0; i < N; i++) {
    const a = -1 + (2 * i) / N,
      b = -1 + (2 * (i + 1)) / N;
    poly([P(-R, a * WO, zr(a)), P(R, a * WO, zr(a)), P(R, b * WO, zr(b)), P(-R, b * WO, zr(b))], i < N / 2 ? o.roofD : o.roof, null);
  }
  const nr = ajiro ? 7 : 26;
  for (let i = 1; i < nr; i++) rib(-R + (2 * R * i) / nr, ajiro ? "rgba(60,40,20,.35)" : "rgba(150,130,85,.38)", 0.45);
  line(P(-R, WO, zr(1)), P(R, WO, zr(1)), waku, 1.2);
  line(P(-R, 0, zr(0) + 0.4), P(R, 0, zr(0) + 0.4), ajiro ? waku : "#a08a58", 1.5);
  rib(R, INK, 2.9);
  rib(R, ajiro ? "#5c3f2e" : "#fbf7ec", 2);
  rib(-R, "rgba(91,70,54,.7)", 0.7);
  wa(W + 0.025);
  for (const y of [-W * 0.7, W * 0.7]) path([P(L, y, 8.5), P(L + 0.3, y * 0.9, 9)], "#6b4632", 1.5);
  box(L + 0.25, -W * 0.8, L + 0.31, W * 0.8, 0, 7, "#8a6344", "#74523a", "#a87f58");
}

// ---- 場面の人や物 ----
type E1 = readonly [Rect, () => void];
const HB: Rect = [-9, -24, 9, 5],
  KB: Rect = [-24, -42, 32, 19];
const hitoE = (o: Hito): E1 => [HB, () => hito(o)];
const E = {
  okina: hitoE({ kinu: "#8b8172", kami: "#f4f0e6", kaburi: "eboshi", hige: true, warai: true }),
  okina2: hitoE({ kinu: "#6f7f6a", kami: "#f4f0e6", kaburi: "eboshi", hige: true, warai: true }),
  hoshi: hitoE({ kinu: "#4f4a52", kesa: true }),
  kuge: hitoE({ kinu: "#46597f", kaburi: "kanmuri" }),
  kuge2: hitoE({ kinu: "#93453d", kaburi: "kanmuri" }),
  kuge3: hitoE({ kinu: "#e9dfc8", kaburi: "eboshi" }),
  nyobo: hitoE({ kinu: "#b65560", nagagami: true }),
  nyobo2: hitoE({ kinu: "#6f8f73", nagagami: true }),
  warau: hitoE({ kinu: "#a8683f", kaburi: "eboshi", warai: true }),
  ite: [[-9, -24, 17, 5], () => ite("#46597f")] as E1,
  ite2: [[-9, -24, 17, 5], () => ite("#7c5a3c")] as E1,
  mato: [[-13, -20, 9, 4], mato] as E1,
  neko: [[-10, -10, 9, 4], neko] as E1,
  inu: [[-11, -10, 11, 4], inu] as E1,
  ochita: [[-14, -16, 15, 6], ochita] as E1,
  sudare: [[-16, -28, 16, 12], sudare] as E1,
  yuki: [[-56, -32, 56, 32], yuki] as E1,
  niwa: [[-56, -36, 56, 32], niwa] as E1,
  uma: [[-21, -34, 17, 5], uma] as E1,
  ajiro: [KB, () => kuruma(true)] as E1,
  birouge: [KB, () => kuruma(false)] as E1,
};
export type Sugata = keyof typeof E | "onna" | "onna2" | "otoko" | "warawa" | "ushiguruma" | "inuo" | "honoo";

const made = (key: string, b: Rect, fn: () => void): Sprite =>
  spr(
    `deki-${key}`,
    b,
    () => {
      g = nowTarget();
      fn();
    },
    4,
  );
/** その姿の絵。t（秒）で、犬のしっぽと火が動く */
export function sugataSprite(e: Sugata, t = 0): Sprite {
  switch (e) {
    case "onna":
      return hitoSprite(3, 5);
    case "onna2":
      return hitoSprite(3, 3);
    case "otoko":
      return hitoSprite(1, 1);
    case "warawa":
      return hitoSprite(5, 4);
    case "ushiguruma":
      return gisshaSprite();
    case "inuo": {
      const k = Math.floor(t * 5) % 2;
      return made(`inuo${k}`, [-12, -18, 12, 4], () => inuo(k));
    }
    case "honoo": {
      const k = Math.floor(t * 6) % 3;
      return made(`honoo${k}`, [-36, -46, 36, 12], () => honoo(k));
    }
    default:
      return made(e, ...E[e]);
  }
}

// ---- ふだんから見える場所の部品（world.ts が置く） ----
const art = (key: string, b: Rect, fn: () => void): Art => [
  `deki-${key}`,
  b,
  () => {
    g = nowTarget();
    fn();
  },
  3,
];
/** 荒れた家：屋根がやぶれ、草が生えている */
export const ARE_IE: Art = art("are-ie", [-26, -30, 26, 16], () => {
  house(7);
  curve([[-7, -20], [1, -22], [4, -15], [-4, -12]], "#4a3a2c");
  for (const [x, y] of [[-12, -14], [8, -19], [13, -11]] as const)
    path([[x - 2, y], [x - 3, y - 5], [x, y], [x + 1, y - 6], [x + 2, y]], "#7c9257", 1);
});
/** 傾いてこわれた門 */
export const ARE_MON: Art = art("are-mon", [-34, -34, 34, 18], () => {
  g.save();
  g.rotate(-0.13);
  for (const x of [-0.17, 0.17]) box(x - 0.025, -0.03, x + 0.025, 0.03, 0, 13, "#8f7355", "#74593f");
  roof(-0.25, -0.1, 0.1, 0.1, 13, 6, "x", 0, "#8d7f66", "#6f634e", { n: 5 });
  g.restore();
  path([P(0.06, 0.04, 1), P(0.24, 0.1, 3)], "#74593f", 2.4);
  path([P(-0.1, 0.1, 0), P(0.1, 0.16, 0)], "#8f7355", 2);
});
/** 草むら */
export const KUSAMURA: Art = art("kusamura", [-12, -14, 12, 5], () => {
  for (let i = -4; i <= 4; i++) path([[i * 1.6, 1], [i * 2.2, -5 - ((i * i) % 5)]], i % 2 ? "#7c9257" : "#95a868", 1.2);
});
/** 葬送の野：露のおりた草 */
export const TSUYUKUSA: Art = art("tsuyukusa", [-14, -14, 14, 5], () => {
  for (let i = -5; i <= 5; i++) path([[i * 1.6, 1], [i * 2.3, -4 - ((i * i) % 6)]], i % 2 ? "#8a9f6c" : "#a9b78a", 1.1);
  for (const i of [-4, -2, 1, 3, 5]) oval(i * 2.3, -3.6 - ((i * i) % 6), 0.95, 1.1, "#d9f0fa", "#6fa3ba", 0.4);
});
/** 葬送の野：草におおわれた塚 */
export const TSUKA: Art = art("tsuka", [-24, -20, 24, 10], () => {
  oval(0, 3, 21, 6.5, "rgba(91,70,54,.14)");
  curve([[-20, 4], [-15, -8], [0, -15], [15, -8], [20, 4], [0, 8]], "#9db073", "#738a52", 0.7);
  curve([[-13, -3], [-8, -10], [2, -12], [4, -5], [-4, -1]], "#b0c087", null);
});
/** 葬送の野：立ちのぼる細い煙 */
export const KEMURI: Art = art("kemuri", [-24, -96, 30, 6], () => {
  const at = (k: number): Pt => [Math.sin(k * 5.2) * (2 + k * 7) + k * 9, -k * 88];
  for (let i = 0; i < 60; i++) {
    const k = i / 59,
      [x, y] = at(k);
    oval(x, y, 2 + k * 5, 2.4 + k * 4, `rgba(240,238,232,${(0.5 * (1 - k * 0.85)).toFixed(2)})`);
  }
  for (let i = 0; i < 44; i++) {
    const k = i / 43,
      [x, y] = at(k);
    oval(x + 0.8, y, 1 + k * 2.2, 2, `rgba(150,146,142,${(0.3 * (1 - k)).toFixed(2)})`);
  }
  oval(0, 1, 5, 2, "rgba(120,104,90,.5)");
});
/** 葬送の野の地面：まわりより少し枯れた色の草地 */
export const NOBE: Art = art("nobe", [-190, -100, 190, 100], () => {
  g.save();
  g.scale(1, 0.5);
  const c = g.createRadialGradient(0, 0, 20, 0, 0, 186);
  for (const [k, o] of [[0, 0.5], [0.55, 0.42], [0.82, 0.2], [1, 0]] as const) c.addColorStop(k, `rgba(158,160,92,${o})`);
  g.beginPath();
  g.arc(0, 0, 186, 0, 7);
  g.fillStyle = c;
  g.fill();
  g.restore();
});
/** 都の外の、木のしげる低い山（東山・船岡山・小倉山）。w＝幅の半分 */
export const YAMA = (w: number): Art =>
  art(`yama${w}`, [-w - 12, -w * 0.72 - 12, w + 12, w * 0.2 + 12], () => {
    const top = (u: number) => w * 0.66 * Math.cos((Math.PI / 2) * u) ** 1.25 * (1 + 0.13 * Math.sin(u * 7 + 1)),
      step = 9,
      n = Math.ceil((w * 0.82) / 6);
    oval(0, 2, w, w * 0.18, "rgba(91,70,54,.12)");
    // 奥の尾根から手前のふもとへ、木を重ねる
    for (let k = 0; k <= n; k++)
      for (let x = -w; x <= w; x += step) {
        const u = (x + ((k * 5) % step)) / w;
        if (Math.abs(u) >= 0.97) continue;
        const y0 = -top(u),
          y1 = w * 0.16 * Math.sqrt(1 - u * u),
          y = y0 + ((y1 - y0) * k) / n,
          h = (Math.round(x / step) * 7 + k * 11) % 5,
          X = u * w + h - 2;
        oval(X, y + 1.6, 7, 5.6, "#567253");
        oval(X, y, 6.6, 5.2, ["#7f9b69", "#6f8d62", "#78965f", "#668560", "#8aa676"][h]);
      }
  });
/** 荒れた家の、とぎれた塀 */
export const AREBEI = (len: number, dir: "x" | "y"): Art =>
  art(`arebei${dir}${len}`, [-30, -20, 30, 20], () => wallSeg(len, dir, "#a08e70", "#7e6d54"));

/** 地図や図鑑の絵に、姿を1つ置く */
export function putSugata(ctx: CanvasRenderingContext2D, sp: Sprite, p: Pt, sx: number, sy: number): void {
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.scale(sx, sy);
  put(sp, 0, 0);
  ctx.restore();
}
