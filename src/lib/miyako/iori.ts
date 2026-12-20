/**
 * 山里の庵（2026-12-18 ユーザー「平安京になったら、隠棲できるようにもしたい」→ 12-20 案を承認）。変わるのは住まいだけで、点数・位階・修行の段は変えない。
 * 根拠は E:/A2A/_work/kobun-insei/research.md（辞典と原典で照合）。隠棲は住み方の語で、出家していなくてもできる（源氏物語「橋姫」の八の宮）。
 * 5か所とも都の外の遠い所なので、地図では方角だけを合わせ、近くに寄せて描く（札に本当の距離を書く）。
 */
import type { Pt } from "./art";
import { STORAGE_KEYS } from "../storageKeys";

/** 地図の名札 */
export const MY_IORI = "わが庵";
export type Iori = {
  id: string;
  name: string;
  yomi: string;
  /** 大極殿から見た方角と、おおよその距離（km） */
  muki: string;
  km: number;
  /** 地図で庵を描く所 */
  p: Pt;
  yukari: string;
  text: string;
  /** 元の本文と訳。出典の名 */
  hon: readonly [hon: string, yaku: string, src: string];
};
export const IORI: readonly Iori[] = [
  {
    id: "hino", name: "日野山", yomi: "ひのやま", muki: "南東", km: 12, p: [41, 39.5], yukari: "鴨長明『方丈記』",
    text: "鴨長明が、60歳に近づいて小さな庵を結んだ山。約3m四方の「方丈」の庵で、『方丈記』もここで書いた。",
    hon: ["ただ静かなるを望みとし、憂へなきを楽しみとす。", "ただ静かなことを望みとし、心配のないことを楽しみとしている。", "方丈記"],
  },
  {
    id: "ohara", name: "大原", yomi: "おおはら", muki: "北北東", km: 14, p: [30, -6], yukari: "建礼門院、鴨長明",
    text: "比叡山の西の山里。平清盛の娘の建礼門院は、平家が滅びたあと、ここの寂光院のそばに庵を結んだ。",
    hon: ["尋ね来て道わけわぶる人もあらじ幾重も積もれ庭の白雪", "訪ねて来て、道を踏み分けかねて困る人もいないだろう。幾重にも積もれ、庭の白雪よ。", "寂然法師・新古今集"],
  },
  {
    id: "ono", name: "小野", yomi: "おの", muki: "北東", km: 7, p: [45, -2], yukari: "惟喬親王『伊勢物語』、浮舟『源氏物語』",
    text: "比叡山の西のふもと。皇太子になれなかった惟喬親王が移り住み、雪の正月に在原業平が訪ねた。",
    hon: ["忘れては夢かとぞ思ふ思ひきや雪踏み分けて君を見むとは", "ふと忘れては、夢かと思う。思っただろうか、いや、思いもしなかった。雪を踏み分けて、あなたにお目にかかろうとは。", "在原業平・伊勢物語、古今集"],
  },
  {
    id: "saga", name: "嵯峨", yomi: "さが", muki: "西", km: 7, p: [-9, 13], yukari: "祇王『平家物語』、西行",
    text: "小倉山の東のふもと。平清盛に捨てられた祇王が、母と妹と尼になって移り住んだ。",
    hon: ["小倉山ふもとの里に木の葉散れば梢に晴るる月を見るかな", "小倉山のふもとの里に木の葉が散ると、梢に晴れて見える月を見ることだなあ。", "西行・新古今集"],
  },
  {
    id: "uji", name: "宇治", yomi: "うじ", muki: "南南東", km: 15, p: [30, 45], yukari: "喜撰法師、八の宮『源氏物語』",
    text: "都の南の、川の流れる山里。『源氏物語』の八の宮は、出家しないまま姫君たちとここで暮らした。",
    hon: ["わが庵は都のたつみしかぞ住む世をうぢ山と人はいふなり", "私の庵は都の南東にあり、このように住んでいる。世をつらいと思って住む宇治山だと、人は言っているそうだ。", "喜撰法師・古今集"],
  },
];
export const ioriOf = (id: string | null | undefined): Iori | undefined => IORI.find((i) => i.id === id);

/** 住んでいる庵（都に住んでいれば null） */
export function readIori(): string | null {
  try {
    return ioriOf(localStorage.getItem(STORAGE_KEYS.kyotoIori))?.id ?? null;
  } catch {
    return null;
  }
}
export function writeIori(id: string | null): void {
  try {
    if (id) localStorage.setItem(STORAGE_KEYS.kyotoIori, id);
    else localStorage.removeItem(STORAGE_KEYS.kyotoIori);
  } catch {
    /* 保存できない端末では、開いている間だけ */
  }
}
