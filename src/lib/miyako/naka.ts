/**
 * 内裏の建物の中（清涼殿・紫宸殿）と後宮の絵に共通の道具。屋根を外して南から見下ろした絵。北が上、東が右。
 * 絵は幅 w の座標で描き、画面の幅に合わせて伸び縮みさせる。部屋や物を押すと解説が出る（components/NakaSheet.tsx）
 */
import { INK, line as L, poly, type Pt } from "./art";
import { hitoAt, suwaruAt } from "./dekigotoArt";

export type Tokoro = { id: string; name: string; yomi: string; text: string; more?: readonly [string, string] };
/** 絵の中の場所。r は押せる範囲、fuda は名札の位置（na があればその行で、tate なら縦に書く） */
export type Basho = Tokoro & { r: readonly [number, number, number, number]; fuda?: Pt; na?: readonly string[]; tate?: boolean };
/** 名札の上なら、その名の所。でなければ、押した所（重なる所は、先に書いたほう） */
export const sagasu = (list: readonly Basho[], x: number, y: number): Basho | undefined =>
  list.find(({ name, na = [name], fuda: f, tate }) => f && x >= f[0] && x < f[0] + (tate ? 15 : Math.max(...na.map((t) => t.length)) * 11.5 + 7) && y >= f[1] && y < f[1] + (tate ? name.length * 12 : na.length * 13) + 3) ??
  list.find(({ r }) => x >= r[0] && x < r[2] && y >= r[1] && y < r[3]);
export type Naka = {
  title: string;
  /** 地図の札のボタンの字。無ければ「中を見る」 */
  osu?: string;
  /** まだ何も選んでいないときの文 */
  lead: string;
  w: number;
  h: number;
  tokoro: readonly Tokoro[];
  at: (x: number, y: number) => Tokoro | undefined;
  draw: (cv: HTMLCanvasElement, pick: string | null) => void;
};

/** canvas を画面の幅と細かさに合わせ、幅 w の座標で描けるようにする */
export function junbi(cv: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const g = cv.getContext("2d");
  if (!g) return null;
  const D = Math.min(3, window.devicePixelRatio || 1),
    k = cv.clientWidth / w;
  cv.width = cv.clientWidth * D;
  cv.height = h * k * D;
  g.setTransform(k * D, 0, 0, k * D, 0, 0);
  return g;
}

