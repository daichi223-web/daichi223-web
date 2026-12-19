/**
 * 町で見つける出来事と図鑑（2026-12-18 ユーザー「町に出来事が起こっているのを見つける」「図鑑を埋めていく楽しみ」「出来事を見つけるとその意味を知る」）。
 * みんなの平安京（/kyoto）の地図で、古典の場面が起きている。押すと短い解説が出て、図鑑のますが埋まる。
 * - 1件＝DEKIGOTO の1行。出る条件は3つだけ：場所の段階ができている・昼か夜か・季節
 * - 地図に「ここを押す」の印は出さない。手がかりは、図鑑の空いたますの「いつ・どこ」だけ
 * - 解説（kaisetsu）は出来事＋常識を一言。** で囲んだ所が常識。文は AI 作成で、2026-12-18 にユーザーが一覧を見て承認した
 *   （E:/A2A/_work/kobun-machi/dekigoto.py。引用の照合と場所の根拠は同じ所の zukan12b.py・episode.md）
 * - 場所が推定のもの：雲林院・東三条殿の南院・小川・貫之の家・香炉峰の雪の部屋（登華殿）・鷹司小路の待ち伏せの所・良秀の家
 * 絵は dekigotoArt.ts、地図に描くのは scene.ts、ふだんから見える家や庭（BASHO）は world.ts。
 */
import { STORAGE_KEYS } from "../storageKeys";
import { KYOTO_STAGES } from "../kyoto";
import { at as dairi } from "./dairi";
import type { Pt, Rect } from "./art";
import type { Sugata } from "./dekigotoArt";

/** 場面の中の人や物。to があれば、sec 秒かけて at から to へ歩くのをくり返す */
export type Yaku = {
  e: Sugata;
  at: Pt;
  to?: Pt;
  sec?: number;
  /** 大きさ（内裏の中は小さく） */
  s?: number;
  flip?: boolean;
  /** 火など、夜の暗さの上に明るく描く */
  akari?: boolean;
};
export type Dekigoto = {
  /** 端末の記録の鍵。変えない */
  id: string;
  name: string;
  /** 図鑑の手がかり */
  itsu: string;
  doko: string;
  /** 町で見えるもの（図鑑の絵の説明） */
  miru: string;
  kaisetsu: string;
  src: string;
  /** アプリにある教材 */
  text?: string;
  /** この段階ができたら起こる */
  stage: string;
  hour?: "昼" | "夜";
  season?: "冬" | "葵祭の前";
  /** 図鑑の絵の真ん中と、広さ（町） */
  mid: Pt;
  w: number;
  /** 図鑑の絵で、歩く人がどこまで進んだ所か（0〜1。無ければ 0.45） */
  pic?: number;
  /** 手前の屋根に隠さず、yaku の並び順に重ねて描く（絵巻の吹抜屋台のように、屋根を開けて見せる。内裏） */
  mae?: boolean;
  yaku: readonly Yaku[];
};

/** ふだんから見える場所。町家はここを空けて建ち、自分の家の土地にも選べない */
export type Basho = {
  id: string;
  r: Rect;
  stage: string;
  name?: string;
  /** 都の外の野（葬送の地）。敷地を押しても説明が出る */
  no?: boolean;
};
export const BASHO: readonly Basho[] = [
  { id: "unrin", r: [18.5, -14.3, 20.5, -12.2], stage: "heian-sento", name: "雲林院" },
  { id: "seimei", r: [24.1, -0.95, 24.9, -0.15], stage: "heian-sento", name: "安倍晴明の家" },
  { id: "tsurayuki", r: [30.12, 3.1, 30.88, 3.8], stage: "heian-sento", name: "貫之の家" },
  { id: "ogawa", r: [23.3, -4.4, 23.7, -2.3], stage: "heian-sento" },
  { id: "ryoshu", r: [19.2, 15.2, 19.95, 15.95], stage: "heian-sento" },
  { id: "minami", r: [24.05, 10.05, 24.95, 10.95], stage: "higashisanjo" },
  // 葬送の地。鳥辺野（清水寺 43.6, 23.7 の南西から大谷本廟 38.9, 24.7 と阿弥陀ヶ峰のふもとまで）と蓮台野（上品蓮台寺 13.5, −10.8）は今の場所から出した位置。化野は都の西 約7km（x −35）と遠いので、方角を合わせて近くに描く
  { id: "toribeno", r: [37.6, 23.2, 41.4, 27.8], stage: "heian-sento", name: "鳥辺野", no: true },
  { id: "rendaino", r: [10.8, -12.6, 14.4, -9.4], stage: "heian-sento", name: "蓮台野", no: true },
  { id: "adashino", r: [-10.4, 0.2, -7.2, 3.4], stage: "heian-sento", name: "化野", no: true },
];

