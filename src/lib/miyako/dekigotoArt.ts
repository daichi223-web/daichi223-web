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
  kaburi?: "eboshi" | "kanmuri" | "tokin";
  /** 結い上げた髪（奈良の女の人） */
  mage?: boolean;
  hige?: boolean;
  warai?: boolean;
  nagagami?: boolean;
  kesa?: boolean;
  /** 影を描かない（木の上など） */
  ukabu?: boolean;
};
const KAO = "#fbeedb",
  KURO = "#33291f",
  KAGE = "rgba(60,45,30,.2)";
/** 奈良の役人の頭巾 */
function kaburiTokin(y = 0) {
  curve([[-3, -14 + y], [-2.8, -17.2 + y], [0, -18.6 + y], [2.8, -17.2 + y], [3, -14 + y], [0, -14.8 + y]], KURO, null);
  for (const u of [1.6, 2.4]) path([[u, -15 + y], [u + 2.6, -12.6 + y]], KURO, 0.8);
}
function hito(o: Hito) {
  if (!o.ukabu) oval(0, 0.4, 5, 2, KAGE);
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
  if (o.mage) {
    curve([[-3, -12.4], [-2.8, -16], [0, -16.8], [2.8, -16], [3, -12.4], [1.6, -14.6], [-1.6, -14.6]], KURO, null);
    oval(0, -18, 2, 1.9, KURO);
    path([[-4.6, -3], [-3, -9], [0, -8], [3, -9], [4.6, -3]], "#f7e3b0", 1);
  }
  if (!o.kaburi) return;
  if (o.kaburi === "tokin") return kaburiTokin();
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
function inuo(k: number, c = "#f0e6d2", asi = "#cbb994") {
  oval(0, 0.6, 7, 2, KAGE);
  for (const x of [-4.4, -3, 3.4, 4.8]) line([x, -4], [x, 0], asi, 1.7);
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
/** 馬（左向き）。nori なら人が乗る */
function uma(nori = true) {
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
  if (nori) {
    g.save();
    g.translate(0, -9);
    hito({ kinu: "#7a5a86", kaburi: "eboshi" });
    g.restore();
  } else curve([[-4, -13], [-4, -16.4], [0, -15.4], [5, -16.8], [5, -13], [0, -11]], "#b8463a");
  path(nori ? [[-16.6, -16.6], [-6, -15], [-1, -16]] : [[-16.6, -16.6], [-10, -11], [-4, -15]], "#b8463a", 0.7);
}

// ---- 13件目から先の人や物（2026-12-19） ----
/** 上げた腕と手 */
function ude(kinu: string, a: Pt, b: Pt) {
  path([a, b], kinu, 2.2);
  oval(b[0], b[1], 0.95, 0.95, KAO, INK, 0.4);
}
const zurasu = (x: number, y: number, fn: () => void) => {
  g.save();
  g.translate(x, y);
  fn();
  g.restore();
};
/** 毛虫を手にのせた姫君 */
function mushihime() {
  hito({ kinu: "#d98a4e", nagagami: true });
  ude("#d98a4e", [2, -8.8], [7, -9.6]);
  for (let i = 0; i < 5; i++) {
    const x = 4.6 + i * 1.5,
      y = -11.2 - Math.sin(i * 0.8) * 0.9;
    for (const u of [-0.5, 0.5]) line([x + u, y], [x + u * 1.8, y - 1.7], "#5a3a22", 0.35);
    oval(x, y, 1.15, 1.05, i === 4 ? "#5a3a22" : i % 2 ? "#7fa04c" : "#5f8238", INK, 0.3);
  }
}
/** 縁先にならべた虫かご */
function mushikago() {
  for (const [x, y, c] of [[-9, -4, "#6f9a4c"], [0, 0.4, "#b5763c"], [9, 4.8, "#6f9a4c"]] as const)
    zurasu(x, y, () => {
      oval(0, 0.4, 4.6, 1.6, KAGE);
      box(-0.055, -0.055, 0.055, 0.055, 0, 2, "#a97b49", "#8a6240");
      curve([[-4, -1.6], [-4, -8], [0, -10.4], [4, -8], [4, -1.6], [0, 0]], "rgba(250,240,205,.85)", "#8a6240", 0.5);
      path([[-1.8, -2.6], [-0.6, -3.8], [0.6, -2.6], [1.8, -3.6]], c, 1.6);
      for (const u of [-2.8, -1.4, 0, 1.4, 2.8]) line([u, -0.6], [u * 0.8, -8.6], "#8a6240", 0.5);
      oval(0, -9.8, 1, 0.7, "#8a6240");
    });
}
/** 簾から半分出た女房が、貴族の袖を引きとめる。簾は建物の南の面に付く */
function sodehiki() {
  const S = (u: number, z: number): Pt => P(u, 0, z);
  poly([S(-0.36, 2), S(0.3, 2), S(0.3, 25), S(-0.36, 25)], "#f1dfb2", INK, 0.7);
  const su = (a: number, b: number) => {
    poly([S(a, 3), S(b, 3), S(b, 23), S(a, 23)], "#a9b46c", INK, 0.5);
    for (let z = 5; z < 23; z += 1.8) line(S(a, z), S(b, z), "rgba(70,84,36,.5)", 0.45);
    for (const u of [0.25, 0.75]) line(S(a + (b - a) * u, 3), S(a + (b - a) * u, 23), "#8f3f36", 0.8);
  };
  su(-0.34, 0.28);
  for (const u of [-0.36, 0.3]) line(S(u, 0), S(u, 26), C.ki, 1.8);
  zurasu(2, 6, () => hito({ kinu: "#b65560", nagagami: true }));
  su(-0.34, 0);
  zurasu(20, 13, () => hito({ kinu: "#46597f", kaburi: "kanmuri" }));
  curve([[18.4, 3.4], [12.4, 0], [10.4, 3.4], [12.4, 6.6], [18.4, 6.6]], "#46597f");
  ude("#b65560", [4, -2.6], [11.2, 0.6]);
}
/** 主人の衣のすそをくわえて引く白い犬 */
function inuhiku() {
  zurasu(7, 0, () => hito({ kinu: "#3f4d6e", kaburi: "kanmuri" }));
  g.save();
  g.translate(-9.4, 0.6);
  g.scale(-0.94, 0.94);
  inuo(0, "#fffdf6", "#fffdf6");
  g.restore();
  poly([[2.6, -4.4], [0.6, -8.4], [-0.4, -7.2], [1.4, 0]], "#3f4d6e", INK, 0.5);
}
/** 木の幹につかまって下りてくる人（軒の高さ） */
function oriru() {
  const c = "#a8683f";
  path([[0.4, -20], [-1.6, -15], [0.6, -12]], "#f3e2c4", 1.9);
  path([[4.6, -20], [2.6, -14.6], [0.6, -13]], "#f3e2c4", 1.9);
  zurasu(3, -18, () => hito({ kinu: c, kaburi: "eboshi", ukabu: true }));
  ude(c, [1.2, -27], [-1.4, -32]);
  ude(c, [3.6, -27], [-0.6, -29.4]);
}
/** 下から声をかける名人 */
function meijin() {
  hito({ kinu: "#6f7f6a", kami: "#f4f0e6", kaburi: "eboshi", hige: true });
  ude("#6f7f6a", [-2, -9], [-7, -14]);
}
/** 土塀のくずれに座る番人 */
function bannin() {
  oval(0, 0.6, 7, 2.2, KAGE);
  curve([[-6.4, 0], [-4.6, -6.4], [0, -8], [4.6, -6.4], [6.4, 0], [0, 1.4]], "#5f7f9d");
  path([[-3.4, -2], [0, -0.6], [3.4, -2]], "rgba(255,255,255,.5)", 0.8);
  oval(0, -10, 2.8, 2.9, KAO, INK);
  line([-1.7, -10.1], [-0.6, -10], INK, 0.6);
  line([0.6, -10], [1.7, -10.1], INK, 0.6);
  poly([[-2.4, -11.8], [-1.7, -17], [1.5, -16.6], [2.4, -11.8]], KURO, null);
  path([[7, 1], [5.4, -18]], "#8a6240", 1.4);
}
/** 光の輪 */
function akarui(y: number, r: number, c: string, k: number) {
  const q = g.createRadialGradient(0, y, 1, 0, y, r);
  q.addColorStop(0, `rgba(${c},${k})`);
  q.addColorStop(1, `rgba(${c},0)`);
  g.fillStyle = q;
  g.fillRect(-r, y - r, r * 2, r * 2);
}
/** 灯台の火。k＝明るさ 0〜1 */
function tomoshi(k: number) {
  akarui(-15, 28, "255,206,110", 0.75 * k);
  line([0, 0], [0, -12], "#4a3226", 1.3);
  path([[-3, 0.6], [0, -0.6], [3, 0.6]], "#4a3226", 1.1);
  curve([[-3, -12], [3, -12], [1.8, -10.2], [-1.8, -10.2]], "#8a6240");
  curve([[-1.6 * k, -11.6], [-1.3 * k, -12 - 4 * k], [0.2, -12 - 8 * k], [1.4 * k, -12 - 4 * k], [1.6 * k, -11.6]], "#f6b73c", null);
}
/** 枕もとに現れた女の姿。a＝濃さ */
function ayakashi(a: number) {
  g.globalAlpha = a;
  oval(0, -9, 13, 16, "rgba(206,222,244,.3)");
  oval(0, -9, 9, 12, "rgba(222,234,250,.35)");
  hito({ kinu: "#dfe6f2", nagagami: true, ukabu: true });
  g.globalAlpha = 1;
}
/** 屋根を開けて見せる部屋。畳・几帳・本を入れた櫃 */
function heya() {
  akeru("#e9d8a6");
  for (const k of [-0.3, 0, 0.3]) line(P(k, -0.44), P(k, 0.44), "#7c8b57", 1.6);
  for (const k of [-0.15, 0.15]) line(P(-0.44, k), P(0.44, k), "rgba(124,139,87,.5)", 0.6);
  const K = (u: number, z: number): Pt => P(u, -0.3, z);
  for (const [u, c] of [[-0.3, "#c9788a"], [-0.16, "#f6ead2"], [-0.02, "#c9788a"], [0.12, "#f6ead2"]] as const)
    poly([K(u, 1), K(u + 0.14, 1), K(u + 0.14, 19), K(u, 19)], c, INK, 0.5);
  line(K(-0.33, 20), K(0.29, 20), "#4a3226", 1.8);
  box(0.16, -0.16, 0.36, 0.02, 0, 8, "#8a5a38", "#6d4529", "#a8724a");
  for (const [z, c] of [[8, "#5f7f9d"], [9.6, "#b25a4c"]] as const) box(0.2, -0.13, 0.32, -0.02, z, z + 1.6, c, "#e9dcc0");
}
/** 冊子に顔をうずめて読む少女 */
function yomu() {
  oval(0, 1, 11, 3.4, KAGE);
  curve([[-6, 0], [-5, -7], [2, -9], [10, -5], [12, 1], [2, 2.6]], "#d98a4e");
  path([[4, -5], [9, -1]], "#fbf3e2", 0.8);
  path([[2, -4], [6, 0.6]], "#e9b64f", 0.8);
  curve([[-7, -11], [-2, -13.6], [5, -8], [11, -2], [7, -1], [0, -5]], KURO, null);
  oval(-5.4, -8.4, 2.9, 2.8, KAO, INK);
  curve([[-8.4, -9.6], [-6.6, -12.4], [-2.6, -11.6], [-2.6, -7.6], [-4.6, -10]], KURO, null);
  line([-7.4, -7.8], [-6.4, -7.4], INK, 0.6);
  path([[-2, -5], [-7, -3]], "#d98a4e", 2.4);
  poly([[-14, -4.4], [-9, -5.8], [-8.6, -1.4], [-13.4, 0]], "#fffaf0", INK, 0.5);
  poly([[-9, -5.8], [-4.4, -4.6], [-4.4, -0.4], [-8.6, -1.4]], "#f7efdc", INK, 0.5);
  for (let i = 1; i < 4; i++) line([-14 + i * 1.3, -4 - i * 0.3], [-13.4 + i * 1.3, -0.8 - i * 0.3], "#7c7368", 0.5);
}
/** たいまつ */
function taimatsu() {
  akarui(-20, 20, "255,194,96", 0.65);
  line([0, 0], [0, -17], "#6b4632", 1.6);
  for (const [c, m] of [["#d9552e", 1], ["#f4a53c", 0.68], ["#fbe08a", 0.38]] as const)
    curve([[-2.8 * m, -16], [-2.6 * m, -16 - 5 * m], [0.4, -16 - 11 * m], [2.6 * m, -16 - 5 * m], [2.8 * m, -16]], c, null);
}
/** 花の咲いた梅の木。枝は角ばる */
function ume() {
  oval(0, 0.6, 9, 2.6, KAGE);
  const e = "#5c4030",
    eda: Pt[][] = [
      [[-1.2, -8], [-8, -14], [-9, -21], [-14, -25]],
      [[0.4, -13], [7, -18], [8, -25], [13, -28]],
      [[1, -15], [-1.4, -23], [2, -32]],
      [[-9, -19], [-4, -26]],
      [[7.4, -20], [15, -20]],
    ];
  path([[0, 1], [-1.4, -8], [1, -15]], e, 3.2);
  for (const ps of eda) path(ps, e, 1.5);
  for (const [x, y] of [
    [-14, -25], [-11, -23], [-9, -20], [-8, -15], [-4, -26], [-6, -23], [-1, -22], [0, -27], [2, -32], [4, -17],
    [7, -19], [8, -24], [10, -27], [13, -28], [15, -20], [11, -20], [-12, -18], [4, -28], [-2, -31], [5, -22],
  ]) {
    for (let i = 0; i < 5; i++) oval(x + Math.cos(i * 1.257) * 1.25, y + Math.sin(i * 1.257) * 1.15, 0.95, 0.9, "#d4546c");
    oval(x, y, 0.7, 0.7, "#fbe3a0");
  }
}
/** 梅を見上げて歌をよむ道真 */
function michizane() {
  hito({ kinu: "#3e3a52", kaburi: "kanmuri", hige: true });
  ude("#3e3a52", [-2, -9], [-7.4, -13]);
}
/** 冠の落ちた元輔。はげた頭が光る */
function motosuke() {
  hito({ kinu: "#93453d", hige: true });
  oval(-0.9, -14.8, 1, 0.7, "#fff");
  line([3.6, -16], [5.8, -17.4], "#e9a93a", 0.8);
  line([1.4, -17.4], [2.2, -19.8], "#e9a93a", 0.8);
  line([-2, -17.2], [-3.2, -19.4], "#e9a93a", 0.8);
  ude("#93453d", [2, -9], [7.4, -11.4]);
  ude("#93453d", [-2, -9], [-6.8, -7.6]);
}
/** 冠を拾って差し出す供の人 */
function hirou() {
  hito({ kinu: "#7c8b57", kaburi: "eboshi" });
  ude("#7c8b57", [-2, -8.6], [-7, -7]);
  poly([[-9.8, -7.4], [-9.2, -11], [-6.2, -10.8], [-5.8, -7.4]], KURO, null);
  path([[-6.4, -10.4], [-3.8, -12], [-3.4, -9]], KURO, 0.8);
}
/** 竹やぶの家からもれる光 */
function hikari() {
  akarui(-8, 27, "255,222,110", 0.5);
  akarui(-8, 12, "255,244,180", 0.6);
}
/** すわった人。motodori は冠をつけず、束ねた髪が見える */
function suwaru(kinu: string, atama: "kanmuri" | "kami" | "motodori") {
  oval(0, 0.6, 7, 2.2, KAGE);
  if (atama === "kami") curve([[-4, -13], [4, -13], [6, -1], [0, 0.4], [-6, -1]], KURO, null);
  curve([[-6.8, 0], [-4.8, -6.4], [0, -8.4], [4.8, -6.4], [6.8, 0], [0, 1.4]], kinu);
  path([[-3.2, -2.4], [0, -1], [3.2, -2.4]], "rgba(255,255,255,.55)", 0.9);
  oval(0, -10.6, 2.8, 3, KAO, INK);
  line([-1.7, -10.7], [-0.6, -10.6], INK, 0.6);
  line([0.6, -10.6], [1.7, -10.7], INK, 0.6);
  if (atama === "kanmuri") {
    poly([[-2.4, -12.4], [-1.7, -15.8], [1.5, -15.4], [2.4, -12.4]], KURO, null);
    path([[1.4, -14.8], [4.4, -16.4], [5, -12.8]], KURO, 0.9);
  } else curve([[-3, -10], [-2.6, -14.2], [0, -14.6], [2.6, -14.2], [3, -10], [1.6, -12.2], [-1.6, -12.2]], KURO, null);
  if (atama === "motodori") path([[0, -14], [0.3, -17.6], [1.6, -18.4]], KURO, 1.7);
}
/** ほかの絵（清涼殿の中）で使う、立った人とすわった人 */
export function hitoAt(to: CanvasRenderingContext2D, x: number, y: number, k: number, o: Hito): void {
  g = to;
  oku([x, y], k, () => hito(o));
}
export function suwaruAt(to: CanvasRenderingContext2D, x: number, y: number, k: number, kinu: string, atama: "kanmuri" | "kami"): void {
  g = to;
  oku([x, y], k, () => suwaru(kinu, atama));
}
/** 大きさ k で (x, y) に描く */
const oku = (p: Pt, k: number, fn: () => void) =>
  zurasu(p[0], p[1], () => {
    g.scale(k, k);
    fn();
  });
/** 殿上の間の前の小庭。冠を投げた実方、すわったままの行成、小窓からのぞく帝 */
function koniwa() {
  akeru("#f3e9cc");
  const S = (u: number, z: number): Pt => P(u, -0.4, z);
  box(-0.4, -0.4, 0.36, -0.04, 0, 5, "#c99a62", "#a97b49", "#dcb883");
  poly([S(-0.4, 5), S(0.36, 5), S(0.36, 30), S(-0.4, 30)], "#f6ecd2", INK, 0.6);
  // 帝のいる小窓
  poly([S(0.04, 16), S(0.26, 16), S(0.26, 28), S(0.04, 28)], "#5b4636", INK, 0.6);
  oku(S(0.15, 13.4), 0.8, () => hito({ kinu: "#f7f1e2", kaburi: "kanmuri", ukabu: true }));
  poly([S(0.02, 5.2), S(0.28, 5.2), S(0.28, 18.5), S(0.02, 18.5)], "#f6ecd2", null);
  line(S(0.02, 18.5), S(0.28, 18.5), C.ki, 1.4);
  line(S(0.04, 28), S(0.26, 28), C.ki, 1.2);
  for (const u of [-0.4, -0.02, 0.36]) line(S(u, 5), S(u, 31), C.ki, 1.8);
  line(S(-0.42, 30), S(0.38, 30), C.ki, 2.2);
  oku(P(-0.22, -0.16, 5), 1.2, () => suwaru("#46597f", "motodori"));
  oku(P(0.16, -0.14, 5), 1.2, () => {
    hito({ kinu: "#93453d", kaburi: "kanmuri" });
    ude("#93453d", [-2, -9], [-7.6, -6]);
  });
  // 庭に落ちた冠
  const [x, y] = P(0.06, 0.24);
  path([[x + 5, y - 17], [x + 2.4, y - 11], [x + 1, y - 7.4]], "rgba(91,70,54,.45)", 0.8);
  oku([x, y], 1.5, () => {
    oval(0, 0.6, 4, 1.4, KAGE);
    poly([[-2.8, 0], [-2, -3.6], [1.8, -3.2], [2.8, 0]], KURO, null);
    path([[1.6, -2.8], [5, -4.4], [5.8, -0.6]], KURO, 1);
  });
}
/** 歌合。東（帝から見て左）が赤、西が緑の装束 */
function utaawase() {
  akeru("#e9d8a6");
  for (const k of [-0.3, 0, 0.3]) line(P(k, -0.44), P(k, 0.44), "#7c8b57", 1.4);
  const S = (u: number, z: number): Pt => P(u, -0.36, z);
  poly([S(-0.34, 2), S(0.34, 2), S(0.34, 26), S(-0.34, 26)], "#b9bf7c", INK, 0.6);
  for (let z = 4; z < 26; z += 2) line(S(-0.34, z), S(0.34, z), "rgba(80,90,40,.5)", 0.45);
  for (const u of [-0.2, 0, 0.2]) line(S(u, 2), S(u, 26), "#8f3f36", 0.9);
  path([S(-0.36, 26), S(0.36, 26)], "#5f7a3c", 3);
  for (const u of [-0.36, 0.36]) line(S(u, 0), S(u, 28), C.ki, 1.8);
  const R = "#c2524a",
    A = "#5f8f73",
    yomi = (c: string, s: 1 | -1) => () => {
      suwaru(c, "kanmuri");
      ude(c, [s * 3, -5.4], [s * 6, -6.6]);
      poly([[s * 4.4, -10.6], [s * 10, -9.4], [s * 10, -4.6], [s * 4.4, -5.8]], "#fffaf0", INK, 0.5);
      for (const u of [5.6, 7.2, 8.8]) line([s * u, -9.2], [s * u, -6.2], "#7c7368", 0.5);
    };
  const hitobito: readonly (readonly [number, number, () => void])[] = [
    [-0.34, -0.12, () => suwaru("#7fa07a", "kami")],
    [0.3, -0.24, () => suwaru(R, "kami")],
    [-0.34, 0.14, () => suwaru(A, "kami")],
    [0.34, 0.02, () => suwaru("#d98a6e", "kami")],
    [-0.12, 0, yomi(A, 1)],
    [0.14, -0.12, yomi(R, -1)],
  ];
  for (const [x, y, fn] of hitobito) oku(P(x, y), 1.05, fn);
  // 歌をのせる、浜辺の形の飾り台
  box(-0.04, 0.2, 0.2, 0.38, 0, 3, "#a97b49", "#8a6240", "#9cc3cf");
  const [x, y] = P(0.08, 0.29, 3);
  oval(x, y, 5, 2.4, "#efe2bd", "#b59b6c");
  path([[x - 1, y - 0.4], [x - 1.6, y - 5]], "#6b4a32", 1);
  for (const [a, b] of [[-3, -5], [0, -6.4], [1, -4.4]] as const) oval(x + a, y + b, 2, 1.1, "#54744f");
}
/** 猫の綱で引き開けられた簾と、女三の宮。簾は建物の南の面に付く */
function misu() {
  const S = (u: number, z: number): Pt => P(u, -0.06, z);
  box(-0.6, -0.1, 0.6, 0.16, 0, 5, "#c99a62", "#a97b49", "#dcb883");
  poly([S(-0.6, 5), S(0.6, 5), S(0.6, 30), S(-0.6, 30)], "#6a5140", INK, 0.6);
  const su = (a: number, b: number) => {
    poly([S(a, 6), S(b, 6), S(b, 29), S(a, 29)], "#a9b46c", INK, 0.5);
    for (let z = 8; z < 29; z += 1.8) line(S(a, z), S(b, z), "rgba(70,84,36,.5)", 0.45);
    for (const u of [0.25, 0.75]) line(S(a + (b - a) * u, 6), S(a + (b - a) * u, 29), "#8f3f36", 0.8);
  };
  su(-0.6, -0.2);
  su(0.2, 0.6);
  // 開いた所
  poly([S(-0.2, 6), S(0.2, 6), S(0.2, 29), S(-0.2, 29)], "#f1dfb2", INK, 0.6);
  oku(S(0.02, 6), 1.12, () => {
    hito({ kinu: "#c9566e", nagagami: true });
    poly([[-3.4, -0.2], [-1.2, -9.6], [1.2, -9.6], [3.4, -0.2]], "#f6c9d0", null);
  });
  poly([S(-0.2, 29), S(0.2, 29), S(0.2, 24), S(0.02, 25), S(-0.13, 13), S(-0.2, 8)], "#a9b46c", INK, 0.5);
  for (const [a, b] of [[-0.12, 0.2], [-0.15, 0.1], [-0.17, -0.02]] as const) line(S(a, 27 + a * 10), S(b, 27 - b * 6), "rgba(70,84,36,.5)", 0.45);
  for (const u of [-0.6, -0.2, 0.2, 0.6]) line(S(u, 3), S(u, 30), C.ki, 1.8);
  line(S(-0.62, 30), S(0.62, 30), C.ki, 2.4);
  // 縁を走る猫と、赤い綱
  const [x, y] = P(-0.34, 0.08, 5);
  path([S(-0.15, 11), [x + 9, y - 6], [x + 1, y - 5.4]], "#c8402a", 0.9);
  for (const u of [-4.6, -2.6, 3.4, 5]) line([x + u, y - 3], [x + u * 1.25, y], "#fbf6ea", 1.3);
  path([[x + 5.4, y - 4.6], [x + 9, y - 8], [x + 8, y - 10.6]], "#d99a4e", 1.6);
  curve([[x - 5.6, y - 2.6], [x - 5, y - 6.4], [x + 1, y - 7], [x + 6.4, y - 5.8], [x + 5.8, y - 2.4], [x, y - 2.2]], "#fbf6ea");
  oval(x + 1.6, y - 5.4, 2.2, 1.2, "#d99a4e");
  for (const u of [-8.2, -5.4]) poly([[x + u, y - 7.6], [x + u + 0.6, y - 10.4], [x + u + 1.9, y - 7.8]], "#fbf6ea", INK, 0.4);
  oval(x - 6, y - 6.2, 2.8, 2.4, "#fbf6ea", INK);
}
/** 鞠を蹴る人。足を前へ上げる */
function keru(kinu: string, s: 1 | -1) {
  oval(0, 0.4, 5, 2, KAGE);
  for (const [c, w] of [[INK, 3.2], ["#f3e2c4", 2.2]] as const) {
    line([-s * 1.6, -3], [-s * 2, 0], c, w);
    path([[s * 1, -3.4], [s * 5, -3.4], [s * 8.6, -5.4]], c, w);
  }
  path([[s * 8, -5], [s * 10.4, -6.8]], KURO, 2);
  zurasu(0, -1.6, () => hito({ kinu, kaburi: "eboshi", ukabu: true }));
  ude(kinu, [-2, -10.4], [-6.6, -12]);
  ude(kinu, [2, -10.4], [6.6, -12.4]);
}
/** 上がっている鞠。h＝高さ */
function mari(h: number) {
  oval(0, 0, 2.6 - h * 0.03, 1.1, KAGE);
  oval(0, -4 - h, 2.6, 2.6, "#fffaf0", INK, 0.6);
  line([-2.4, -4 - h], [2.4, -4 - h], "#a8744a", 0.9);
}
/** 満開の桜 */
function sakura() {
  oval(0, 0.6, 13, 3.6, KAGE);
  path([[0, 1], [-1, -10], [0.6, -20]], "#5c4030", 3.4);
  path([[-0.6, -11], [-9, -22]], "#5c4030", 1.8);
  path([[0, -14], [9, -24]], "#5c4030", 1.8);
  for (const [x, y, r] of [[-11, -24, 8], [11, -25, 8.4], [0, -23, 8.6], [-5, -33, 8], [6, -33, 8]] as const) {
    oval(x, y + 1.6, r, r * 0.66, "#e3a3b2");
    oval(x, y, r, r * 0.64, "#f5cbd4");
    oval(x - r * 0.24, y - r * 0.2, r * 0.52, r * 0.3, "#fdeaee");
  }
  for (const [x, y] of [[-9, -6], [6, -9], [11, -3], [-4, -2], [3, -1], [-13, -1]]) oval(x, y, 0.9, 0.6, "#f3bcc8");
}

// ---- 平城京の出来事の人や物（2026-12-19） ----
/** 着物のしのぶずりの乱れ模様をつけた、初冠の男。のぞきこむ */
function shinobu() {
  hito({ kinu: "#efe6d0", kaburi: "eboshi" });
  for (const [x, y] of [[-2.6, -2.4], [2.4, -3], [-1.4, -6], [1.8, -6.8]] as const) curve([[x - 1.4, y], [x, y - 1.1], [x + 1.5, y], [x, y + 1]], "#7d5a94", null);
  path([[-3.8, -1], [-1.8, -4.6], [-2, -8]], "#7d5a94", 0.6);
  ude("#efe6d0", [-2, -9], [-5.6, -11.6]);
}
/** 里の家の縁にすわる姉妹 */
function harakara() {
  const S = (u: number, z: number): Pt => P(u, -0.2, z);
  box(-0.42, -0.24, 0.42, 0.2, 0, 5, "#c99a62", "#a97b49", "#dcb883");
  poly([S(-0.42, 5), S(0.42, 5), S(0.42, 28), S(-0.42, 28)], "#f1dfb2", INK, 0.6);
  for (const [a, b] of [[-0.42, -0.2], [0.24, 0.42]] as const) {
    poly([S(a, 7), S(b, 7), S(b, 27), S(a, 27)], "#a9b46c", INK, 0.5);
    for (let z = 9; z < 27; z += 1.8) line(S(a, z), S(b, z), "rgba(70,84,36,.5)", 0.45);
  }
  for (const u of [-0.42, -0.2, 0.24, 0.42]) line(S(u, 5), S(u, 28), C.ki, 1.6);
  oku(P(-0.13, 0, 5), 1.05, () => suwaru("#b65577", "kami"));
  oku(P(0.17, 0.02, 5), 1.05, () => suwaru("#8fa653", "kami"));
}
/** 柴の垣根 */
function kakine() {
  for (let i = 0; i <= 14; i++) {
    const [x, y] = P(-0.3 + (i * 0.6) / 14, 0);
    line([x, y + 0.5], [x + (i % 3) - 1, y - 11 - (i % 4)], i % 2 ? "#8a6a42" : "#a5834f", 1.9);
  }
  for (const z of [4, 9]) line(P(-0.31, 0, z), P(0.31, 0, z), "#5f4630", 1.1);
}
/** 奈良の帝と、さしかける絹の傘 */
function mikado() {
  line([6, 0], [4.4, -31], "#6b3d22", 1.4);
  zurasu(8, 0.6, () => hito({ kinu: "#7c8b57", kaburi: "tokin" }));
  ude("#7c8b57", [6, -8.6], [5.4, -13]);
  hito({ kinu: "#b5763c", kaburi: "kanmuri" });
  path([[-3, -5.4], [0, -4], [3, -5.4]], "#f4d58a", 1);
  poly([[-8, -27], [-6.6, -30.4], [4, -33], [14, -30.4], [15.4, -27]], "#7d4a7e", INK, 0.6);
  for (const x of [-8, -3.4, 1.2, 5.8, 10.6, 15.4]) line([x, -27], [x, -23.6], "#d9a441", 1.1);
}
/** 歌を書いた紙をひろげる人 */
function yomite() {
  hito({ kinu: "#f2ead6", kami: "#f4f0e6", kaburi: "tokin", hige: true });
  ude("#f2ead6", [-2, -8.6], [-5.4, -7.4]);
  ude("#f2ead6", [2, -8.6], [5.4, -7.4]);
  poly([[-5.6, -8.6], [5.6, -8.6], [5.6, -4], [-5.6, -4]], "#fffdf6", INK, 0.5);
  for (const x of [-3.6, -1.2, 1.2, 3.6]) line([x, -7.8], [x, -4.8], "#7c7368", 0.5);
}
/** 池の水草。髪に見立てて歌によまれた */
function tamamo() {
  for (const r of [13, 8.6]) {
    g.beginPath();
    g.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2);
    g.strokeStyle = "rgba(255,255,255,.75)";
    g.lineWidth = 0.8;
    g.stroke();
  }
  for (let i = 0; i < 6; i++) path([[-6 + i * 1.6, -1.4 + (i % 2)], [-2 + i * 1.5, 0.4 - (i % 3) * 0.6], [1 + i * 1.5, 1.6 - (i % 2)]], i % 2 ? "#3f6b4a" : "#5c8a58", 1);
}
/** 「竜」の立て札 */
function fuda() {
  oval(0, 0.6, 5, 1.8, KAGE);
  line([0, 0], [0, -14], "#6b4a32", 2);
  poly([[-7, -27], [0, -30], [7, -27], [7, -12], [-7, -12]], "#e9cf9d", INK, 0.7);
  g.fillStyle = KURO;
  g.font = '700 11px "Yu Mincho","Hiragino Mincho ProN",serif';
  g.textAlign = "center";
  g.fillText("竜", 0, -16);
  g.textAlign = "start";
}
/** 頭を布で包んで見に来た、鼻の大きな恵印 */
function hanazo() {
  hito({ kinu: "#4f4a52", kesa: true });
  curve([[-3.6, -10.6], [-3.8, -15.4], [0, -17.6], [3.8, -15.4], [3.6, -10.6], [2.2, -14.6], [-2.2, -14.6]], "#f2ead6");
  oval(0, -12.1, 1.35, 1.25, "#e0614c", "#a8443a", 0.4);
  oval(-0.4, -12.5, 0.4, 0.3, "#f6b3a4");
  line([-0.8, -10.4], [0.8, -10.4], INK, 0.5);
}
/** 鯖を入れた籠を杖でかつぐ老人 */
function sabauri() {
  hito({ kinu: "#8a8f6a", kami: "#f4f0e6", hige: true });
  path([[-9, -5.4], [9.6, -13]], "#6b4a32", 1.5);
  ude("#8a8f6a", [-2, -8.8], [-5.6, -6.8]);
  for (const x of [5.4, 13]) line([9.2, -12.8], [x, -6.4], "#8a6240", 0.6);
  curve([[4, -6.6], [14.4, -6.6], [13, 0.4], [5.4, 0.4]], "#c9a25f");
  for (const [x, y] of [[6.6, -8], [9.6, -9], [12, -7.8]] as const) {
    curve([[x - 3, y], [x, y - 1.8], [x + 2.6, y], [x, y + 1.6]], "#5f87a8");
    poly([[x + 2.2, y], [x + 4, y - 1.6], [x + 4, y + 1.4]], "#4a6f8e", INK, 0.3);
    oval(x - 1.7, y - 0.3, 0.4, 0.4, KURO);
  }
}
/** 呼びとめる使い */
function yobu() {
  hito({ kinu: "#3f6f8f", kaburi: "tokin" });
  ude("#3f6f8f", [2, -9], [8, -12.6]);
}
/** 反物を売る人と、台に積んだ絹 */
function kinuuri() {
  box(-0.16, -0.12, 0.2, 0.14, 0, 4, "#a97b49", "#8a6240", "#cfa871");
  const c = ["#c9566e", "#e9b64f", "#6f9a8c", "#f2ead6", "#7a5a86"];
  c.forEach((k, i) => {
    const [x, y] = P(-0.1 + (i % 3) * 0.12, i < 3 ? 0.02 : -0.04, i < 3 ? 4 : 8);
    box(0, 0, 0.01, 0.01, 0, 0, k, k);
    poly([[x - 5, y - 1], [x + 4, y + 2.4], [x + 4, y - 1.6], [x - 5, y - 5]], k, INK, 0.5);
    oval(x + 4, y + 0.4, 1.4, 2, k, INK, 0.5);
  });
  zurasu(12, -6, () => hito({ kinu: "#a8683f", kaburi: "tokin", warai: true }));
}
/** 買った絹をひろげて、しょんぼりする人 */
function shonbori() {
  suwaru("#7f9aa8", "motodori");
  path([[-1.4, -9], [0, -9.5], [1.4, -9]], INK, 0.6);
  oval(4.2, -12.4, 0.8, 1.3, "#8fc3dc", INK, 0.3);
  poly([[-9, -4.4], [8.6, -4.4], [11, 2.6], [-11.4, 2.6]], "#e8d9ea", INK, 0.6);
  for (const x of [-5.6, -0.4, 5]) line([x, -4.2], [x * 1.22, 2.4], "#c3abc9", 0.6);
  for (const [x, y, r] of [[-4, -0.6, 1.5], [3.4, 0.6, 1.8], [6.6, -2.4, 1]] as const) oval(x, y, r, r * 0.6, "#8d7a5c", INK, 0.4);
  ude("#7f9aa8", [-3, -5.4], [-7.4, -4]);
  ude("#7f9aa8", [3, -5.4], [7, -4]);
}
/** 杖で毬を打つ人 */
function dakyu(kinu: string, s: 1 | -1) {
  oval(0, 0.4, 5, 2, KAGE);
  for (const [c, w] of [[INK, 3.2], ["#f3e2c4", 2.2]] as const) {
    line([-s * 2, -3], [-s * 4, 0], c, w);
    line([s * 2, -3], [s * 3.4, 0], c, w);
  }
  zurasu(0, -2, () => hito({ kinu, kaburi: "tokin", ukabu: true }));
  path([[s * 3.4, -10], [s * 10, -1.6], [s * 13, -2.6]], "#6b3d22", 1.6);
  ude(kinu, [s * 1.6, -10.6], [s * 5, -8]);
  ude(kinu, [-s * 1.6, -10.6], [s * 3.6, -9.6]);
}
function tama() {
  oval(0, 0, 3, 1.2, KAGE);
  oval(0, -2.6, 2.6, 2.6, "#c8402a", INK, 0.6);
  path([[-2.3, -3], [0, -1.8], [2.3, -3]], "#f7e3b0", 0.7);
}
/** 黒い雲と雷。k＝1 のとき光る */
function raiun(k: number) {
  if (k) path([[4, -52], [-2, -40], [3, -39], [-5, -24]], "#ffe27a", 2.4);
  for (const [x, y, r] of [[-24, -58, 12], [-8, -64, 15], [11, -62, 15], [27, -57, 11], [0, -55, 14]] as const) oval(x, y, r, r * 0.62, k ? "#6d7180" : "#5a5e6c");
  for (const [x, y, r] of [[-12, -67, 8], [9, -67, 9]] as const) oval(x, y, r, r * 0.5, k ? "#9fa3b2" : "#7a7e8c");
}
/** 鰻をさし出して笑う家持 */
function unagi() {
  hito({ kinu: "#93453d", kaburi: "tokin", warai: true });
  ude("#93453d", [2, -9], [7, -8.6]);
  curve([[4.4, -8.6], [15.6, -8.6], [13.8, -5.2], [6.2, -5.2]], "#a8744a");
  for (const [c, w] of [[INK, 3], ["#4b5a4e", 2.1]] as const) path([[6, -9], [8.4, -11.4], [11, -9.2], [13.4, -11.6], [16.4, -9.6]], c, w);
  oval(16.6, -9.8, 1.5, 1.2, "#4b5a4e", INK, 0.4);
  oval(17, -10.1, 0.35, 0.35, "#fff");
}
/** やせた石麻呂 */
function yase() {
  oval(0, 0.4, 3.6, 1.6, KAGE);
  poly([[-3, 0], [-1.3, -10.4], [1.3, -10.4], [3, 0]], "#8fa3a8", INK, 0.6);
  line([0, -10], [0, -0.4], "rgba(255,255,255,.55)", 0.8);
  for (const s of [-1, 1]) path([[s * 1, -9.4], [s * 3.6, -6], [s * 2.4, -3.6]], "#f7e0c4", 1);
  oval(0, -13.4, 2, 3.1, "#f5e3cb", INK);
  for (const s of [-1, 1]) {
    line([s * 0.4, -13.6], [s * 1.2, -13.5], INK, 0.6);
    path([[s * 1.5, -12.6], [s * 0.9, -11.8]], "#c9a27c", 0.5);
  }
  kaburiTokin(-1);
}
/** 鰻の入った桶 */
function oke() {
  oval(0, 1, 8, 2.8, KAGE);
  curve([[-7, -5], [7, -5], [6, 1.6], [-6, 1.6]], "#b98a55");
  oval(0, -5, 6.8, 2.3, "#7fb0c4", INK, 0.6);
  for (const y of [-5.4, -4.4]) path([[-4.4, y], [-1.6, y - 0.8], [1.2, y + 0.6], [4.4, y - 0.4]], "#4b5a4e", 1.1);
}
// ---- 文学史の棚をうめる12件の人や物（2026-12-20） ----
/** 店先の簾と、その向こうに透けて見える女の人 */
function sukikage() {
  const S = (u: number, z: number): Pt => P(u, 0, z);
  poly([S(-0.34, 2), S(0.34, 2), S(0.34, 27), S(-0.34, 27)], "#f7e6b8", INK, 0.7);
  oku(S(0, 3), 1.1, () => hito({ kinu: "#c9566e", nagagami: true, ukabu: true }));
  poly([S(-0.32, 4), S(0.32, 4), S(0.32, 25), S(-0.32, 25)], "rgba(169,180,108,.42)", INK, 0.5);
  for (let z = 6; z < 25; z += 2.2) line(S(-0.32, z), S(0.32, z), "rgba(70,84,36,.5)", 0.5);
  for (const u of [-0.18, 0.18]) line(S(u, 4), S(u, 25), "#8f3f36", 0.9);
  for (const u of [-0.34, 0.34]) line(S(u, 0), S(u, 28), C.ki, 1.9);
  line(S(-0.37, 28), S(0.37, 28), C.ki, 2.4);
}
/** 文をさし出す男 */
function fumi() {
  hito({ kinu: "#7a5a86", kaburi: "eboshi" });
  ude("#7a5a86", [-2, -9], [-7, -10.6]);
  poly([[-11.6, -13.4], [-7.4, -12.6], [-7.8, -9.2], [-12, -10]], "#fffdf6", INK, 0.5);
  line([-10.6, -12.4], [-10.9, -10.6], "#7c7368", 0.5);
  line([-9.2, -12.1], [-9.5, -10.3], "#7c7368", 0.5);
}
/** 畳を敷いた、屋根を開けて見せる部屋 */
function tatami() {
  akeru("#e9d8a6");
  for (const k of [-0.3, 0, 0.3]) line(P(k, -0.44), P(k, 0.44), "#7c8b57", 1.5);
}
/** 簾に「物忌」の札をかけた縁 */
function monoimi() {
  const S = (u: number, z: number): Pt => P(u, 0, z);
  poly([S(-0.34, 2), S(0.34, 2), S(0.34, 27), S(-0.34, 27)], "#b3bc78", INK, 0.7);
  for (let z = 4; z < 27; z += 1.9) line(S(-0.34, z), S(0.34, z), "rgba(70,84,36,.5)", 0.5);
  for (const u of [-0.18, 0.18]) line(S(u, 2), S(u, 27), "#8f3f36", 0.9);
  for (const u of [-0.34, 0.34]) line(S(u, 0), S(u, 28), C.ki, 1.9);
  line(S(-0.37, 28), S(0.37, 28), C.ki, 2.4);
  poly([S(-0.07, 8), S(0.09, 8), S(0.09, 22), S(-0.07, 22)], "#fffdf6", INK, 0.6);
  const [x, y] = S(0.01, 15);
  g.save();
  g.transform(1, 0.5, 0, 1, x, y);
  g.fillStyle = INK;
  g.font = '900 5.4px "Yu Mincho","Hiragino Mincho ProN",serif';
  g.textAlign = "center";
  g.fillText("物", 0, -0.8);
  g.fillText("忌", 0, 5);
  g.restore();
}
/** 文を持ったまま帰る使い */
function tsukai() {
  hito({ kinu: "#b98a45", kaburi: "eboshi" });
  ude("#b98a45", [2, -9], [6.4, -8.6]);
  poly([[6, -12.4], [10.6, -11.6], [10.2, -7.6], [5.6, -8.4]], "#fffdf6", INK, 0.5);
  line([7.4, -11.2], [7.1, -9.2], "#7c7368", 0.5);
  line([8.9, -10.9], [8.6, -8.9], "#7c7368", 0.5);
}
/** 方違えの夜、客に衣をかける主人 */
function kinukase() {
  tatami();
  box(-0.4, -0.14, -0.24, 0.02, 0, 5, "#b3472f", "#8f3726", "#c9634a");
  oku(P(0.14, -0.24), 1.2, () => hito({ kinu: "#6f5a3c", kaburi: "eboshi" }));
  // 広げた薄い衣（客の後ろから肩へ）
  const [x, y] = P(0.12, -0.05);
  curve([[x - 15, y - 13], [x - 6, y - 17], [x + 6, y - 17], [x + 15, y - 13], [x + 13, y - 5], [x + 6, y - 8], [x, y - 7], [x - 6, y - 8], [x - 13, y - 5]], "rgba(214,232,214,.82)", INK, 0.6);
  for (const u of [-6, 0, 6]) line([x + u, y - 15.5], [x + u * 1.15, y - 8], "rgba(90,120,96,.5)", 0.5);
  for (const u of [-5, 5]) oval(x + u, y - 16.6, 1.1, 1.1, KAO, INK, 0.4);
  oku(P(0.1, 0.14), 1.25, () => suwaru("#46597f", "kanmuri"));
}
/** 時の簡（時刻の札）に杭をさし、声を上げる役人 */
function jisou() {
  line([9, 2], [9, -27], "#6b4a30", 2);
  poly([[3, -27], [15, -27], [15, -9], [3, -9]], "#f3e6c4", INK, 0.8);
  for (let i = 0; i < 4; i++) {
    line([3.6, -23 + i * 4.2], [14.4, -23 + i * 4.2], "rgba(91,70,54,.45)", 0.4);
    if (i < 3) line([6, -24.6 + i * 4.2], [9.6, -24.6 + i * 4.2], INK, 0.9);
  }
  line([11.8, -16.4], [17.4, -18], "#b3472f", 1.5);
  hito({ kinu: "#3f5570", kaburi: "kanmuri", warai: true });
  ude("#3f5570", [2, -9], [8.6, -14.6]);
  g.beginPath();
  g.moveTo(-6, -17);
  g.quadraticCurveTo(-12, -8, -6, 1);
  g.strokeStyle = "#6b3d22";
  g.lineWidth = 1.2;
  g.stroke();
  line([-6, -17], [-6, 1], "#efe6d0", 0.5);
}
/** 夜も縫い物をする姫君と、せき立てる継母 */
function nuihime() {
  tatami();
  // たたんだ着物の山
  ["#c9788a", "#6f9a8c", "#e9b64f"].forEach((c, k) => box(-0.36, -0.06, -0.18, 0.1, k * 3.4, k * 3.4 + 3.4, c, c, c));
  oku(P(0.22, -0.22), 1.15, () => {
    hito({ kinu: "#7d3f4a", nagagami: true });
    ude("#7d3f4a", [-2, -9], [-7.6, -7.4]);
  });
  oku(P(0.02, 0.1), 1.25, () => suwaru("#cbb994", "kami"));
  const [x, y] = P(0.06, 0.2);
  curve([[x - 15, y - 1], [x - 8, y - 7], [x + 3, y - 6], [x + 14, y - 1], [x + 6, y + 5], [x - 8, y + 5]], "#46597f");
  path([[x - 9, y - 1], [x, y - 3], [x + 8, y]], "rgba(255,255,255,.6)", 0.9);
  path([[x + 1, y - 4], [x + 6, y - 11]], "#fffdf6", 0.7);
  oval(x + 1.4, y - 5, 1.3, 1.2, KAO, INK, 0.4);
  oval(x - 5, y - 4.6, 1.3, 1.2, KAO, INK, 0.4);
}
/** 門をたたく男 */
function tataku() {
  hito({ kinu: "#46597f", kaburi: "kanmuri" });
  ude("#46597f", [-2, -9], [-6.4, -13.6]);
  for (const [a, b] of [[-9, -17], [-10.6, -14], [-9.6, -11]] as const) line([a, b], [a - 2.2, b - 0.8], "#e9a93a", 0.8);
}
/** 縁にすわって庭をながめる女の人 */
function hashii() {
  const S = (u: number, z: number): Pt => P(u, -0.2, z);
  box(-0.36, -0.24, 0.36, 0.18, 0, 5, "#c99a62", "#a97b49", "#dcb883");
  poly([S(-0.36, 5), S(0.36, 5), S(0.36, 28), S(-0.36, 28)], "#f1dfb2", INK, 0.6);
  poly([S(-0.36, 7), S(-0.1, 7), S(-0.1, 27), S(-0.36, 27)], "#a9b46c", INK, 0.5);
  for (let z = 9; z < 27; z += 1.8) line(S(-0.36, z), S(-0.1, z), "rgba(70,84,36,.5)", 0.45);
  for (const u of [-0.36, -0.1, 0.36]) line(S(u, 5), S(u, 28), C.ki, 1.6);
  line(S(-0.38, 28), S(0.38, 28), C.ki, 2.2);
  oku(P(0.1, 0, 5), 1.15, () => suwaru("#8c7a9c", "kami"));
}
/** 白い花の橘の枝を持ってきた少年 */
function tachibana() {
  g.save();
  g.scale(0.9, 0.9);
  hito({ kinu: "#7fa07a" });
  curve([[-3, -12.4], [-2.8, -16], [0, -16.8], [2.8, -16], [3, -12.4], [1.6, -14.6], [-1.6, -14.6]], KURO, null);
  path([[2.4, -14], [4.4, -10.6]], KURO, 1.6);
  ude("#7fa07a", [-2, -9], [-6.4, -10]);
  path([[-5.4, -7], [-8, -14], [-11.6, -19]], "#5c4030", 1.1);
  for (const [x, y] of [[-6.6, -13.4], [-9.8, -13], [-8, -17], [-12, -16.4], [-12.6, -20], [-9.4, -20]]) oval(x, y, 2.2, 1.2, "#4d7a4a", "#33553a", 0.3);
  for (const [x, y] of [[-8.4, -14.8], [-11, -18.2], [-10.8, -14.4]]) {
    for (let i = 0; i < 5; i++) oval(x + Math.cos(i * 1.257) * 1.2, y + Math.sin(i * 1.257) * 1.1, 0.8, 0.8, "#fffdf6", "#c9bfa4", 0.2);
    oval(x, y, 0.6, 0.6, "#e9b64f");
  }
  g.restore();
}
/** 色づいた木 */
function momiji() {
  oval(0, 0.6, 12, 3.4, KAGE);
  path([[0, 1], [-1, -10], [0.6, -20]], "#5c4030", 3);
  path([[-0.6, -11], [-8, -20]], "#5c4030", 1.6);
  path([[0, -14], [8, -22]], "#5c4030", 1.6);
  for (const [x, y, r, c] of [[-10, -22, 7.4, "#c9582f"], [10, -23, 7.8, "#d98a34"], [0, -21, 8, "#b8432c"], [-5, -31, 7.4, "#dd9b3c"], [6, -31, 7.4, "#c9582f"]] as const) {
    oval(x, y + 1.4, r, r * 0.66, "rgba(110,50,30,.45)");
    oval(x, y, r, r * 0.64, c);
    oval(x - r * 0.24, y - r * 0.2, r * 0.5, r * 0.28, "rgba(255,226,160,.4)");
  }
  for (const [x, y] of [[-8, -3], [5, -5], [10, -1], [-3, 0]]) oval(x, y, 0.9, 0.6, "#c9582f");
}
/** 経をよむ僧。経の巻物をひろげる */
function dokyo() {
  oval(0, 0.6, 7, 2.2, KAGE);
  curve([[-6.8, 0], [-4.8, -6.4], [0, -8.4], [4.8, -6.4], [6.8, 0], [0, 1.4]], "#4f4a52");
  oval(0, -11.2, 2.9, 3.1, KAO, INK);
  line([-1.7, -11], [-0.6, -10.9], INK, 0.6);
  line([0.6, -10.9], [1.7, -11], INK, 0.6);
  oval(0, -9.3, 0.7, 0.7, "#a8443a");
  path([[-3, -7], [3.6, -2.6]], "#b08a3c", 1.5);
  poly([[-5, -4.6], [5, -4.6], [5.6, -1.6], [-5.6, -1.6]], "#f7ecc8", INK, 0.5);
  for (const x of [-3.4, -1.2, 1.2, 3.4]) line([x, -4], [x, -2.2], "#7c7368", 0.5);
}
/** 五十日の祝い。几帳を引いて女房たちをのぞく公任 */
function ika() {
  tatami();
  // 祝いの膳と、小さな餅
  box(-0.34, 0.12, -0.14, 0.3, 0, 4, "#8f3f36", "#6f2f28", "#b25a4c");
  for (const [u, v] of [[-0.29, 0.17], [-0.21, 0.17], [-0.25, 0.24]] as const) oval(...P(u, v, 4.6), 2, 1.3, "#fffdf6", "#c9bfa4", 0.4);
  oku(P(0.26, -0.3), 1.1, () => suwaru("#b65577", "kami"));
  oku(P(0.38, -0.06), 1.1, () => suwaru("#6f8f73", "kami"));
  const K = (v: number, z: number): Pt => P(0.08, v - 0.14, z);
  for (const [v, c] of [[-0.3, "#d9a0a8"], [-0.12, "#f6ead2"], [0.06, "#d9a0a8"], [0.24, "#f6ead2"]] as const)
    poly([K(v, 1), K(v + 0.18, 1), K(v + 0.18, 17), K(v, 17)], c, INK, 0.5);
  line(K(-0.34, 18), K(0.46, 18), "#4a3226", 1.8);
  oku(P(-0.1, -0.08), 1.2, () => {
    hito({ kinu: "#46597f", kaburi: "kanmuri", warai: true });
    ude("#46597f", [2, -9], [7.6, -12.4]);
  });
  oku(P(0.3, 0.26), 1.1, () => suwaru("#93453d", "kanmuri"));
}
/** 鎧の武士 */
function yoroi(kabuto: boolean) {
  hito({ kinu: "#e9dfc8", kaburi: kabuto ? undefined : "eboshi" });
  poly([[-3.4, -10.6], [3.4, -10.6], [5, -3.4], [-5, -3.4]], "#a33d33", INK, 0.6);
  for (const y of [-8.8, -7, -5.2]) line([-3.9 - (y + 8.8) * 0.25, y], [3.9 + (y + 8.8) * 0.25, y], "#e7c46a", 0.7);
  for (const s of [-1, 1]) poly([[s * 3, -10.8], [s * 6.6, -9.4], [s * 6.8, -5], [s * 3.8, -6]], "#8f3029", INK, 0.5);
  if (!kabuto) return;
  curve([[-4.4, -12.4], [-3.6, -17], [0, -18.6], [3.6, -17], [4.4, -12.4], [0, -14.8]], "#4a4650");
  path([[-1, -16.4], [-3.6, -21.4]], "#e0b040", 1.1);
  path([[1, -16.4], [3.6, -21.4]], "#e0b040", 1.1);
}
/** 歌の巻物をさし出す忠度 */
function makimono() {
  yoroi(false);
  ude("#e9dfc8", [-3, -8.6], [-8, -9]);
  poly([[-13.4, -11.4], [-7, -10], [-7, -7.4], [-13.4, -8.8]], "#f7ecc8", INK, 0.6);
  for (const x of [-13.4, -7]) line([x, x === -7 ? -10.8 : -12.2], [x, x === -7 ? -6.6 : -8], "#6b4632", 1.2);
}
/** 長刀を持つ供の武士 */
function musha() {
  path([[7, 1], [7, -24]], "#6b3d22", 1.3);
  curve([[6.4, -24], [6.2, -30], [9.4, -33], [8, -26]], "#c9d2d6", INK, 0.5);
  yoroi(true);
}
/** 空へ矢をつがえる頼政 */
function yorimasa() {
  yoroi(false);
  zurasu(1, -11, () => {
    g.rotate(-1.05);
    path([[-3, 0], [8, 0]], "#e9dfc8", 2.2);
    g.beginPath();
    g.moveTo(6, -11);
    g.quadraticCurveTo(13.4, 0, 6, 11);
    g.strokeStyle = "#6b3d22";
    g.lineWidth = 1.3;
    g.stroke();
    path([[6, -11], [-2, 0], [6, 11]], "#efe6d0", 0.5);
    path([[-2, 0], [14, 0]], "#4a3226", 0.8);
    poly([[14, -1.4], [17, 0], [14, 1.4]], "#c9d2d6", INK, 0.3);
  });
}
/** 御殿をおおう黒い雲と、中の怪物。頭は猿、手足は虎、尾は蛇 */
function nue() {
  for (const [x, y, r] of [[-34, -52, 13], [-18, -60, 17], [4, -62, 19], [26, -58, 16], [40, -50, 11], [0, -48, 20]] as const) oval(x, y, r, r * 0.6, "#4a4d5c");
  // 蛇の尾
  path([[17, -55], [26, -62], [32, -56], [38, -63]], INK, 4);
  path([[17, -55], [26, -62], [32, -56], [38, -63]], "#6f8f4a", 2.8);
  oval(38.6, -64, 2.6, 2, "#6f8f4a", INK, 0.5);
  oval(39.4, -64.6, 0.5, 0.5, "#fff");
  // 狸の胴
  curve([[-14, -52], [-12, -62], [4, -64], [18, -60], [20, -50], [4, -46]], "#7d6248");
  // 虎の足
  for (const [x, y] of [[-10, -48], [-2, -46], [9, -46], [16, -48]] as const) {
    path([[x, y - 4], [x - 1.4, y + 5]], INK, 5.4);
    path([[x, y - 4], [x - 1.4, y + 5]], "#e0a044", 4.2);
    for (const k of [0, 3]) line([x - 2.4, y - 1 + k], [x + 1.4, y - 0.2 + k], KURO, 0.9);
  }
  // 猿の顔
  oval(-16, -62, 7, 6.6, "#7a5238", INK, 0.6);
  oval(-16.6, -60.8, 4.8, 4.6, "#d98a6e");
  for (const x of [-18.6, -14.6]) {
    oval(x, -62, 1.3, 1.4, "#ffe27a", INK, 0.4);
    oval(x, -62, 0.5, 0.8, KURO);
  }
  path([[-18.4, -57.8], [-16.6, -58.6], [-14.6, -57.8]], KURO, 0.8);
  for (const [x, y, r] of [[-28, -46, 12], [8, -40, 13], [30, -46, 12], [-8, -40, 10]] as const) oval(x, y, r, r * 0.46, "rgba(92,96,112,.92)");
}
/** 縁で篳篥を吹く敦兼と、簾の内で聞く妻。庭に白菊 */
function hichiriki() {
  const S = (u: number, z: number): Pt => P(u, -0.2, z);
  box(-0.44, -0.24, 0.44, 0.16, 0, 5, "#c99a62", "#a97b49", "#dcb883");
  poly([S(-0.44, 5), S(0.44, 5), S(0.44, 29), S(-0.44, 29)], "#5b4636", INK, 0.6);
  poly([S(0.06, 7), S(0.42, 7), S(0.42, 28), S(0.06, 28)], "#f1dfb2", INK, 0.5);
  oku(S(0.24, 7), 1.05, () => hito({ kinu: "#c9566e", nagagami: true, ukabu: true }));
  for (const [a, b, c] of [[-0.44, 0.06, "#a9b46c"], [0.06, 0.42, "rgba(169,180,108,.4)"]] as const) {
    poly([S(a, 7), S(b, 7), S(b, 28), S(a, 28)], c, INK, 0.5);
    for (let z = 9; z < 28; z += 2) line(S(a, z), S(b, z), "rgba(70,84,36,.5)", 0.45);
  }
  for (const u of [-0.44, 0.06, 0.44]) line(S(u, 5), S(u, 29), C.ki, 1.7);
  line(S(-0.46, 29), S(0.46, 29), C.ki, 2.3);
  oku(P(-0.14, -0.02, 5), 1.2, () => {
    suwaru("#46597f", "kanmuri");
    path([[-4.6, -4], [-2.4, -6.4], [-1.4, -7.4]], "#46597f", 2);
    path([[0, -9], [-5, -3.6]], "#6b3d22", 1.7);
    oval(-2.6, -6.2, 0.9, 0.9, KAO, INK, 0.3);
  });
  // ませ垣と白菊
  for (let i = 0; i <= 8; i++) line(P(-0.4 + i * 0.1, 0.36), P(-0.4 + i * 0.1, 0.36, 8), "#8a6a42", 1.1);
  for (const z of [3, 6.4]) line(P(-0.42, 0.36, z), P(0.42, 0.36, z), "#a5834f", 1);
  for (const [u, z] of [[-0.36, 9], [-0.25, 11], [-0.13, 9.4], [0, 11], [0.12, 9], [0.25, 11], [0.36, 9.4]] as const) {
    const [x, y] = P(u, 0.36, z);
    line([x, y], P(u, 0.36, 1), "#5c8a58", 1);
    oval(x, y, 2.9, 2.5, "#fffdf6", "#b9a9bd", 0.5);
    oval(x, y, 1, 0.9, "#e9c65a");
  }
}
/** あれはてた倉。奥の暗がりに鬼の目 */
function kura() {
  box(-0.32, -0.26, 0.32, 0.22, 0, 24, "#8f7355", "#6f573e");
  for (const z of [5, 10, 15, 20]) {
    line(P(-0.32, 0.22, z), P(0.32, 0.22, z), "#5f4a35", 0.8);
    line(P(0.32, 0.22, z), P(0.32, -0.26, z), "#57432f", 0.8);
  }
  const S = (u: number, z: number): Pt => P(u, 0.22, z);
  poly([S(-0.17, 1), S(0.17, 1), S(0.17, 20), S(-0.17, 20)], "#1f1a1c", INK, 0.7);
  for (const u of [-0.06, 0.06]) {
    const [x, y] = S(u, 14.6);
    oval(x, y, 2.1, 1.6, "#ffd24a", "#c8402a", 0.8);
    oval(x, y, 0.6, 1.2, "#7a1f16");
  }
  path([S(-0.07, 9), S(-0.03, 8), S(0.01, 9), S(0.05, 8), S(0.08, 9)], "#fffdf6", 1.1);
  curve([S(-0.14, 1), S(-0.06, 5), S(0.06, 4), S(0.1, 1)], "#d98aa0", INK, 0.4);
  // 開いた戸
  poly([S(0.17, 1), P(0.3, 0.36, 1), P(0.3, 0.36, 19), S(0.17, 20)], "#7a6046", INK, 0.6);
  roof(-0.4, -0.34, 0.4, 0.3, 24, 13, "x", 0, "#8d7f66", "#6f634e", { n: 6 });
  curve([[-12, -34], [-5, -38], [0, -32], [-7, -29]], "#3a2d22", null);
}
/** 弓と矢を負い、戸口を守る男 */
function mamoru() {
  for (const k of [-1, 0.6, 2.2]) {
    line([3 + k, -6], [6.4 + k, -19], "#6b4632", 0.8);
    path([[6 + k, -17.4], [6.6 + k, -20]], "#fffdf6", 1.6);
  }
  poly([[2.4, -9], [6.4, -8], [5.4, -2.6], [1.6, -3.6]], "#6b3d22", INK, 0.5);
  hito({ kinu: "#e9dfc8", kaburi: "eboshi" });
  ude("#e9dfc8", [-2, -9], [-6.8, -8.6]);
  g.beginPath();
  g.moveTo(-5, -22);
  g.quadraticCurveTo(-11.6, -10, -5, 3);
  g.strokeStyle = "#6b3d22";
  g.lineWidth = 1.3;
  g.stroke();
  path([[-5, -22], [-5, 3]], "#efe6d0", 0.5);
}
/** 墨で顔が真っ黒になった平中と、屏風のかげで笑う妻 */
function soranaki() {
  tatami();
  oku(P(0.16, -0.28), 1.15, () => hito({ kinu: "#b65577", nagagami: true, warai: true }));
  const B = (u: number, z: number): Pt => P(u, -0.14 + (Math.round((u + 0.06) * 10) % 2 ? 0.05 : -0.02), z);
  for (const [i, c] of ["#e9c98a", "#dcb46a", "#e9c98a"].entries()) {
    const u = 0.04 + i * 0.14;
    poly([B(u, 0), B(u + 0.14, 0), B(u + 0.14, 12), B(u, 12)], c, "#6b4632", 0.8);
    path([B(u + 0.03, 3), B(u + 0.06, 7), B(u + 0.1, 5)], "#5f8f73", 1.4);
  }
  oku(P(-0.16, 0.06), 1.45, () => {
    suwaru("#7a5a86", "motodori");
    oval(0, -10.6, 2.7, 2.9, "#2b2422");
    for (const x of [-1.2, 1.2]) {
      oval(x, -10.9, 0.95, 0.9, "#fffdf6");
      oval(x, -10.9, 0.35, 0.4, "#2b2422");
    }
    curve([[2.4, -5.6], [6, -3], [5, 0.4], [1.6, -1]], "#2b2422", null);
    ude("#7a5a86", [-2.6, -5.6], [-6, -7.6]);
    oval(-7.6, -9.4, 2.7, 3, "#dfe7ea", "#8a6240", 0.9);
  });
  // ひもの付いた硯瓶と、こぼれた墨
  const [x, y] = P(-0.02, 0.3);
  oval(x + 7, y + 1.4, 5, 1.6, "#2b2422");
  curve([[x - 3, y - 4], [x + 3, y - 4], [x + 4, y + 1], [x, y + 2], [x - 4, y + 1]], "#8fb0a8");
  path([[x - 2, y - 4.4], [x - 1, y - 8], [x + 5, y - 9], [x + 9, y - 5]], "#b8463a", 0.9);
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
const hitoLike = (fn: () => void): E1 => [HB, fn];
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
  uma: [[-21, -34, 17, 5], () => uma()] as E1,
  karauma: [[-21, -28, 17, 5], () => uma(false)] as E1,
  kuge4: hitoE({ kinu: "#5d7a52", kaburi: "eboshi" }),
  kuge5: hitoE({ kinu: "#7a5a86", kaburi: "kanmuri" }),
  okina3: hitoE({ kinu: "#8b8172", kami: "#f4f0e6", kaburi: "eboshi", hige: true }),
  mushihime: [[-9, -24, 12, 5], mushihime] as E1,
  mushikago: [[-16, -18, 16, 9], mushikago] as E1,
  sodehiki: [[-22, -40, 32, 20], sodehiki] as E1,
  inuhiku: [[-22, -24, 16, 5], inuhiku] as E1,
  oriru: [[-8, -46, 12, 5], oriru] as E1,
  meijin: [[-10, -24, 9, 5], meijin] as E1,
  bannin: [[-9, -20, 10, 5], bannin] as E1,
  tomosu: [[-30, -44, 30, 14], () => tomoshi(1)] as E1,
  heya: [[-56, -42, 56, 32], heya] as E1,
  yomu: [[-16, -17, 14, 6], yomu] as E1,
  taimatsu: [[-22, -42, 22, 4], taimatsu] as E1,
  ume: [[-20, -38, 20, 5], ume] as E1,
  michizane: [[-11, -24, 9, 5], michizane] as E1,
  motosuke: [[-10, -24, 11, 5], motosuke] as E1,
  hirou: [[-13, -24, 9, 5], hirou] as E1,
  hikari: [[-28, -36, 28, 20], hikari] as E1,
  shinobu: [[-9, -24, 9, 5], shinobu] as E1,
  harakara: [[-34, -48, 34, 28], harakara] as E1,
  kakine: [[-20, -24, 20, 10], kakine] as E1,
  mikado: [[-12, -36, 20, 5], mikado] as E1,
  yomite: [[-10, -24, 10, 5], yomite] as E1,
  tamamo: [[-15, -8, 15, 8], tamamo] as E1,
  fuda: [[-9, -32, 9, 4], fuda] as E1,
  hanazo: hitoLike(hanazo),
  sabauri: [[-11, -24, 18, 5], sabauri] as E1,
  yobu: [[-9, -24, 11, 5], yobu] as E1,
  kinuuri: [[-20, -34, 24, 14], kinuuri] as E1,
  shonbori: [[-14, -22, 14, 5], shonbori] as E1,
  dakyu: [[-9, -28, 16, 5], () => dakyu("#b65560", 1)] as E1,
  dakyu2: [[-16, -28, 9, 5], () => dakyu("#3f6f8f", -1)] as E1,
  tama: [[-5, -8, 5, 3], tama] as E1,
  unagi: [[-9, -24, 20, 5], unagi] as E1,
  yase: hitoLike(yase),
  oke: [[-10, -10, 10, 5], oke] as E1,
  nara: hitoE({ kinu: "#3f6f8f", kaburi: "tokin" }),
  nara2: hitoE({ kinu: "#93453d", kaburi: "tokin" }),
  nara3: hitoE({ kinu: "#6f8f5a", kaburi: "tokin" }),
  naraon: hitoE({ kinu: "#c9566e", mage: true }),
  naraon2: hitoE({ kinu: "#e0a94a", mage: true }),
  koniwa: [[-60, -48, 60, 32], koniwa] as E1,
  utaawase: [[-56, -50, 56, 32], utaawase] as E1,
  misu: [[-40, -56, 44, 26], misu] as E1,
  keru: [[-12, -26, 14, 5], () => keru("#7a5a86", 1)] as E1,
  keru2: [[-14, -26, 12, 5], () => keru("#5d7a52", -1)] as E1,
  sakura: [[-22, -44, 22, 6], sakura] as E1,
  sukikage: [[-22, -42, 22, 14], sukikage] as E1,
  fumi: [[-14, -24, 9, 5], fumi] as E1,
  nuihime: [[-56, -36, 56, 32], nuihime] as E1,
  tataku: [[-14, -24, 9, 5], tataku] as E1,
  hashii: [[-32, -46, 32, 26], hashii] as E1,
  tachibana: [[-16, -24, 9, 5], tachibana] as E1,
  momiji: [[-22, -42, 22, 6], momiji] as E1,
  dokyo: [[-9, -17, 9, 4], dokyo] as E1,
  ika: [[-56, -36, 56, 32], ika] as E1,
  makimono: [[-16, -24, 9, 5], makimono] as E1,
  musha: [[-9, -36, 12, 5], musha] as E1,
  yorimasa: [[-9, -32, 22, 5], yorimasa] as E1,
  nue: [[-50, -76, 54, -32], nue] as E1,
  hichiriki: [[-46, -54, 46, 32], hichiriki] as E1,
  kura: [[-48, -62, 48, 34], kura] as E1,
  mamoru: [[-12, -26, 12, 6], mamoru] as E1,
  soranaki: [[-56, -40, 56, 32], soranaki] as E1,
  monoimi: [[-30, -50, 30, 22], monoimi] as E1,
  tsukai: [[-12, -26, 14, 6], tsukai] as E1,
  kinukase: [[-56, -44, 56, 32], kinukase] as E1,
  jisou: [[-16, -32, 22, 6], jisou] as E1,
  ajiro: [KB, () => kuruma(true)] as E1,
  birouge: [KB, () => kuruma(false)] as E1,
};
export type Sugata = keyof typeof E | "onna" | "onna2" | "otoko" | "warawa" | "ushiguruma" | "inuo" | "honoo" | "nimochi" | "yurameku" | "ayakashi" | "mari" | "raiun";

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
    case "nimochi":
      return hitoSprite(0, 0);
    // 灯りが弱まって消えかけると、女の姿が濃くなる
    case "yurameku": {
      const k = [0, 0, 0, 1, 2, 3, 3, 2][Math.floor(t * 1.6) % 8];
      return made(`yurameku${k}`, [-30, -44, 30, 14], () => tomoshi([1, 0.7, 0.4, 0.12][k]));
    }
    case "raiun": {
      const k = t === 0 || Math.floor(t * 3) % 7 === 0 ? 1 : 0;
      return made(`raiun${k}`, [-42, -78, 42, -20], () => raiun(k));
    }
    case "mari": {
      const k = [17, 16, 12, 6, 1, 6, 12, 16][Math.floor(t * 7) % 8];
      return made(`mari${k}`, [-5, -27, 5, 3], () => mari(k));
    }
    case "ayakashi": {
      const k = [1, 1, 1, 2, 3, 4, 4, 3][Math.floor(t * 1.6) % 8];
      return made(`ayakashi${k}`, [-16, -34, 16, 8], () => ayakashi(0.2 + k * 0.17));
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
/** 山里の庵：草ぶきの小さな家と、竹の簀子・閼伽棚・低い垣 */
export const IORI_E: Art = art("iori", [-60, -62, 60, 40], () => {
  oval(0, 4, 44, 20, KAGE);
  box(-0.3, -0.3, 0.3, 0.3, 0, 3, "#8f643d", "#6b4a32");
  box(-0.28, -0.28, 0.28, 0.28, 3, 19, "#d8c08e", "#b99f6a");
  poly([P(-0.1, 0.28, 3), P(0.12, 0.28, 3), P(0.12, 0.28, 16), P(-0.1, 0.28, 16)], "#5a4636", INK, 0.6);
  poly([P(0.28, 0.08, 8), P(0.28, -0.12, 8), P(0.28, -0.12, 15), P(0.28, 0.08, 15)], "#fffbe6", INK, 0.6);
  box(-0.28, 0.3, 0.28, 0.42, 1, 3.4, "#b9a55c", "#8f7f3c", "#cdbb74");
  roof(-0.4, -0.4, 0.4, 0.42, 19, 19, "x", 0.1, C.kaya, C.kayaD, { n: 6, rw: 2.4 });
  box(-0.44, 0.36, -0.34, 0.5, 5, 7, "#b07f4e", "#8a5a34", "#c99a62");
  for (const u of [-0.44, -0.34]) line(P(u, 0.5, 0), P(u, 0.5, 5), "#6b4a32", 1.2);
  for (let u = -0.5; u <= 0.5; u += 0.1) line(P(u, 0.66, 0), P(u, 0.66, 6), "#8a6240", 1.2);
  line(P(-0.52, 0.66, 4.4), P(0.52, 0.66, 4.4), "#8a6240", 1.1);
});
/** 木登りの話の、幹の高い木 */
export const TAKAGI: Art = art("takagi", [-34, -98, 34, 8], () => {
  oval(0, 1, 13, 4, KAGE);
  path([[0, 1], [-0.6, -30], [1, -62]], "#6b4a32", 6);
  path([[-1.4, 0], [-2, -30], [-0.4, -60]], "#8a6444", 1.6);
  path([[0, -42], [-15, -56]], "#6b4a32", 2.8);
  path([[0, -48], [16, -62]], "#6b4a32", 2.8);
  path([[0, -36], [11, -45]], "#6b4a32", 2.8);
  for (const [x, y, r] of [[-17, -60, 11], [17, -65, 12], [12, -48, 7], [0, -74, 15], [-9, -82, 10], [9, -84, 10]] as const) {
    oval(x, y + 2, r, r * 0.72, "#54744f");
    oval(x, y, r, r * 0.7, "#6f8d62");
    oval(x - r * 0.25, y - r * 0.25, r * 0.5, r * 0.3, "#89a674");
  }
});
/** 竹やぶの竹 */
export const TAKE: Art = art("take", [-22, -62, 22, 6], () => {
  for (const [x, h, k] of [[-11, 44, -3], [-6, 54, -1], [0, 50, 1], [5, 57, 2], [10, 46, 4]] as const) {
    path([[x, 1], [x + k * 0.4, -h * 0.5], [x + k, -h]], "#7c9a4c", 2);
    for (let i = 1; i < 6; i++) line([x - 1 + (k * i) / 8, (-h * i) / 6], [x + 1 + (k * i) / 8, (-h * i) / 6], "#4f6b34", 0.7);
    for (let i = 0; i < 7; i++) {
      const y = -h + i * 5,
        s = i % 2 ? 1 : -1;
      path([[x + k * (1 - i * 0.1), y], [x + k + s * 6, y + 2.6]], i % 3 ? "#8fb05c" : "#6f9148", 1.7);
    }
  }
});
/** 中川に渡した板の橋（東西） */
export const HASHI: Art = art("hashi", [-16, -10, 16, 12], () => {
  box(-0.14, -0.13, 0.14, 0.13, 0, 2.4, "#a97b49", "#8a6240", "#cfa871");
  for (const y of [-0.13, 0.13]) line(P(-0.14, y, 6), P(0.14, y, 6), "#8a6240", 1.2);
  for (const x of [-0.13, 0.13]) for (const y of [-0.13, 0.13]) line(P(x, y, 2), P(x, y, 7), "#8a6240", 1.3);
});
/** 板ぶきの門。dir は塀の向き */
export const ITAMON = (dir: "x" | "y"): Art =>
  art(`mon${dir}`, [-24, -52, 24, 14], () => {
    const X = dir === "x";
    // X＝東西の塀の門。南北の塀なら縦横を入れかえる
    const muki = (w: number, d: number): readonly [number, number] => (X ? [w, d] : [d, w]);
    for (const u of [-0.17, 0.17]) {
      const [cx, cy] = muki(u, 0);
      box(cx - 0.035, cy - 0.035, cx + 0.035, cy + 0.035, 0, 25, "#8a6240", "#6b4a32");
    }
    const [w, d] = muki(0.27, 0.13);
    roof(-w, -d, w, d, 25, 7, dir, 0, C.hiwada, C.hiwadaD, { n: 5, rw: 1.8 });
  });
/** 扉を閉じた板ぶきの門（東西の塀） */
export const TOJIMON: Art = art("tojimon", [-24, -52, 24, 14], () => {
  for (const u of [-0.17, 0.17]) box(u - 0.035, -0.035, u + 0.035, 0.035, 0, 25, "#8a6240", "#6b4a32");
  poly([P(-0.135, 0, 1), P(0.135, 0, 1), P(0.135, 0, 24), P(-0.135, 0, 24)], "#a97c50", INK, 0.7);
  for (const u of [-0.09, -0.045, 0.045, 0.09]) line(P(u, 0, 1), P(u, 0, 24), "rgba(70,44,24,.4)", 0.5);
  line(P(0, 0, 1), P(0, 0, 24), INK, 0.9);
  line(P(-0.1, 0, 12), P(0.1, 0, 12), "#5b3c24", 2);
  roof(-0.27, -0.13, 0.27, 0.13, 25, 7, "x", 0, C.hiwada, C.hiwadaD, { n: 5, rw: 1.8 });
});
/** 土塀のくずれた土 */
export const KUZURE: Art = art("kuzure", [-18, -14, 18, 12], () => {
  for (const [x, y, w, h, c] of [
    [-7, -3, 6, 3.6, "#c9b184"], [6, 3, 6.4, 3.8, "#c9b184"], [0, -1, 6.4, 3.4, "#dcc79a"], [-4, 1.6, 2.4, 1.6, "#b59b6c"], [4, -3.4, 2.4, 1.6, "#b59b6c"],
  ] as const)
    oval(x, y, w, h, c, "#8f7850", 0.5);
});
/** 荒れた家の、とぎれた塀 */
export const AREBEI = (len: number, dir: "x" | "y"): Art =>
  art(`arebei${dir}${len}`, [-30, -20, 30, 20], () => wallSeg(len, dir, "#a08e70", "#7e6d54"));

/** 地図や図鑑の絵に、姿を1つ置く */
export function putSugata(ctx: CanvasRenderingContext2D, sp: Sprite, p: Pt, sx: number, sy: number, katamuki = 0): void {
  ctx.save();
  ctx.translate(p[0], p[1]);
  if (katamuki) ctx.transform(1, katamuki, 0, 1, 0, 0);
  ctx.scale(sx, sy);
  put(sp, 0, 0);
  ctx.restore();
}