/** 描く道具ひとそろい。poly・line を使うので、withTarget の中で呼ぶ */
export function fude(g: CanvasRenderingContext2D) {
  const R = (x: number, y: number, w: number, h: number, c: string, st: string | null = null, lw = 0.7) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, st, lw);
  const O = (x: number, y: number, rx: number, ry: number, c: string, st: string | null = null, lw = 0.6) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = c;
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
  /** 畳 */
  const tatami = (x: number, y: number, w: number, h: number, fuchi = "#4d6b4a") => {
    R(x, y, w, h, "#d9d7a0", INK, 0.6);
    R(x, y, w, 2.4, fuchi);
    R(x, y + h - 2.4, w, 2.4, fuchi);
  };
  /** 御帳台（布を垂らして囲った台） */
  const michodai = (x: number, y: number, w = 58, h = 46) => {
    R(x - 3, y + 30, w + 6, 18, "#3a2a22", INK);
    tatami(x, y + 28, w, 16, "#b8463a");
    R(x, y, w, 30, "#f6e3e3", INK, 0.5);
    for (const u of [x, x + w - 12]) poly([[u, y], [u + 12, y], [u + (u === x ? 7 : 12), y + h - 8], [u + (u === x ? 0 : 5), y + h - 8]], "#d98a96", INK, 0.6);
    R(x - 4, y - 6, w + 8, 9, "#c9566e", INK);
    for (let u = x + 4; u < x + w; u += 10) L([u, y - 5], [u, y + 2], "#f6e3e3", 1);
  };
  /** 屋根のままの建物（南北に長い棟・東西に長い棟） */
  const tono = (x: number, y: number, w: number, h: number, kabe = 14) => {
    const yoko = w > h, m = Math.min(w, h) / 2, c1 = "#93704f", c2 = "#775739";
    R(x + 3, y + h - 2, w - 6, kabe, "#f8f2e4", INK, 0.7);
    for (let u = x + 6; u <= x + w - 5; u += Math.max(4, (w - 12) / Math.max(2, Math.round(w / 13)))) R(u - 1.2, y + h - 2, 2.4, kabe, "#c4563c");
    const a: Pt = yoko ? [x + m, y + m] : [x + m, y + m], b: Pt = yoko ? [x + w - m, y + m] : [x + m, y + h - m];
    if (yoko) {
      poly([[x, y], [x + w, y], b, a], c2, INK, 0.7);
      poly([[x, y + h], [x + w, y + h], b, a], c1, INK, 0.7);
      poly([[x, y], a, [x, y + h]], c2, INK, 0.7);
      poly([[x + w, y], b, [x + w, y + h]], c2, INK, 0.7);
      for (let u = x + 8; u < x + w - 4; u += 8) L([u, y + h - 1], [Math.min(b[0], Math.max(a[0], u)), y + m], "rgba(60,40,25,.28)", 0.6);
    } else {
      poly([[x, y], a, b, [x, y + h]], c1, INK, 0.7);
      poly([[x + w, y], a, b, [x + w, y + h]], c2, INK, 0.7);
      poly([[x, y], [x + w, y], a], c2, INK, 0.7);
      poly([[x, y + h], [x + w, y + h], b], c1, INK, 0.7);
      for (let v = y + 8; v < y + h - 4; v += 8) for (const e of [x + 1, x + w - 1]) L([e, v], [x + m, Math.min(b[1], Math.max(a[1], v))], "rgba(60,40,25,.28)", 0.6);
    }
    path([a, b], "#5c4230", 3);
  };
  /** 木の幹と、葉や花のかたまり。mi は実の色、hana は花の色、k は大きさ */
  const ki = (x: number, y: number, c: readonly string[], mi: string | null, k = 1, hana = "#fff5f4") => {
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    g.translate(-x, -y);
    O(x, y + 1, 17, 5, "rgba(60,45,30,.16)");
    path([[x, y], [x - 1, y - 20], [x - 11, y - 34]], "#7a5638", 4.5);
    path([[x - 1, y - 18], [x + 11, y - 33]], "#7a5638", 3);
    ([[-15, -36, 12], [13, -35, 13], [-1, -46, 15], [-8, -30, 10], [8, -27, 10]] as const).forEach(([u, v, q], i) => O(x + u, y + v, q, q * 0.82, c[i % c.length]));
    for (let i = 0; i < 15; i++) { const q = i * 2.4, d = 3 + ((i * 7) % 11); O(x - 1 + Math.cos(q) * d * 1.75, y - 37 + Math.sin(q) * d * 1.05, mi ? 2.3 : 1.9, mi ? 2.3 : 1.7, mi ?? hana, mi ? INK : null, 0.4); }
    g.restore();
  };
  /** すわった人・立った人 */
  const S = (x: number, y: number, kinu: string, atama: "kanmuri" | "kami", s = 1.05) => suwaruAt(g, x, y, s * 1.22, kinu, atama);
  const T = (x: number, y: number, o: Parameters<typeof hitoAt>[4], s = 1.05) => hitoAt(g, x, y, s * 1.2, o);
  /** 名札。na は1行ずつ。tate なら縦書き。haba より広い名は縮める */
  const nafuda = (x0: number, y: number, na: readonly string[], on: boolean, w0: number, haba = 999, tate = false) => {
    g.font = '700 11.5px "Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif';
    g.textBaseline = "middle";
    const ji = tate ? [...na.join("")] : na;
    const w = tate ? 15 : Math.min(haba, Math.max(...na.map((t) => g.measureText(t).width))) + 7,
      x = Math.min(x0, w0 - w - 1);
    R(x, y, w, ji.length * (tate ? 12 : 13) + 3, on ? "#c4563c" : "rgba(255,252,243,.93)", "rgba(91,70,54,.6)", 0.6);
    g.fillStyle = on ? "#fff" : "#3d2f26";
    ji.forEach((t, i) => g.fillText(t, x + (tate ? 1.75 : 3.5), y + (tate ? 8 : 8.6) + i * (tate ? 12 : 13), haba));
  };
  /** 選んだ所の枠 */
  const waku = (x0: number, y0: number, x1: number, y1: number) => {
    g.strokeStyle = "#c4563c";
    g.lineWidth = 3;
    g.strokeRect(x0 + 1.5, y0 + 1.5, x1 - x0 - 3, y1 - y0 - 3);
  };
  /** 方角。北が上 */
  const kita = (x: number, y: number) => {
    O(x, y, 12, 12, "rgba(255,252,243,.93)", INK, 0.8);
    poly([[x, y - 11], [x + 3.5, y - 2], [x - 3.5, y - 2]], "#c4563c", null);
    g.fillStyle = "#3d2f26";
    g.fillText("北", x - 5.8, y + 5);
  };
  return { R, O, path, tatami, michodai, tono, ki, S, T, nafuda, waku, kita };
}