/** 内裏の中の人の大きさ */
const D = 0.5;
const kuruma = (e: Sugata, x: number, y: number): Yaku => ({ e, at: [x, y] });

export const DEKIGOTO: readonly Dekigoto[] = [
  {
    id: "bodaiko", name: "雲林院の菩提講", itsu: "昼", doko: "雲林院", src: "大鏡", text: "61ad02e1df",
    miru: "寺の庭で、老人が二人、笑いながら話しこんでいる",
    kaisetsu: "たいそう年を取った二人が、昔の帝や藤原氏の話を始めた。歴史物語『大鏡』の始まり。**菩提講は、極楽往生を願って法華経の話を聞く会。**",
    stage: "heian-sento", hour: "昼", mid: [19.45, -12.85], w: 1.9,
    yaku: [
      { e: "okina", at: [19.3, -12.95] }, { e: "okina2", at: [19.5, -13.1], flip: true },
      { e: "onna", at: [19.9, -13.2] }, { e: "otoko", at: [20.05, -12.95] }, { e: "hoshi", at: [19.75, -12.75] },
      { e: "kuge", at: [18.95, -12.6] }, { e: "onna2", at: [19.2, -12.5] },
    ],
  },
  {
    id: "keisha", name: "南の院の競射", itsu: "昼", doko: "東三条殿の南", src: "大鏡", text: "08ac4e0173",
    miru: "二人が的に向かって弓を引いている",
    kaisetsu: "道長が「わが家から帝や后が出るなら当たれ」と言って射ると、矢は的の真ん中に当たった。**娘が后になり、その子が帝になると、家が力をにぎる。**",
    stage: "higashisanjo", hour: "昼", mid: [24.5, 10.5], w: 1.5,
    yaku: [
      { e: "ite", at: [24.22, 10.66] }, { e: "ite2", at: [24.36, 10.84] }, { e: "mato", at: [24.8, 10.2] },
      { e: "kuge", at: [24.02, 10.12] }, { e: "otoko", at: [24.2, 10.0] }, { e: "kuge2", at: [24.75, 10.8] },
    ],
  },
  {
    id: "okinamaro", name: "翁丸と命婦のおとど", itsu: "昼", doko: "内裏の清涼殿", src: "枕草子", text: "ff9c2346eb",
    miru: "縁で猫が眠り、庭のすみに犬がうずくまっている",
    kaisetsu: "帝の猫をおどした犬の翁丸は、内裏を追い出されたが、数日後にもどってきた。猫は位をもらっていた。**清涼殿に上がれるのは、帝に許された人だけ。**",
    stage: "dairi", hour: "昼", mid: dairi(632, 764), w: 0.6, mae: true,
    yaku: [
      { e: "niwa", at: dairi(625, 755), s: 0.34 },
      { e: "neko", at: dairi(599, 752), s: 0.42 }, { e: "inu", at: dairi(660, 772), s: 0.42 },
    ],
  },
  {
    id: "kimodameshi", name: "肝試し", itsu: "夜", doko: "大内裏", src: "大鏡", text: "3b84921e74",
    miru: "暗い中を、三人が別々の方へ歩いていく",
    kaisetsu: "花山天皇に命じられた三兄弟のうち、二人は逃げ帰り、道長だけが大極殿まで行った。出発は丑の刻のころ。**丑の刻は、午前2時ごろ。**",
    stage: "daidairi", hour: "夜", mid: [16.1, 2.7], w: 3.4,
    yaku: [
      { e: "kuge", at: [16.4, 2.7], to: [16.05, 3.75], sec: 16 },
      { e: "kuge2", at: [16.2, 2.6], to: [14.6, 3.3], sec: 20, flip: true },
      { e: "kuge3", at: [16.6, 2.55], to: [17.0, 1.3], sec: 18 },
    ],
  },
  {
    id: "genjo", name: "羅城門の鬼と琵琶", itsu: "夜", doko: "朱雀大路から羅城門", src: "今昔物語集",
    miru: "貴族が子どもの供を連れ、南へ南へと歩いていく",
    kaisetsu: "消えた宝の琵琶の音をたどると、羅城門の上で鬼がひいていた。**羅城門は、朱雀大路の南の端に立つ都の正門。**",
    stage: "rajomon", hour: "夜", mid: [16, 34.7], w: 3, pic: 0.93,
    yaku: [
      { e: "kuge", at: [16.05, 24], to: [16.05, 34.7], sec: 60 },
      { e: "warawa", at: [15.95, 23.65], to: [15.95, 34.35], sec: 60 },
    ],
  },
  {
    id: "nekomata", name: "猫また", itsu: "夜", doko: "一条の近くの小川", src: "徒然草",
    miru: "川に落ちた法師のそばで、犬がしっぽをふっている",
    kaisetsu: "化け物の猫まただと思ったら、自分の飼い犬だった。法師は連歌の帰り。**連歌は、何人かで上の句と下の句を付け合う遊び。**平安時代より後の話。",
    stage: "heian-sento", hour: "夜", mid: [23.55, -2.95], w: 1.1,
    yaku: [{ e: "ochita", at: [23.5, -2.95] }, { e: "inuo", at: [23.87, -3.1] }],
  },
  {
    id: "kazan-shukke", name: "花山院の出家", itsu: "夜", doko: "安倍晴明の家の前", src: "大鏡", text: "f7aee682ff",
    miru: "月の下を、二人の人影が東へ急ぐ",
    kaisetsu: "藤原道兼にだまされて、花山天皇が寺へ向かう。晴明は空のしるしを見て、帝が位をおりると知った。**空を見て吉凶を読むのも、陰陽師の仕事。**",
    stage: "heian-sento", hour: "夜", mid: [24.6, -0.2], w: 1.7,
    yaku: [
      { e: "kuge3", at: [23.4, 0.02], to: [26.6, 0.02], sec: 18 },
      { e: "kuge", at: [23.1, 0.02], to: [26.3, 0.02], sec: 18 },
    ],
  },
  {
    id: "tosa", name: "土佐からの帰京", itsu: "夜", doko: "貫之の家と伝えられる所", src: "土佐日記", text: "a2a8093ed5",
    miru: "こわれた門の前で、人々が立ちつくしている",
    kaisetsu: "何年ぶりかに帰ったわが家は、ひどく荒れていた。**国司は、四年ほどの任期で地方を治め、終わると都へ帰る。**",
    stage: "heian-sento", hour: "夜", mid: [30.75, 3.75], w: 2.1,
    yaku: [
      { e: "okina", at: [30.46, 4.0] }, { e: "onna", at: [30.62, 3.98] },
      { e: "otoko", at: [30.3, 4.06] }, { e: "warawa", at: [30.56, 4.12] },
      { e: "ushiguruma", at: [31.4, 4.04] },
    ],
  },
  {
    id: "kuruma-arasoi", name: "車争ひ", itsu: "葵祭の前（5月の前半）", doko: "一条大路", src: "源氏物語", text: "364673ceb1",
    miru: "大路が見物の車で埋まり、一台だけ後ろへ押しやられている",
    kaisetsu: "葵の上の一行が、六条御息所の車を押しのけた。御息所は、身分をかくして来ていた。**わざと粗末な姿をすることを「やつす」という。**",
    stage: "aoi", season: "葵祭の前", mid: [26.4, -2.75], w: 4,
    yaku: [
      ...[24.2, 25.05, 26.75, 27.6, 28.45, 29.3].map((x, i) => kuruma(i % 2 ? "birouge" : "ajiro", x, -2.42)),
      // 押しのけた葵の上の車と、後ろへ押しやられた御息所の車
      kuruma("birouge", 25.9, -2.42),
      kuruma("ajiro", 26.0, -3.35),
      { e: "otoko", at: [25.75, -2.9] }, { e: "otoko", at: [25.98, -2.94] }, { e: "otoko", at: [26.2, -2.9], flip: true },
    ],
  },
  {
    id: "koroho", name: "香炉峰の雪", itsu: "冬", doko: "内裏の後宮", src: "枕草子",
    miru: "一つの部屋だけ、簾が高く巻き上がっている",
    kaisetsu: "「香炉峰の雪は」と中宮に問われ、清少納言は簾を上げさせて答えた。白居易の詩に、簾を上げて雪を見る句がある。**漢詩は、宮中の人々の教養だった。**",
    stage: "dairi", season: "冬", mid: dairi(628, 492), w: 0.6, mae: true,
    yaku: [
      { e: "yuki", at: dairi(634, 494), s: 0.36 }, { e: "sudare", at: dairi(606, 492), s: D },
      { e: "nyobo", at: dairi(609, 466), s: D }, { e: "nyobo2", at: dairi(613, 512), s: D, flip: true },
    ],
  },
  {
    id: "kazan-yumi", name: "花山院に弓を射る", itsu: "夜", doko: "鷹司小路のあたり", src: "栄花物語",
    miru: "馬で帰る一行を、弓を持った人がねらっている",
    kaisetsu: "恋人を取られたと思いちがいをした藤原伊周のため、弟の隆家が花山院をおそった。**平安時代は、男が女の家へ通うのがふつうだった。**",
    stage: "heian-sento", hour: "夜", mid: [27.1, 0.9], w: 2, pic: 0.85,
    yaku: [
      { e: "ite2", at: [26.6, 1.02] }, { e: "otoko", at: [26.45, 0.98] },
      { e: "uma", at: [28.9, 1.0], to: [27.3, 1.0], sec: 14 },
      { e: "otoko", at: [29.3, 1.0], to: [27.7, 1.0], sec: 14, flip: true },
    ],
  },
  {
    id: "ryoshu", name: "絵仏師良秀", itsu: "昼と夜", doko: "都の大路", src: "宇治拾遺物語", text: "31d11bf2f8",
    miru: "燃える家の向かいで、男が笑っている",
    kaisetsu: "自分の家が焼けるのを見て、良秀は炎の描き方がわかったと喜んだ。**不動明王は、背に炎を負った姿で描かれる。**",
    stage: "heian-sento", mid: [19.75, 15.75], w: 2,
    yaku: [
      { e: "honoo", at: [19.62, 15.62], akari: true },
      { e: "warau", at: [20.12, 16.22] }, { e: "otoko", at: [19.35, 16.1] },
      { e: "onna", at: [19.2, 16.0] }, { e: "warawa", at: [19.45, 16.2] },
    ],
  },
];

