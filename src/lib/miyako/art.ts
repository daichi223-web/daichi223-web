/**
 * みんなの都（/kyoto）の絵の部品。斜め見下ろし（縦横 2:1）の建物・木・人・金雲を canvas にコードで描く。画像ファイルは使わない。
 * 2026-12-15 ユーザー「こういうイメージが近いな」（斜めから見た町並みの画面を示して）→ 試作 → 「いい感じ」。
 * 絵柄は自前（絵巻・洛中洛外図ふう：筆の線、引目の人、まだの所は金の雲）。既にあるゲームの絵は写さない。
 * 座標は 1 = 1町（坪）。x は東へ、y は南へ。画面では東＝右下、南＝左下（北は右上）。
 * 一度描いた絵は spr() が小さな canvas に控え、使い回す。描く先は withTarget() で決める。
 */

export type Pt = readonly [number, number];
export type Rect = readonly [number, number, number, number];
export type Sprite = { c: HTMLCanvasElement; b: Rect };
type Dir = "x" | "y";
type RoofOpts = {
  up?: number;
  n?: number;
  gable?: string;
  ridge?: string;
  rw?: number;
};
export type HallOpts = {
  pz?: number;
  wz?: number;
  rh?: number;
  ov?: number;
  nS?: number;
  nE?: number;
  post?: string;
  pw?: number;
  two?: boolean;
  shibi?: boolean;
  cL?: string;
  cD?: string;
  ins?: number;
  up?: number;
};

