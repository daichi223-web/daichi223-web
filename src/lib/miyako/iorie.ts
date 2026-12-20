/**
 * 山里の庵の絵（日野山・大原・小野・嵯峨・宇治）で共通に使う筆。季節で木と地面の色が変わる。
 * 建物は屋根を外して、南から見下ろす。北が上、東が右。
 */
import { INK, line as L, poly, withTarget, type Pt } from "./art";
import { fude, junbi, sagasu, type Basho, type Naka } from "./naka";

export type Kisetsu = "春" | "夏" | "秋" | "冬";
/** 日本時間の月で、春＝3〜5月・夏＝6〜8月・秋＝9〜11月・冬＝12〜2月（町の出来事と同じ） */
export const kisetsuOf = (ms: number): Kisetsu => "冬春夏秋"[Math.floor(((new Date(ms + 9 * 3600e3).getUTCMonth() + 1) % 12) / 3)] as Kisetsu;

type Rect = readonly [number, number, number, number];
/** 季節ごとに変わる1か所 */
export type KisetsuBasho = Record<Kisetsu, Omit<Basho, "id">>;

const HA: Record<Kisetsu, readonly string[]> = { 春: ["#8fae6c", "#a3bf7c", "#7f9f62"], 夏: ["#5f8a52", "#6f9a5c", "#527a4a"], 秋: ["#d98a4a", "#c9603c", "#e0ac54"], 冬: ["#7f9484", "#e9eef0", "#f7fafa"] };
const JI: Record<Kisetsu, string> = { 春: "#cfd9a4", 夏: "#bccf92", 秋: "#dccf9c", 冬: "#eef1ee" };
const KAGE = "rgba(60,45,30,.16)";