export const dekigotoOf = (id: string): Dekigoto | undefined => DEKIGOTO.find((d) => d.id === id);
const stageNo = (id: string) => KYOTO_STAGES.findIndex((s) => s.id === id) + 1;
/** その場所がもうできているか（built＝できた段階の数） */
export const basyoReady = (stage: string, built: number): boolean => stageNo(stage) > 0 && stageNo(stage) <= built;

const JST = 9 * 3600e3;
/** 冬＝12〜2月。葵祭の前＝5月1日〜14日（今の葵祭は5月15日）。日本時間で数える */
export function inSeason(season: Dekigoto["season"], ms: number): boolean {
  if (!season) return true;
  const t = new Date(ms + JST),
    m = t.getUTCMonth() + 1;
  return season === "冬" ? m === 12 || m <= 2 : m === 5 && t.getUTCDate() <= 14;
}
export type Ima = { built: number; hour: number; rise: number; set: number; ms: number };
/** いま町で起きている出来事。昼＝日の出から日の入りまで */
export function dekigotoNow({ built, hour, rise, set, ms }: Ima): Dekigoto[] {
  const now = hour >= rise && hour < set ? "昼" : "夜";
  return DEKIGOTO.filter((d) => basyoReady(d.stage, built) && (!d.hour || d.hour === now) && inSeason(d.season, ms));
}
/** 時刻 t（秒）のときの場所 */
export function tokoro(y: Yaku, t: number): Pt {
  if (!y.to) return y.at;
  const k = (t / (y.sec ?? 20)) % 1;
  return [y.at[0] + (y.to[0] - y.at[0]) * k, y.at[1] + (y.to[1] - y.at[1]) * k];
}

/** 見つけた出来事の id（この端末） */
export function readFound(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STORAGE_KEYS.kyotoDekigoto) ?? "[]");
    return Array.isArray(v) ? DEKIGOTO.map((d) => d.id).filter((id) => v.includes(id)) : [];
  } catch {
    return [];
  }
}
/** 見つけたことを覚え、覚えたあとの全部を返す。now＝いま画面が持っている分（保存できない端末でも増えるように） */
export function addFound(id: string, now: readonly string[]): string[] {
  const all = [...new Set([...readFound(), ...now, ...(dekigotoOf(id) ? [id] : [])])];
  try {
    localStorage.setItem(STORAGE_KEYS.kyotoDekigoto, JSON.stringify(all));
  } catch {
    /* 保存できない端末では、開いている間だけ */
  }
  return all;
}
