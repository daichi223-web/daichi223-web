/**
 * 内裏の建物の中（清涼殿・紫宸殿）の絵に共通の道具。屋根を外して南から見下ろした絵。北が上、東が右。
 * 絵は幅 w の座標で描き、画面の幅に合わせて伸び縮みさせる。部屋や物を押すと解説が出る（components/NakaSheet.tsx）
 */
import { INK, line as L, poly, type Pt } from "./art";
import { hitoAt, suwaruAt } from "./dekigotoArt";

export type Tokoro = { id: string; name: string; yomi: string; text: string; more?: readonly [string, string] };
export type Naka = {
  title: string;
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
  return { R, O, path, tatami, michodai, S, T, nafuda, waku, kita };
}