export const A = 48;
export const INK = "#5b4636";
export const P = (x: number, y: number, z = 0): Pt => [
  (x - y) * A,
  ((x + y) * A) / 2 - z,
];
export const C = {
  shu: "#c4563c",
  shuD: "#9c3f2c",
  go: "#f8f2e4",
  goD: "#e2d6bf",
  kawara: "#6f7f86",
  kawaraD: "#55646b",
  hiwada: "#8a6748",
  hiwadaD: "#6d4f36",
  ita: "#b39468",
  itaD: "#8f734d",
  kaya: "#c3a565",
  kayaD: "#9d8249",
  tsuchi: "#ead9b4",
  michi: "#f3e6c8",
  kusa: "#b9c98f",
  kusaD: "#a3b77b",
  mizu: "#7fa9bd",
  mizuL: "#a5c6d1",
  matsu: "#5f8064",
  matsuL: "#7d9c78",
  kin: "#dcb75e",
  kinL: "#f0d795",
  kinD: "#b98f3c",
  ki: "#8f643d",
  sakura: "#f0bcc4",
  sakuraL: "#fadfe1",
  ishi: "#cdc5b4",
  ishiD: "#b0a794",
};
let g: CanvasRenderingContext2D; // 描く先
/** 描く先を ctx にして fn を実行する（終わったら戻す） */
export function withTarget(
  ctx: CanvasRenderingContext2D,
  fn: () => void,
): void {
  const old = g;
  g = ctx;
  try {
    fn();
  } finally {
    g = old;
  }
}
/** いまの描く先（ほかのファイルの絵が使う） */
export const nowTarget = (): CanvasRenderingContext2D => g;
/** k 倍の大きさで描いたものを、1/k に縮めて置く（小さい建物でも線が太らない） */
export function shrink(k: number, fn: () => void): void {
  g.save();
  g.scale(1 / k, 1 / k);
  fn();
  g.restore();
}
/** 角の丸い四角を今の道に足す（roundRect の無い古い Safari でも動くように自前で） */
function rrect(x: number, y: number, w: number, h: number, r: number) {
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
export function poly(
  pts: readonly Pt[],
  fill: string | null,
  stroke: string | null = INK,
  lw = 0.7,
) {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.closePath();
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.lineJoin = "round";
    g.stroke();
  }
}
export function line(a: Pt, b: Pt, c = INK, lw = 0.7) {
  g.beginPath();
  g.moveTo(a[0], a[1]);
  g.lineTo(b[0], b[1]);
  g.strokeStyle = c;
  g.lineWidth = lw;
  g.stroke();
}
const mix = (a: Pt, b: Pt, t: number): [number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
export function quad(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  c: string,
  st: string | null = null,
  z = 0,
) {
  poly([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], c, st);
}
export function box(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z0: number,
  z1: number,
  cS: string,
  cE: string,
  cT?: string,
) {
  poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], cS);
  poly([P(x1, y1, z0), P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1)], cE);
  if (cT)
    poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], cT);
}
function posts(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z0: number,
  z1: number,
  nS: number,
  nE: number,
  col: string,
  lw = 1.6,
) {
  for (let i = 0; i <= nS; i++) {
    const x = x0 + ((x1 - x0) * i) / nS;
    line(P(x, y1, z0), P(x, y1, z1), col, lw);
  }
  for (let i = 0; i <= nE; i++) {
    const y = y1 + ((y0 - y1) * i) / nE;
    line(P(x1, y, z0), P(x1, y, z1), col, lw);
  }
  line(P(x0, y1, z1 - 1), P(x1, y1, z1 - 1), col, lw);
  line(P(x1, y1, z1 - 1), P(x1, y0, z1 - 1), col, lw);
}
// 屋根：dir=棟の向き、ins=妻側の寄せ（0=切妻）、up=軒の反り
export function roof(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ze: number,
  h: number,
  dir: Dir,
  ins: number,
  cL: string,
  cD: string,
  o: RoofOpts = {},
) {
  const up = o.up || 0,
    n = o.n || 6,
    xm = (x0 + x1) / 2,
    ym = (y0 + y1) / 2;
  const r0 = dir === "x" ? P(x0 + ins, ym, ze + h) : P(xm, y0 + ins, ze + h),
    r1 = dir === "x" ? P(x1 - ins, ym, ze + h) : P(xm, y1 - ins, ze + h);
  const a = P(x0, y0, ze + up),
    b = P(x1, y0, ze + up),
    c = P(x1, y1, ze + up),
    d = P(x0, y1, ze + up);
  const eave = (p: Pt, q: Pt) => {
    const m = mix(p, q, 0.5);
    g.quadraticCurveTo(m[0], m[1] + up * 1.6, q[0], q[1]);
  };
  const face = (p: Pt, q: Pt, s: Pt, t: Pt | null, col: string) => {
    g.beginPath();
    g.moveTo(p[0], p[1]);
    eave(p, q);
    g.lineTo(s[0], s[1]);
    if (t) g.lineTo(t[0], t[1]);
    g.closePath();
    g.fillStyle = col;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.8;
    g.lineJoin = "round";
    g.stroke();
  };
  const rib = (p: Pt, q: Pt, s: Pt, t: Pt, k: number, col: string) => {
    for (let i = 1; i < k; i++) {
      const u = i / k,
        m = mix(p, q, u);
      m[1] += up * 3.2 * u * (1 - u);
      line(m, mix(t, s, u), col, 0.5);
    }
  };
  if (dir === "x") {
    face(a, b, r1, r0, cD);
    face(d, a, r0, null, cD);
    if (ins) face(c, b, r1, null, cD);
    else poly([c, b, r1], o.gable || C.go);
    face(d, c, r1, r0, cL);
    rib(d, c, r1, r0, n, "rgba(50,38,28,.28)");
    if (ins) rib(c, b, r1, r1, Math.max(2, (n / 2) | 0), "rgba(50,38,28,.25)");
  } else {
    face(a, d, r1, r0, cD);
    face(a, b, r0, null, cD);
    if (ins) face(d, c, r1, null, cL);
    else poly([d, c, r1], o.gable || C.go);
    face(c, b, r0, r1, cD);
    rib(c, b, r0, r1, n, "rgba(40,30,22,.3)");
    if (ins) rib(d, c, r1, r1, Math.max(2, (n / 2) | 0), "rgba(50,38,28,.25)");
  }
  line(r0, r1, o.ridge || INK, o.rw || 2);
}
// ---- 建物 ----
export function hall(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  o: HallOpts = {},
) {
  const pz = o.pz ?? 5,
    wz = o.wz ?? 13,
    rh = o.rh ?? 17,
    ov = o.ov ?? 0.16,
    w = x1 - x0,
    d = y1 - y0,
    dir: Dir = w >= d ? "x" : "y";
  if (pz)
    box(x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1, 0, pz, C.ishi, C.ishiD, C.go);
  box(x0, y0, x1, y1, pz, pz + wz, C.go, C.goD);
  posts(
    x0,
    y0,
    x1,
    y1,
    pz,
    pz + wz,
    o.nS || Math.round(w * 6),
    o.nE || Math.round(d * 6),
    o.post || C.shu,
    o.pw || 1.6,
  );
  if (o.two) {
    roof(
      x0 - ov,
      y0 - ov,
      x1 + ov,
      y1 + ov,
      pz + wz,
      5,
      dir,
      Math.min(w, d) * 0.5,
      o.cL || C.kawara,
      o.cD || C.kawaraD,
      { up: 3, n: Math.round(Math.max(w, d) * 9) },
    );
    const k = Math.min(w, d) * 0.16;
    box(x0 + k, y0 + k, x1 - k, y1 - k, pz + wz + 4, pz + wz + 12, C.go, C.goD);
    posts(
      x0 + k,
      y0 + k,
      x1 - k,
      y1 - k,
      pz + wz + 4,
      pz + wz + 12,
      Math.round(w * 5),
      Math.round(d * 5),
      o.post || C.shu,
      1.3,
    );
    roof(
      x0 + k - ov,
      y0 + k - ov,
      x1 - k + ov,
      y1 - k + ov,
      pz + wz + 12,
      rh,
      dir,
      Math.min(w, d) * 0.32,
      o.cL || C.kawara,
      o.cD || C.kawaraD,
      { up: 3, n: Math.round(Math.max(w, d) * 9), rw: 2.6 },
    );
    if (o.shibi) {
      const m = (y0 + y1) / 2;
      for (const x of [
        x0 + k - ov + Math.min(w, d) * 0.32,
        x1 - k + ov - Math.min(w, d) * 0.32,
      ]) {
        const p = P(x, m, pz + wz + 12 + rh);
        poly(
          [
            [p[0] - 2, p[1] + 1],
            [p[0] - 1, p[1] - 6],
            [p[0] + 2.4, p[1] - 5],
            [p[0] + 2, p[1] + 1],
          ],
          C.kin,
        );
      }
    }
  } else
    roof(
      x0 - ov,
      y0 - ov,
      x1 + ov,
      y1 + ov,
      pz + wz,
      rh,
      dir,
      o.ins ?? Math.min(w, d) * 0.36,
      o.cL || C.kawara,
      o.cD || C.kawaraD,
      { up: o.up ?? 3, n: Math.round(Math.max(w, d) * 9), rw: 2.4 },
    );
}
export function gate(w: number) {
  const d = 0.42;
  box(
    -w / 2 - 0.1,
    -d / 2 - 0.1,
    w / 2 + 0.1,
    d / 2 + 0.1,
    0,
    4,
    C.ishi,
    C.ishiD,
    C.go,
  );
  box(-w / 2, -d / 2, w / 2, d / 2, 4, 19, C.go, C.goD);
  for (const t of [-0.2, 0, 0.2]) {
    const x = t * w;
    poly(
      [
        P(x - 0.07 * w, d / 2, 4),
        P(x + 0.07 * w, d / 2, 4),
        P(x + 0.07 * w, d / 2, 16),
        P(x - 0.07 * w, d / 2, 16),
      ],
      "#6a4632",
    );
  }
  posts(-w / 2, -d / 2, w / 2, d / 2, 4, 19, 5, 2, C.shu, 1.8);
  roof(
    -w / 2 - 0.14,
    -d / 2 - 0.16,
    w / 2 + 0.14,
    d / 2 + 0.16,
    19,
    5,
    "x",
    0.3,
    C.kawara,
    C.kawaraD,
    { up: 3, n: 12 },
  );
  box(
    -w / 2 + 0.08,
    -d / 2 + 0.06,
    w / 2 - 0.08,
    d / 2 - 0.06,
    23,
    32,
    C.go,
    C.goD,
  );
  posts(
    -w / 2 + 0.08,
    -d / 2 + 0.06,
    w / 2 - 0.08,
    d / 2 - 0.06,
    23,
    32,
    5,
    2,
    C.shu,
    1.5,
  );
  line(P(-w / 2, d / 2, 24), P(w / 2, d / 2, 24), C.shuD, 2);
  roof(
    -w / 2 - 0.12,
    -d / 2 - 0.16,
    w / 2 + 0.12,
    d / 2 + 0.16,
    32,
    14,
    "x",
    0.22,
    C.kawara,
    C.kawaraD,
    { up: 4, n: 12, rw: 2.6 },
  );
}
export function pagoda(t: number, s = 1) {
  box(-0.36 * s, -0.36 * s, 0.36 * s, 0.36 * s, 0, 4, C.ishi, C.ishiD, C.go);
  let z = 4;
  for (let i = 0; i < t; i++) {
    const k = (0.27 - (0.12 * i) / t) * s,
      r = (0.5 - (0.2 * i) / t) * s,
      h = 9 - (t > 5 ? 2 : 0);
    box(-k, -k, k, k, z, z + h, C.go, C.goD);
    posts(-k, -k, k, k, z, z + h, 3, 3, C.shu, 1.3);
    z += h;
    roof(
      -r,
      -r,
      r,
      r,
      z,
      i === t - 1 ? 10 : 6,
      "x",
      r * 0.98,
      C.kawara,
      C.kawaraD,
      { up: 2.4, n: 6, rw: 1 },
    );
    z += i === t - 1 ? 10 : 4;
  }
  const p = P(0, 0, z);
  line(p, [p[0], p[1] - 17], C.kinD, 1.8);
  for (let i = 0; i < 5; i++)
    line(
      [p[0] - 2.6 + i * 0.3, p[1] - 4 - i * 2.2],
      [p[0] + 2.6 - i * 0.3, p[1] - 4 - i * 2.2],
      C.kin,
      1.1,
    );
}
export function house(v: number) {
  const k = v % 6,
    dir: Dir = v % 2 ? "x" : "y",
    w = dir === "x" ? 0.34 : 0.25,
    d = dir === "x" ? 0.25 : 0.34;
  const cs = [
    [C.ita, C.itaD],
    [C.kaya, C.kayaD],
    ["#a5886a", "#836a50"],
    ["#9a9078", "#7b725d"],
    [C.hiwada, C.hiwadaD],
    ["#bba07a", "#96805d"],
  ][k];
  box(
    -w / 2,
    -d / 2,
    w / 2,
    d / 2,
    0,
    9,
    k === 3 ? "#d9c7a2" : C.go,
    k === 3 ? "#bda985" : C.goD,
  );
  poly(
    [
      P(-w * 0.12, d / 2, 0),
      P(w * 0.16, d / 2, 0),
      P(w * 0.16, d / 2, 7),
      P(-w * 0.12, d / 2, 7),
    ],
    "#7c5b41",
  );
  line(P(w / 2, -d * 0.2, 2.5), P(w / 2, d * 0.2, 2.5), C.ki, 1);
  line(P(w / 2, -d * 0.2, 6), P(w / 2, d * 0.2, 6), C.ki, 1);
  posts(-w / 2, -d / 2, w / 2, d / 2, 0, 9, 2, 2, C.ki, 1);
  roof(
    -w / 2 - 0.05,
    -d / 2 - 0.05,
    w / 2 + 0.05,
    d / 2 + 0.05,
    9,
    k === 1 ? 11 : 8,
    dir,
    k === 1 ? 0.1 : 0,
    cs[0],
    cs[1],
    { n: 5, gable: "#e9dcc0", rw: 1.6 },
  );
  if (k === 0 || k === 2) {
    for (const t of [0.3, 0.7]) {
      const a = mix(P(-w / 2, d / 2, 11.5), P(w / 2, d / 2, 11.5), t);
      g.fillStyle = C.ishi;
      g.beginPath();
      g.arc(a[0], a[1] - 2, 1.3, 0, 7);
      g.fill();
    }
  }
}
export function wallSeg(
  len: number,
  dir: Dir,
  roofC = C.kawara,
  roofD = C.kawaraD,
) {
  const t = 0.05;
  if (dir === "x") {
    box(0, -t, len, t, 0, 9, C.go, C.goD);
    line(P(0, t, 3), P(len, t, 3), "#d8c7a4", 1);
    roof(
      -0.01,
      -t - 0.05,
      len + 0.01,
      t + 0.05,
      9,
      4,
      "x",
      0,
      roofC,
      roofD,
      { n: len * 9, rw: 1.3 },
    );
  } else {
    box(-t, 0, t, len, 0, 9, C.go, C.goD);
    line(P(t, 0, 3), P(t, len, 3), "#cbb993", 1);
    roof(
      -t - 0.05,
      -0.01,
      t + 0.05,
      len + 0.01,
      9,
      4,
      "y",
      0,
      roofC,
      roofD,
      { n: len * 9, rw: 1.3 },
    );
  }
}
function blob(x: number, y: number, r: number, c: string, ry = 0.78) {
  g.beginPath();
  g.ellipse(x, y, r, r * ry, 0, 0, 7);
  g.fillStyle = c;
  g.fill();
}
export function matsu() {
  line([0, 0], [-1, -13], C.ki, 2.4);
  for (const [x, y, r] of [
    [-5, -13, 6.5],
    [6, -16, 6.5],
    [0, -22, 7],
  ]) {
    blob(x, y + 1.4, r, "#46624d", 0.5);
    blob(x, y, r, C.matsu, 0.5);
    blob(x - 1, y - 1, r * 0.62, C.matsuL, 0.42);
  }
}
export function kiMaru() {
  line([0, 0], [0, -9], C.ki, 2.4);
  blob(0, -15, 8, "#6f8d62");
  blob(-2, -17, 5.6, "#8aa676");
  blob(3, -12, 3.4, "#8aa676");
}
export function sakura(v: number) {
  line([0, 0], [1, -9], "#7d5a49", 2.2);
  const c = v
    ? ["#f5eee6", "#fffaf2", "#e4d8cf"]
    : [C.sakura, C.sakuraL, "#dd9aa6"];
  for (const [x, y, r] of [
    [-6, -13, 6],
    [6, -13, 6.4],
    [0, -19, 7.4],
  ])
    blob(x, y + 1.2, r, c[2]);
  for (const [x, y, r] of [
    [-6, -14, 5.6],
    [6, -14, 6],
    [0, -20, 7],
  ])
    blob(x, y, r, c[0]);
  for (const [x, y] of [
    [-7, -16],
    [-3, -21],
    [3, -19],
    [7, -15],
    [0, -14],
    [-1, -24],
  ])
    blob(x, y, 1.9, c[1]);
}
export function yanagi() {
  line([0, 0], [0, -15], C.ki, 2);
  blob(0, -18, 5.6, "#8fae73");
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(i * 1.6, -19);
    g.quadraticCurveTo(i * 3, -15, i * 2.9, -5 + Math.abs(i));
    g.strokeStyle = i % 2 ? "#8fae73" : "#a8c389";
    g.lineWidth = 1.7;
    g.stroke();
  }
}
export function hatake(v: number) {
  quad(-0.2, -0.2, 0.2, 0.2, "#c9ad7c", "#a98d60");
  for (let i = 0; i < 4; i++) {
    const y = -0.15 + i * 0.1;
    for (let j = 0; j < 5; j++) {
      const p = P(-0.15 + j * 0.075, y);
      blob(p[0], p[1] - 1, 1.8, v ? "#86a565" : "#a7ba6a");
    }
  }
}
export function ido() {
  box(-0.07, -0.07, 0.07, 0.07, 0, 5, "#b9966a", "#94744c", "#4d6b78");
}
export function maki(n: number) {
  let k = 0;
  for (let r = 4; r > 0 && k < n; r--)
    for (let i = 0; i < r && k < n; i++, k++) {
      const x = (i - (r - 1) / 2) * 5.4,
        y = -(4 - r) * 4.4;
      poly(
        [
          [x, y - 2.6],
          [x + 9, y - 7.1],
          [x + 9, y - 2.4],
          [x, y + 2.4],
        ],
        "#b98552",
        null,
      );
      g.beginPath();
      g.arc(x, y, 2.6, 0, 7);
      g.fillStyle = "#e2bd88";
      g.fill();
      g.strokeStyle = "#7d5430";
      g.lineWidth = 0.8;
      g.stroke();
      g.beginPath();
      g.arc(x, y, 1.1, 0, 7);
      g.stroke();
    }
}
// 人：引目鉤鼻の絵巻ふう。k=0荷かつぎ 1空手 2公家 3市女笠の女 4大工 5童
const KINU = ["#5f7f9d", "#a8683f", "#7c8b57", "#8d6f96", "#c08a3a", "#b25a4c"];
function hito(k: number, c: number) {
  const col = KINU[c % 6];
  blob(0, 0.4, 5, "rgba(60,45,30,.2)", 0.4);
  const wide = k === 2 || k === 3;
  poly(
    wide
      ? [
          [-5.6, 0],
          [-2.4, -10],
          [2.4, -10],
          [5.6, 0],
        ]
      : [
          [-3.6, -3.4],
          [-2.4, -10],
          [2.4, -10],
          [3.6, -3.4],
        ],
    col,
    INK,
    0.6,
  );
  if (!wide) {
    line([-1.6, -3.4], [-2, 0], "#f3e2c4", 1.8);
    line([1.6, -3.4], [2, 0], "#f3e2c4", 1.8);
  } else line([0, -9.6], [0, -0.4], "rgba(255,255,255,.55)", 1);
  g.beginPath();
  g.ellipse(0, -12.8, 2.7, 3, 0, 0, 7);
  g.fillStyle = "#fbeedb";
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 0.5;
  g.stroke();
  line([-1.6, -12.9], [-0.5, -12.8], INK, 0.6);
  line([0.5, -12.8], [1.6, -12.9], INK, 0.6);
  if (k === 3) {
    poly(
      [
        [-6, -13.6],
        [0, -19],
        [6, -13.6],
      ],
      "#dcc07e",
      INK,
      0.6,
    );
  } else if (k === 5) {
    blob(0, -15, 2.8, "#33291f", 0.6);
  } else {
    poly(
      [
        [-2.3, -14.4],
        [-1.6, k === 2 ? -21 : -18.4],
        [1.4, k === 2 ? -20.6 : -18],
        [2.3, -14.4],
      ],
      "#33291f",
      null,
    );
  }
  if (k === 0) {
    poly(
      [
        [-9, -7.4],
        [8, -13],
        [8, -10.6],
        [-9, -5],
      ],
      "#c99a62",
      INK,
      0.5,
    );
  }
  if (k === 4) {
    line([3, -8], [7, -13], C.ki, 1.4);
    poly(
      [
        [5, -15],
        [9, -13.4],
        [8.2, -11.4],
        [4.2, -13],
      ],
      "#7b848a",
      INK,
      0.4,
    );
  }
}
function gissha() {
  const o = [-17, 5];
  blob(o[0], o[1] + 0.5, 9, "rgba(60,45,30,.2)", 0.4);
  poly(
    [
      [o[0] - 8, o[1] - 7],
      [o[0] + 5, o[1] - 9],
      [o[0] + 6, o[1] - 2],
      [o[0] - 7, o[1]],
    ],
    "#4b3c33",
  );
  blob(o[0] - 9, o[1] - 7, 3.2, "#4b3c33");
  for (const x of [-6, -3, 2, 4.6])
    line([o[0] + x, o[1] - 2], [o[0] + x, o[1] + 3], "#3a2e27", 1.8);
  line([-13, 0], [0, -5], C.ki, 1.4);
  box(-0.06, -0.13, 0.2, 0.13, 7, 21, "#e8dcbc", "#cdbf9b");
  posts(-0.06, -0.13, 0.2, 0.13, 7, 21, 2, 2, "#7d4b36", 1.2);
  roof(-0.1, -0.17, 0.24, 0.17, 21, 7, "x", 0, "#7f9a66", "#647e50", {
    n: 4,
    gable: "#d9c79a",
  });
  const w = P(0.07, 0.13, 5);
  g.beginPath();
  g.ellipse(w[0], w[1], 5, 6.6, 0, 0, 7);
  g.strokeStyle = "#4b342a";
  g.lineWidth = 1.8;
  g.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    line(
      [w[0] - Math.cos(a) * 4.6, w[1] - Math.sin(a) * 6],
      [w[0] + Math.cos(a) * 4.6, w[1] + Math.sin(a) * 6],
      "#6a4a39",
      0.8,
    );
  }
}
export function tana(c: number) {
  const cs = ["#c4563c", "#6f8fa8", "#d0a24a", "#7f9a66"][c % 4];
  quad(-0.17, -0.12, 0.17, 0.12, "#e0c997", "#b79b68");
  box(-0.15, -0.06, 0.15, 0.08, 0, 6, "#b98c5c", "#94703f", "#d9b987");
  for (let i = 0; i < 5; i++) {
    const p = P(-0.12 + i * 0.06, 0.01, 7);
    blob(
      p[0],
      p[1],
      2,
      ["#c4563c", "#e0b54f", "#7f9a66", "#f4ecd8", "#8d6f96"][(i + c) % 5],
    );
  }
  for (const [x, y] of [
    [-0.16, -0.11],
    [0.16, -0.11],
    [-0.16, 0.11],
    [0.16, 0.11],
  ])
    line(P(x, y, 0), P(x, y, 16), C.ki, 1.2);
  roof(-0.2, -0.16, 0.2, 0.16, 16, 6, "x", 0, cs, C.shuD, {
    n: 6,
    gable: "#eadfc6",
    rw: 1.2,
  });
}
function ikePath(x0: number, y0: number, x1: number, y1: number, k = 1) {
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    rx = ((x1 - x0) / 2) * k,
    ry = ((y1 - y0) / 2) * k;
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2,
      w = 1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.cos(a * 5);
    const p = P(
      cx + Math.cos(a) * rx * w * 0.88,
      cy + Math.sin(a) * ry * w * 0.88,
    );
    i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
  }
  g.closePath();
}
export function ike(x0: number, y0: number, x1: number, y1: number, f = 1) {
  ikePath(x0, y0, x1, y1);
  g.fillStyle = f < 1 ? "#b58c5d" : "#d9cda6";
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 0.8;
  g.stroke();
  if (f <= 0) return;
  ikePath(x0, y0, x1, y1, 0.92 * f);
  g.fillStyle = C.mizu;
  g.fill();
  const c = P((x0 + x1) / 2, (y0 + y1) / 2);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.1,
      r = (x1 - x0) * A * 0.28 * f;
    const x = c[0] + Math.cos(a) * r,
      y = c[1] + Math.sin(a) * r * 0.5;
    g.beginPath();
    g.moveTo(x - 6, y);
    g.quadraticCurveTo(x - 3, y - 2, x, y);
    g.quadraticCurveTo(x + 3, y + 2, x + 6, y);
    g.strokeStyle = "rgba(255,255,255,.65)";
    g.lineWidth = 1;
    g.stroke();
  }
}
// 金雲：角の丸い帯を重ねる（洛中洛外図ふう）
function kumo(w: number, seed: number) {
  const R = mul(seed),
    rows = 3 + (w > 150 ? 1 : 0),
    h = Math.max(15, w * 0.13),
    bars: [number, number, number, number][] = [];
  for (let i = 0; i < rows; i++) {
    const bw = w * (0.55 + R() * 0.4) * (i === 0 || i === rows - 1 ? 0.75 : 1),
      bx = (R() - 0.5) * w * 0.34;
    bars.push([bx - bw / 2, (i - rows / 2) * h * 0.78, bw, h]);
  }
  const rr = (b: Rect, e: number) => {
    g.beginPath();
    rrect(b[0] - e, b[1] - e, b[2] + 2 * e, b[3] + 2 * e, (b[3] + 2 * e) / 2);
  };
  for (const b of bars) {
    rr(b, 1.4);
    g.fillStyle = C.kinD;
    g.fill();
  }
  const gr = g.createLinearGradient(0, (-rows * h) / 2, 0, (rows * h) / 2);
  gr.addColorStop(0, C.kinL);
  gr.addColorStop(0.55, "#e6c775");
  gr.addColorStop(1, C.kin);
  for (const b of bars) {
    rr(b, 0);
    g.fillStyle = gr;
    g.fill();
  }
  g.save();
  g.beginPath();
  for (const b of bars) rrect(b[0], b[1], b[2], b[3], b[3] / 2);
  g.clip();
  g.strokeStyle = "rgba(255,246,214,.5)";
  g.lineWidth = 0.7;
  for (let x = -w; x < w; x += 17) {
    g.beginPath();
    g.moveTo(x, -99);
    g.lineTo(x, 99);
    g.stroke();
  }
  for (let y = -85; y < 99; y += 17) {
    g.beginPath();
    g.moveTo(-w, y);
    g.lineTo(w, y);
    g.stroke();
  }
  g.restore();
}
/** 種から決まる乱数（同じ種なら毎回同じ並び） */
export function mul(a: number) {
  return (): number => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// ---- 絵の控え（1度描いたら画像で使い回す） ----
const SP = new Map<string, Sprite>();
/** 絵の控えを取る。無ければ fn で描く（範囲 b・細かさ ss 倍） */
export function spr(key: string, b: Rect, fn: () => void, ss = 3): Sprite {
  const hit = SP.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = Math.ceil((b[2] - b[0]) * ss);
  c.height = Math.ceil((b[3] - b[1]) * ss);
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.scale(ss, ss);
    ctx.translate(-b[0], -b[1]);
    withTarget(ctx, fn);
  }
  const s: Sprite = { c, b };
  SP.set(key, s);
  return s;
}
/** 絵の控えを捨てる（画面を離れるとき。canvas の大きさを 0 にして、端末のメモリをすぐ返す） */
export function clearSprites(): void {
  for (const s of SP.values()) {
    s.c.width = 0;
    s.c.height = 0;
  }
  SP.clear();
}
export function put(s: Sprite, x: number, y: number): void {
  g.drawImage(s.c, x + s.b[0], y + s.b[1], s.b[2] - s.b[0], s.b[3] - s.b[1]);
}
/** 人。k＝0 荷かつぎ・1 空手・2 公家・3 市女笠の女・4 大工・5 童。c＝衣の色 */
export const hitoSprite = (k: number, c: number): Sprite =>
  spr(`hito${k}_${c % 6}`, [-14, -24, 14, 5], () => hito(k, c));
export const gisshaSprite = (): Sprite =>
  spr("gissha", [-34, -34, 24, 14], gissha);
export const kumoSprite = (w: number, seed: number): Sprite =>
  spr(
    `kumo${w}_${seed}`,
    [-w * 0.75, -w * 0.36 - 12, w * 0.75, w * 0.36 + 12],
    () => kumo(w, seed),
    1.2,
  );