export function iorie(g: CanvasRenderingContext2D, W: number, H: number, k: Kisetsu) {
  const f = fude(g);
  const { R, O, path } = f;
  const yuki = k === "冬";
  const ha = HA[k];

  /** 山の木。まるい葉のかたまり */
  const ko = (x: number, y: number, s = 1, c: readonly string[] = ha) => {
    O(x, y + 1, 13 * s, 3.6 * s, KAGE);
    path([[x, y], [x, y - 18 * s]], "#7a5638", 3.4 * s);
    for (const [u, v, q, i] of [[-8, -20, 9, 0], [8, -21, 9, 2], [0, -30, 12, 1]] as const) O(x + u * s, y + v * s, q * s, q * 0.86 * s, c[i], "rgba(91,70,54,.35)", 0.5);
  };
  const matsu = (x: number, y: number, s = 1) => {
    O(x, y + 1, 13 * s, 3.6 * s, KAGE);
    path([[x, y], [x + 2 * s, y - 16 * s], [x - 2 * s, y - 34 * s]], "#7a5638", 3.6 * s);
    for (const [u, v, q] of [[-7, -22, 12], [7, -30, 11], [-2, -40, 10]] as const) {
      O(x + u * s, y + v * s, q * s, q * 0.5 * s, "#54744f", "rgba(91,70,54,.4)", 0.5);
      O(x + u * s, y + (v - 1.6) * s, q * 0.8 * s, q * 0.28 * s, yuki ? "#f7fafa" : "#7d9c78");
    }
  };
  /** 木の並び。[x, y, 松なら1] */
  const kigi = (l: readonly (readonly [number, number, 0 | 1])[], s = 1.08) => {
    for (const [x, y, m] of l) (m ? matsu : ko)(x, y, s);
  };
  /** 地面 */
  const ji = () => {
    R(0, 0, W, H, JI[k]);
    for (let i = 0; i < 170; i++) O((i * 83.7) % W, (i * 47.9) % H, 2.2, 0.9, yuki ? "#dfe6e6" : "rgba(110,130,70,.28)");
  };
  /** 遠くの山。y はふもと */
  const yama = (x: number, y: number, w: number, h: number, oku = 0) =>
    poly(Array.from({ length: 13 }, (_, i): Pt => [x - w + (i * w) / 6, y - h * Math.cos(((i - 6) / 6) * 1.5) ** 1.2]), yuki ? ["#d7dedd", "#e6ebea"][oku] : ["#8fa877", "#a3b987"][oku], null);
  /** 北の山並みと、手前の木 */
  const kitayama = () => {
    yama(60, 44, 130, 46);
    yama(330, 44, 140, 52);
    yama(196, 44, 150, 38, 1);
    for (let i = 0; i < 12; i++) (i % 4 === 1 ? matsu : ko)(8 + i * 34 + ((i * 13) % 9), 48 + ((i * 17) % 12), 0.82);
  };

  /** 屋根を外した家：土台・床・北の壁・東西の壁。higashi＝東の壁を描かない（川に開く） */
  const ie = (x0: number, y0: number, x1: number, y1: number, higashi = true) => {
    R(x0 - 6, y0 - 2, x1 - x0 + 12, y1 - y0 + 12, "rgba(60,45,30,.2)");
    R(x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 12, "#8f643d", INK, 1);
    R(x0, y0, x1 - x0, y1 - y0, "#e0bf8a", INK, 0.7);
    for (let y = y0 + 12; y < y1; y += 12) L([x0, y], [x1, y], "rgba(107,74,50,.25)", 0.6);
    for (const x of [x0 - 5, x1 - 1]) R(x, y1 - 2, 6, 10, "#6b4a32", INK, 0.6);
    R(x0, y0 - 36, x1 - x0, 36, "#d8c08e", INK, 0.8);
    for (let x = x0 + 5; x < x1; x += 5) L([x, y0 - 35], [x, y0 - 1], "rgba(107,84,40,.26)", 0.6);
    R(x0 - 3, y0 - 34, 6, y1 - y0 + 30, "#c9ae78", INK, 0.7);
    if (higashi) R(x1 - 3, y0 - 34, 6, y1 - y0 + 30, "#c9ae78", INK, 0.7);
  };
  /** 北の壁の障子。y は下の端 */
  const shoji = (x: number, y: number, w = 46) => {
    R(x, y - 32, w, 32, "#fffdf6", INK, 0.7);
    L([x + w / 2, y - 32], [x + w / 2, y], INK, 0.7);
    for (const v of [8, 16, 24]) L([x, y - v], [x + w, y - v], "rgba(91,70,54,.45)", 0.5);
    for (const u of [w / 4, (w * 3) / 4]) L([x + u, y - 32], [x + u, y], "rgba(91,70,54,.45)", 0.5);
  };
  /** 竹の縁 */
  const sunoko = (x: number, y: number, w: number) => {
    R(x, y, w, 20, "#b9a55c", INK, 0.8);
    for (let v = y + 3; v < y + 18; v += 4) {
      L([x, v], [x + w, v], "#7f7a3a", 0.8);
      L([x, v + 1.4], [x + w, v + 1.4], "#dccb84", 0.8);
    }
  };
  /** 小さな仏像と、花・灯明の台。左上が (x, y)、幅 44・高さ 58 */
  const jibutsu = (x: number, y: number) => {
    R(x, y + 46, 44, 11, "#3a2a22", INK, 0.7);
    R(x + 9, y, 26, 46, "#5a3a24", INK, 0.8);
    R(x + 12, y + 4, 20, 41, "#33415f");
    O(x + 22, y + 24, 8.4, 14, "rgba(240,215,149,.5)", "#dcb75e", 0.8);
    O(x + 22, y + 15, 3.8, 4, "#e9c15f", INK, 0.5);
    O(x + 22, y + 10.6, 2, 1.5, "#3a3f6a");
    poly([[x + 14, y + 36], [x + 18, y + 21], [x + 26, y + 21], [x + 30, y + 36]], "#dcb75e", INK, 0.5);
    O(x + 22, y + 39, 8.6, 3, "#e79aa6", INK, 0.5);
    path([[x + 4, y + 46], [x + 4, y + 34]], "#5f8a44", 1.4);
    for (const [u, v] of [[1, 34], [6, 32], [4, 28]] as const) O(x + u, y + v, 2.6, 2.2, "#f3ead8", INK, 0.4);
    path([[x + 40, y + 46], [x + 40, y + 38]], "#8a5a34", 2);
    O(x + 40, y + 35, 2, 3.2, "#f2a13a");
  };
  /** 低い机と、広げた巻物 */
  const tsukue = (x: number, y: number, w = 40) => {
    R(x, y, w, 18, "#b07f4e", INK, 0.8);
    R(x, y + 18, w, 4, "#8a5a34", INK, 0.6);
    R(x + 5, y + 3, w - 10, 12, "#fffdf6", INK, 0.5);
    for (let u = x + 8; u < x + w - 6; u += 3) L([u, y + 5], [u, y + 13], "rgba(60,50,40,.6)", 0.6);
    for (const u of [x + 5, x + w - 5]) L([u, y + 2], [u, y + 16], "#7c2e1f", 2);
  };
  const biwa = (x: number, y: number) => {
    O(x, y, 11.5, 15, "#c98f52", INK, 0.9);
    R(x - 2.4, y - 36, 4.8, 24, "#8a5a34", INK, 0.7);
    poly([[x - 2.4, y - 36], [x + 2.4, y - 36], [x + 6, y - 43], [x, y - 45]], "#5a3a24", INK, 0.6);
    R(x - 6.5, y + 6, 13, 2.6, "#3a2a22");
    for (const u of [-1.6, 0, 1.6]) L([x + u, y - 36], [x + u, y + 7], "#fff3d6", 0.5);
    for (const u of [-6, 6]) O(x + u, y - 4, 1.6, 2.6, "#5a3a24");
  };
  /** 床に置いた箏（横長） */
  const so = (x: number, y: number, w = 52) => {
    poly([[x, y + 3], [x + 4, y], [x + w - 4, y], [x + w, y + 3], [x + w, y + 10], [x, y + 10]], "#a8744a", INK, 0.8);
    for (let i = 0; i < 5; i++) L([x + 3, y + 2 + i * 1.6], [x + w - 3, y + 2 + i * 1.6], "#fff3d6", 0.5);
    for (let i = 0; i < 5; i++) L([x + 10 + i * 8, y + 1], [x + 12 + i * 8, y + 9], "#3a2a22", 1);
  };
  /** 尼。頭に白い布をかぶる。tatsu なら立った姿 */
  const ama = (x: number, y0: number, kinu: string, s = 1.2, tatsu = false) => {
    O(x, y0 + 1, 9 * s, 2.6 * s, "rgba(60,45,30,.2)");
    let y = y0;
    if (tatsu) {
      y = y0 - 10 * s;
      poly([[x - 6 * s, y0], [x - 7 * s, y - 2 * s], [x + 7 * s, y - 2 * s], [x + 6 * s, y0]], kinu, INK, 0.8);
    }
    poly([[x - (tatsu ? 7 : 9) * s, y], [x - 6 * s, y - 8 * s], [x, y - 10.5 * s], [x + 6 * s, y - 8 * s], [x + (tatsu ? 7 : 9) * s, y], [x, y + 1.6 * s]], kinu, INK, 0.8);
    path([[x - 4.6 * s, y - 7.4 * s], [x + 3.4 * s, y - 0.6 * s]], "#c9a24a", 2.2 * s);
    poly([[x - 5.4 * s, y - 5.8 * s], [x - 4.9 * s, y - 13.4 * s], [x - 2.4 * s, y - 16.4 * s], [x + 2.4 * s, y - 16.4 * s], [x + 4.9 * s, y - 13.4 * s], [x + 5.4 * s, y - 5.8 * s], [x, y - 7.6 * s]], "#fffdf6", INK, 0.8);
    O(x, y - 11.6 * s, 3 * s, 3.2 * s, "#fbeedb", INK, 0.6);
    for (const u of [-1.2, 1.2]) L([x + (u - 0.5) * s, y - 11.6 * s], [x + (u + 0.5) * s, y - 11.5 * s], INK, 0.7);
  };
  /** 寺の堂。冬は屋根に雪 */
  const do_ = (x: number, y: number, w: number, h: number) => {
    f.tono(x, y, w, h);
    if (yuki) R(x + 0.5, y + 0.5, w - 1, h - 1, "rgba(250,252,252,.68)");
  };
  /** 草ぶきの小さな家（屋根つき） */
  const kusaya = (x: number, y: number) => {
    O(x, y + 13, 44, 8, KAGE);
    R(x - 30, y - 16, 60, 28, "#a98a58", INK, 0.8);
    for (let u = -27; u < 30; u += 4) L([x + u, y - 16], [x + u, y + 12], "rgba(70,50,28,.5)", 0.7);
    R(x - 8, y - 10, 16, 22, "#4a3628", INK, 0.6);
    poly([[x - 42, y - 12], [x + 42, y - 12], [x + 24, y - 42], [x - 24, y - 42]], yuki ? "#f3f6f6" : "#b59a5c", INK, 0.9);
    for (let u = -36; u <= 36; u += 6) L([x + u, y - 13], [x + u * 0.6, y - 41], yuki ? "rgba(150,160,165,.5)" : "rgba(107,84,40,.45)", 0.7);
    R(x - 26, y - 45, 52, 5, "#7a5f34", INK, 0.6);
  };
  /** 柴の垣 */
  const shibagaki = (x0: number, x1: number, y: number, h = 18) => {
    for (let x = x0, i = 0; x <= x1; x += 2.6, i++) L([x, y], [x + ((i * 7) % 5) - 2, y - h - ((i * 5) % 5)], ["#8a6240", "#a67c4e", "#6f4d30"][i % 3], 1.7);
    for (const v of [5, 13]) L([x0 - 1, y - v], [x1 + 1, y - v], "#5f4128", 1.6);
  };
  /** 柴の戸（垣の切れ目の、押し上げて開く戸） */
  const shibanoto = (x: number, y: number) => {
    for (const u of [-17, 17]) R(x + u - 2, y - 40, 4, 41, "#6b4a32", INK, 0.6);
    poly([[x - 23, y - 38], [x + 23, y - 38], [x + 17, y - 49], [x - 17, y - 49]], yuki ? "#f3f6f6" : "#b59a5c", INK, 0.8);
    for (let u = -13; u <= 1; u += 2.4) L([x + u, y], [x + u, y - 29], ["#a67c4e", "#8a6240"][Math.round(u) & 1], 1.8);
    for (const v of [5, 15, 25]) L([x - 14, y - v], [x + 2, y - v], "#5f4128", 1.4);
  };
  /** 竹を透かして立てた垣 */
  const suigaki = (x0: number, x1: number, y: number, h = 30) => {
    for (let x = x0; x <= x1; x += 6) {
      L([x, y], [x, y - h], "#6f7f3a", 3.2);
      L([x, y], [x, y - h], "#a9b563", 1.8);
    }
    for (const v of [7, h - 7]) L([x0 - 2, y - v], [x1 + 2, y - v], "#7f7a3a", 2.2);
  };
  /** 角のある鹿 */
  const shika = (x: number, y: number) => {
    O(x, y + 1, 17, 3.6, KAGE);
    for (const u of [-9, -6, 6, 9]) L([x + u, y - 9], [x + u, y], "#7a5334", 2.4);
    O(x, y - 13, 13, 6.6, "#a9743f", INK, 0.8);
    O(x - 12, y - 14, 3, 3, "#f3ead8");
    poly([[x + 7, y - 15], [x + 13, y - 28], [x + 18, y - 26], [x + 13, y - 11]], "#a9743f", INK, 0.8);
    O(x + 18, y - 29, 5.4, 3.8, "#a9743f", INK, 0.8);
    O(x + 19, y - 30, 0.9, 0.9, INK);
    for (const s of [0, 4]) path([[x + 14 + s, y - 32], [x + 10 + s, y - 41], [x + 13 + s, y - 49]], "#6b4a32", 1.7);
    for (const [a, b] of [[10, -41], [14, -41]] as const) L([x + a, y + b], [x + a + 6, y + b - 4], "#6b4a32", 1.5);
  };
  const sakura = (x: number, y: number, s = 1.2) => f.ki(x, y, ["#f0bcc4", "#fadfe1", "#f3ccd2"], null, s);
  /** すすきの株 */
  const susuki = (x: number, y: number) => {
    for (const [u, h] of [[-11, 26], [-5, 34], [1, 30], [8, 36], [13, 24]] as const) {
      path([[x, y], [x + u * 0.4, y - h * 0.6], [x + u, y - h]], "#9a9a5c", 1.4);
      path([[x + u, y - h], [x + u + 5, y - h - 5], [x + u + 10, y - h - 3]], "#f6efd8", 3.4);
    }
    for (const u of [-13, -7, 6, 12]) path([[x, y], [x + u, y - 14]], "#8fa05c", 1.4);
  };
  /** 草の花。c は花の色 */
  const kusabana = (x: number, y: number, c: string, h = 14) => {
    for (const [u, v] of [[-5, 0.8], [0, 1], [5, 0.75]] as const) {
      path([[x, y], [x + u, y - h * v]], "#5f8a44", 1.2);
      for (const q of [-1.8, 0, 1.8]) O(x + u + q, y - h * v - Math.abs(q) * 0.3, 1.7, 1.5, c);
    }
  };
  /** 降る雪。家の中（nozoku）には降らせない（屋根は絵のために外しただけ） */
  const yukifuru = (nozoku: readonly Rect[]) => {
    for (let i = 0; i < 90; i++) {
      const x = (i * 61.3) % W, y = (i * 97.1) % H;
      if (!nozoku.some((r) => x > r[0] - 8 && x < r[2] + 8 && y > r[1] - 40 && y < r[3] + 30)) O(x, y, 1.7, 1.7, "rgba(255,255,255,.95)", "rgba(150,165,175,.5)", 0.3);
    }
  };
  /** 夜。tsuki＝月、hi＝灯のあかり [x, y, 半径] */
  const yoru = (tsuki: Pt, hi: readonly (readonly [number, number, number])[]) => {
    R(0, 0, W, H, "rgba(22,32,84,.46)");
    for (const [x, y, r] of hi) {
      const q = g.createRadialGradient(x, y, 1, x, y, r);
      q.addColorStop(0, "rgba(255,196,104,.62)");
      q.addColorStop(1, "rgba(255,190,90,0)");
      g.fillStyle = q;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    O(tsuki[0], tsuki[1], 11, 11, "#f7e7b4");
  };
  return { ...f, g, yuki, ha, ko, matsu, kigi, ji, yama, kitayama, ie, shoji, sunoko, jibutsu, tsukue, biwa, so, ama, do_, kusaya, shibagaki, shibanoto, suigaki, shika, sakura, susuki, kusabana, yukifuru, yoru };
}
export type Iorie = ReturnType<typeof iorie>;

/** 季節と昼夜を決めると、庵の中の絵になる */
export type Iorinaka = (k: Kisetsu, yoru: boolean) => Naka & { tokoro: readonly Basho[] };

/** 庵の中の1枚。mono は年中あるもの、kisetsu は季節で変わる1か所 */
export function iorinaka(o: { title: string; lead: string; w: number; h: number; mono: readonly Basho[]; kisetsu: KisetsuBasho; kaku: (e: Iorie, k: Kisetsu, yoru: boolean) => void }): Iorinaka {
  return (k, yoru) => {
    const list: readonly Basho[] = [...o.mono, { id: "kisetsu", ...o.kisetsu[k] }];
    return {
      title: o.title, lead: o.lead, w: o.w, h: o.h, tokoro: list,
      at: (x, y) => sagasu(list, x, y),
      draw: (cv, pick) => {
        const g = junbi(cv, o.w, o.h);
        if (!g) return;
        const e = iorie(g, o.w, o.h, k);
        withTarget(g, () => {
          o.kaku(e, k, yoru);
          const p = list.find((t) => t.id === pick);
          if (p) e.waku(...p.r);
          for (const t of list) e.nafuda(t.fuda![0], t.fuda![1], [t.name], t.id === pick, o.w);
          e.kita(o.w - 17, 17);
        });
      },
    };
  };
}
