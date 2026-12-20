/**
 * 町で見つける出来事と図鑑（2026-12-18 ユーザー「町に出来事が起こっているのを見つける」「図鑑を埋めていく楽しみ」「出来事を見つけるとその意味を知る」）。
 * みんなの平安京（/kyoto）の地図で、古典の場面が起きている。押すと短い解説が出て、図鑑のますが埋まる。
 * - 1件＝DEKIGOTO の1行。出る条件は3つだけ：場所の段階ができている・昼か夜か・季節
 * - 地図に「ここを押す」の印は出さない。手がかりは、図鑑の空いたますの「いつ・どこ」だけ
 * - 解説（kaisetsu）は出来事＋常識を一言。** で囲んだ所が常識。文は AI 作成で、2026-12-18 にユーザーが一覧を見て承認した
 *   （E:/A2A/_work/kobun-machi/dekigoto.py。引用の照合と場所の根拠は同じ所の zukan12b.py・episode.md）。
 *   13件目から先の文は 2026-12-19 に承認（同じ所の dekigoto2.py・dekigoto3.py）
 * - 場所が推定のもの：雲林院・東三条殿の南院・小川・貫之の家・香炉峰の雪の部屋（登華殿）・鷹司小路の待ち伏せの所・良秀の家・
 *   小式部内侍のいた建物（飛香舎）・紀伊守の家・土塀のくずれた家・廃院・更級日記の家
 * - 原文に場所が無く、自由に置いたもの：大納言の邸・除目の家・木登りの庭・竹取の翁の家・六条院（物語の中の邸）
 * 絵は dekigotoArt.ts、地図に描くのは scene.ts、ふだんから見える家や庭（BASHO）は world.ts。
 */
import { STORAGE_KEYS } from "../storageKeys";
import { KYOTO_STAGES, type KyotoCapital } from "../kyoto";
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
  /** 東西の道を行く牛車。道の向きに傾ける */
  michi?: boolean;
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
  season?: "冬" | "葵祭の前" | "年の初め" | "梅のころ" | "桜のころ" | "春" | "夏" | "秋";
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
  /** 家を建てずに空けておく所（場面の手前が隠れないように） */
  aki?: Rect;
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
  // 2026-12-19 に足した出来事の場所
  { id: "mushi", r: [26.1, 6.1, 26.9, 6.9], stage: "heian-sento", aki: [26.1, 6.1, 27.4, 7.4] },
  { id: "ki", r: [28.1, 11.1, 28.9, 11.9], stage: "heian-sento", aki: [28.1, 11.1, 29.4, 12.4] },
  // 原文に地名は無い。「山もと近」い所とだけあるので、都の外の山すそに置く
  { id: "taketori", r: [3.6, -9.6, 5.6, -7.6], stage: "heian-sento", aki: [3.6, -9.6, 6.1, -7.1] },
  // 中川＝東京極大路ぞいに南へ流れ、二条のあたりで鴨川に入る（日本歴史地名大系・日本国語大辞典）。法成寺から南だけを描く
  { id: "nakagawa", r: [32.5, 3.6, 33.5, 4.5], stage: "heian-sento", aki: [32.5, 3.6, 34, 5] },
  { id: "tsuiji", r: [28.1, 20.1, 28.9, 20.9], stage: "heian-sento", aki: [27.9, 20.1, 29.6, 21.6] },
  { id: "haiin", r: [30.1, 21.1, 30.9, 21.9], stage: "heian-sento", aki: [30.1, 21.1, 31.4, 22.4] },
  { id: "sanjo", r: [26.1, 13.1, 26.9, 13.9], stage: "heian-sento", aki: [26.1, 13.1, 27.4, 14.4] },
  { id: "jimoku", r: [22.1, 14.1, 22.9, 14.9], stage: "heian-sento", aki: [20.7, 14.1, 24.5, 15.7] },
  // 紅梅殿＝五条坊門の北、西洞院の両側（日本国語大辞典）
  { id: "kobai", r: [24.1, 17.1, 24.9, 17.9], stage: "heian-sento", aki: [24.1, 17.1, 25.4, 18.4] },
  // 光源氏の六条院＝源氏物語の中の邸。六条のあたりに置く
  { id: "rokujo", r: [29.1, 25.1, 30.9, 26.9], stage: "heian-sento", aki: [29.1, 25.1, 31.4, 27.4] },
  // 2026-12-20 に足した12件の場所。原文に所の書かれないもの（落窪・蜻蛉・和泉・敦兼・空泣き・芥川）は、自由に置いた
  { id: "higashiichi", r: [20.1, 28.1, 21.9, 28.9], stage: "ichi", aki: [20.1, 28.1, 22.4, 29.6] },
  { id: "ochikubo", r: [28.1, 7.1, 28.9, 7.9], stage: "heian-sento", aki: [28.1, 7.1, 29.4, 8.4] },
  { id: "kagero", r: [25.1, 3.1, 25.9, 3.9], stage: "heian-sento", aki: [25.1, 3.1, 26.9, 5] },
  { id: "izumi", r: [28.1, 3.1, 28.9, 3.9], stage: "heian-sento", aki: [28.1, 3.1, 29.4, 4.4] },
  // 樋口小路（y 21）と富小路（x 31）の角の北西
  { id: "higuchi", r: [30.1, 20.1, 30.9, 20.9], stage: "heian-sento" },
  // 五条大路（y 20）の北
  { id: "shunzei", r: [26.1, 19.1, 26.9, 19.9], stage: "heian-sento", aki: [26.1, 19.1, 27.7, 20.6] },
  { id: "atsukane", r: [22.1, 12.1, 22.9, 12.9], stage: "heian-sento", aki: [22.1, 12.1, 23.4, 13.4] },
  { id: "akutagawa", r: [20.1, 1.1, 20.9, 1.9], stage: "heian-sento", aki: [20.1, 1.1, 21.4, 2.4] },
  // 2026-12-20 暦と陰陽道。どちらの家も、原文に所は書かれない
  { id: "monoimi", r: [30.1, 7.1, 30.9, 7.9], stage: "heian-sento", aki: [30.1, 7.1, 31.4, 8.6] },
  { id: "tomonori", r: [26.1, 15.1, 26.9, 15.9], stage: "heian-sento", aki: [26.1, 15.1, 27.4, 16.4] },
  { id: "heichu", r: [22.1, 18.1, 22.9, 18.9], stage: "heian-sento", aki: [22.1, 18.1, 23.4, 19.4] },
  // 平城京。京の外の春日の里・春日野・佐保は、方角だけを合わせて置いた所。猿沢の池は興福寺の南（デジタル大辞泉・ブリタニカ）
  { id: "kasuga", r: [45.2, 13.2, 46.4, 14.4], stage: "heijo-sento", aki: [44.6, 13.2, 47.4, 15.6] },
  { id: "sarusawa", r: [40.8, 12.4, 42.6, 13.5], stage: "kofukuji", name: "猿沢の池", aki: [40, 12.1, 43.6, 15] },
  { id: "kasugano", r: [44.8, 9.6, 47.8, 12.2], stage: "heijo-sento", name: "春日野" },
  // 西市の南の、人の集まる所
  { id: "nishiichi", r: [9.3, 32.3, 11.2, 33.1], stage: "heijo-ichi", aki: [8.9, 32.1, 11.5, 33.7] },
  { id: "saho", r: [35.1, 1.5, 36.1, 2.5], stage: "heijo-sento", aki: [34.6, 1.5, 37.2, 4] },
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
  {
    id: "mushimezuru", name: "虫めづる姫君", itsu: "昼", doko: "左京の大納言の邸", src: "堤中納言物語", text: "5328d046a7",
    miru: "縁先に虫かごが並び、姫君が手の上の毛虫を見つめている",
    kaisetsu: "蝶よりも毛虫が好きな姫君は、育つようすを見たいと言う。眉も抜かず、歯も染めない。**貴族の女性は、大人になると眉を抜き、歯を黒く染めた。**",
    stage: "heian-sento", hour: "昼", mid: [26.5, 6.62], w: 1.6,
    yaku: [
      { e: "mushikago", at: [26.3, 6.66] }, { e: "mushihime", at: [26.7, 6.56] },
      { e: "warawa", at: [26.18, 6.98] }, { e: "nyobo2", at: [27.04, 6.5], flip: true },
    ],
  },
  {
    id: "oeyama", name: "大江山の歌", itsu: "昼", doko: "内裏の後宮", src: "十訓抄",
    miru: "簾から半分身を出した女房が、貴族の袖を引きとめている",
    kaisetsu: "「丹後の母へやった使いは帰ったか」とからかわれた小式部内侍は、その場で歌を返した。**「ふみも見ず」は、「踏みもせず」と「文も見ず」の掛詞。**",
    stage: "dairi", hour: "昼", mid: dairi(502, 674), w: 0.78, mae: true,
    yaku: [
      { e: "sodehiki", at: dairi(488, 650), s: 0.42 },
    ],
  },
  {
    id: "inu-seimei", name: "道長の犬と晴明", itsu: "昼", doko: "法成寺の門の前", src: "宇治拾遺物語",
    miru: "白い犬が、寺へ入ろうとする人の衣のすそをくわえている",
    kaisetsu: "犬が止めるので安倍晴明に占わせると、道から呪いの物が出てきた。**占いは、陰陽師の仕事。**晴明はこの寺ができる前に亡くなっていて、史実とは合わない。",
    stage: "hojoji", hour: "昼", mid: [33.2, 2.25], w: 1.8,
    yaku: [
      { e: "inuhiku", at: [33.1, 2.26] }, { e: "kuge3", at: [33.72, 2.3], flip: true },
      { e: "otoko", at: [32.55, 2.35] }, { e: "otoko", at: [32.82, 2.75] },
    ],
  },
  {
    id: "kinobori", name: "高名の木登り", itsu: "昼", doko: "ある邸の庭", src: "徒然草",
    miru: "高い木から人が下りてくる。下で男が見上げている",
    kaisetsu: "名人は、軒の高さまで下りてきたところで、初めて「気をつけて下りよ」と言った。失敗は、易しい所で起こるからだ。**「高名」は、名高いこと。**平安時代より後の話。",
    stage: "heian-sento", hour: "昼", mid: [28.5, 11.2], w: 2,
    yaku: [
      { e: "oriru", at: [28.7, 11.62] }, { e: "meijin", at: [29.0, 11.6] }, { e: "warawa", at: [28.5, 11.8] },
    ],
  },
  {
    id: "kyukon", name: "貴公子たちの求婚", itsu: "昼と夜", doko: "都の外の山すそ", src: "竹取物語", text: "86b5308b5a",
    miru: "竹やぶの家の前に、貴公子が五人並んでいる",
    kaisetsu: "かぐや姫のうわさを聞いた男たちのうち、五人だけがあきらめず、夜も昼も通ってきた。**求婚することを「よばふ」という。**",
    stage: "heian-sento", mid: [4.8, -8.3], w: 2.8,
    yaku: [
      { e: "hikari", at: [4.62, -8.63], akari: true }, { e: "okina3", at: [4.89, -8.34] },
      { e: "kuge", at: [4.6, -7.75] }, { e: "kuge2", at: [4.87, -7.84] }, { e: "kuge5", at: [5.09, -7.98] },
      { e: "kuge4", at: [5.25, -8.16] }, { e: "kuge3", at: [5.35, -8.4] },
    ],
  },
  {
    id: "katatagae", name: "方違え", itsu: "夜", doko: "東京極大路ぞいの中川", src: "源氏物語",
    miru: "牛車が、川のそばの家の門へ入っていく",
    kaisetsu: "左大臣の邸が、内裏から見て悪い方角に当たった。光源氏は、中川のほとりの紀伊守の家へ泊まりに行く。**悪い方角を避けて別の所に泊まることを「方違え」という。**",
    stage: "heian-sento", hour: "夜", mid: [32.3, 4], w: 2.5, pic: 0.5,
    yaku: [
      { e: "ushiguruma", at: [30.6, 4.05], to: [32.5, 4.05], sec: 22, flip: true, michi: true },
      { e: "otoko", at: [30.1, 4.1], to: [32, 4.1], sec: 22 },
      { e: "kuge4", at: [32.9, 4.16], flip: true }, { e: "taimatsu", at: [32.78, 3.94], akari: true, s: 0.9 },
    ],
  },
  {
    id: "tsuiji", name: "築地のくづれ", itsu: "夜", doko: "東の五条のあたり", src: "伊勢物語",
    miru: "くずれた土塀の前に番人がすわり、離れて男が立っている",
    kaisetsu: "男は、土塀のくずれた所から女のもとへ通っていた。家の主人が気づき、毎晩番人を置いた。**土をつき固めた塀を「築地」という。**",
    stage: "heian-sento", hour: "夜", mid: [28.62, 20.85], w: 1.9,
    yaku: [
      { e: "bannin", at: [28.54, 21.04] }, { e: "kuge3", at: [29.24, 20.98], flip: true },
      { e: "taimatsu", at: [28.32, 21.08], akari: true, s: 0.7 },
    ],
  },
  {
    id: "haiin", name: "廃院の怪", itsu: "夜", doko: "五条に近い荒れた院", src: "源氏物語", text: "249a2e97df",
    miru: "荒れた院で、灯りがふっと消える",
    kaisetsu: "光源氏が女と泊まった夜、枕もとに別の女の姿が現れ、連れの女は息絶えた。**人にとりついてたたる霊を「物の怪」という。**",
    stage: "heian-sento", hour: "夜", mid: [30.5, 21.5], w: 1.6,
    yaku: [
      { e: "kuge", at: [30.6, 21.68] },
      { e: "yurameku", at: [30.32, 21.76], akari: true }, { e: "ayakashi", at: [30.88, 21.42], akari: true, s: 1.15 },
    ],
  },
  {
    id: "monogatari", name: "物語にふける少女", itsu: "夜", doko: "三条のあたり", src: "更級日記", text: "a2bfd6cb02",
    miru: "夜ふけの家に灯りが一つ。少女が冊子に顔をうずめている",
    kaisetsu: "『更級日記』の作者は、おばから『源氏物語』を全部もらい、昼も夜も読みつづけた。**このころの物語は、手で書き写して読まれた。**",
    stage: "heian-sento", hour: "夜", mid: [26.5, 13.5], w: 1.3, mae: true,
    yaku: [
      { e: "heya", at: [26.5, 13.5], s: 0.72 }, { e: "yomu", at: [26.56, 13.56], s: 0.95 },
      { e: "tomosu", at: [26.26, 13.72], akari: true, s: 0.85 },
    ],
  },
  {
    id: "jimoku", name: "除目の夜", itsu: "年の初め（1〜2月）の夜", doko: "左京の貴族の家", src: "枕草子", text: "5ce9ba8c46",
    miru: "門の前に車と人が集まり、知らせを待っている",
    kaisetsu: "今年こそ国司になれると人が集まったのに、夜明けまで、門をたたく音はしなかった。**除目は、役人を任命する儀式。国司は春に決まる。**",
    stage: "heian-sento", hour: "夜", season: "年の初め", mid: [22.5, 14.95], w: 3.4,
    yaku: [
      kuruma("ajiro", 21.05, 15.1), kuruma("birouge", 23.75, 15.1),
      { e: "kuge4", at: [22.15, 15.2] }, { e: "okina3", at: [22.38, 15.08] }, { e: "otoko", at: [22.6, 15] }, { e: "otoko", at: [22.86, 14.98], flip: true },
      { e: "onna", at: [22.64, 15.46] }, { e: "kuge2", at: [22.78, 15.24], flip: true },
      { e: "taimatsu", at: [22.04, 15.02], akari: true, s: 0.8 }, { e: "taimatsu", at: [23.06, 14.98], akari: true, s: 0.8 },
    ],
  },
  {
    id: "kochi", name: "東風吹かば", itsu: "梅のころ（2月）", doko: "五条の紅梅殿", src: "大鏡", text: "b34f00e739",
    miru: "旅に出る人が、庭の梅を見上げている",
    kaisetsu: "大宰府へ流される菅原道真が、「主人がいなくても春を忘れるな」と庭の梅に歌をよんだ。**「東風（こち）」は、東から吹く春の風。**",
    stage: "heian-sento", season: "梅のころ", mid: [24.62, 17.55], w: 1.7,
    yaku: [
      { e: "ume", at: [24.48, 17.66] }, { e: "ume", at: [24.16, 17.8], s: 0.75 },
      { e: "michizane", at: [24.78, 17.74] }, { e: "nimochi", at: [25.16, 17.68] }, { e: "nyobo", at: [24.94, 17.4], flip: true },
    ],
  },
  {
    id: "motosuke", name: "元輔の落馬", itsu: "葵祭の前（5月の前半）", doko: "一条大路", src: "宇治拾遺物語",
    miru: "冠の落ちた老人が、馬のそばで車の人々に話している",
    kaisetsu: "馬から落ちた清原元輔は、冠が落ちるのは当たり前だと、笑う人々に説いた。清少納言の父である。**冠は、束ねた髪を中に入れて留める。**元輔には、その髪がなかった。",
    stage: "aoi", season: "葵祭の前", mid: [21.55, -2.4], w: 3,
    yaku: [
      kuruma("birouge", 20.75, -2.85), kuruma("ajiro", 21.9, -2.85),
      { e: "motosuke", at: [21.3, -2.12] }, { e: "hirou", at: [21.66, -2.2] }, { e: "karauma", at: [22.35, -2.2] },
      { e: "warau", at: [20.5, -2.1] }, { e: "onna", at: [20.85, -2.05] }, { e: "otoko", at: [22.85, -2.35], flip: true },
    ],
  },
  {
    id: "yukinari", name: "行成の冠", itsu: "昼", doko: "内裏の清涼殿", src: "十訓抄",
    miru: "冠を庭へ投げ捨てられた貴族が、落ち着いてすわっている",
    kaisetsu: "藤原実方に冠を打ち落とされても、藤原行成は騒がず、静かにわけをたずねた。見ていた帝は、行成を蔵人頭に取り立てた。**蔵人頭は、帝のそばに仕える蔵人所の長官。**",
    stage: "dairi", hour: "昼", mid: dairi(510, 907), w: 0.82, mae: true,
    yaku: [{ e: "koniwa", at: dairi(505, 905), s: 0.32 }],
  },
  {
    id: "utaawase", name: "歌合", itsu: "春（3〜5月）の夜", doko: "内裏の清涼殿", src: "沙石集",
    miru: "左右に分かれた人々の前で、二つの歌が読み上げられている",
    kaisetsu: "壬生忠見の「恋すてふ」は、平兼盛の歌に敗れた。帝が兼盛の歌を小声で口ずさんだのが決め手になった。**歌合は、左右に分かれて歌の優劣を競う行事。**",
    stage: "dairi", hour: "夜", season: "春", mid: dairi(618, 748), w: 1, mae: true,
    yaku: [
      { e: "utaawase", at: dairi(632, 764), akari: true, s: 0.42 },
      { e: "tomosu", at: dairi(552, 640), akari: true, s: 0.36 }, { e: "tomosu", at: dairi(802, 800), akari: true, s: 0.36 },
    ],
  },
  {
    id: "kemari", name: "蹴鞠と猫", itsu: "桜のころ（4月の前半）の昼", doko: "光源氏の六条院", src: "源氏物語",
    miru: "桜の庭で貴族たちが鞠を蹴り、猫の綱が簾を引き開けている",
    kaisetsu: "簾のすきまから、柏木は、かねて思いを寄せていた女三の宮の姿を見てしまう。光源氏の妻である。**蹴鞠は、鞠を地に落とさないように蹴り続ける遊び。**",
    stage: "heian-sento", hour: "昼", season: "桜のころ", mid: [30.1, 26.2], w: 2.7,
    yaku: [
      { e: "misu", at: [30, 25.86] }, { e: "sakura", at: [29.2, 26.4] }, { e: "sakura", at: [31.1, 26.2] }, { e: "sakura", at: [29.8, 27.3], s: 0.8 },
      { e: "kuge2", at: [30.5, 26.2], flip: true }, { e: "keru", at: [29.82, 26.62] }, { e: "keru2", at: [30.62, 26.66] },
      { e: "kuge", at: [30.3, 27.0] }, { e: "mari", at: [30.25, 26.72] },
    ],
  },
  // ---- 平城京（文は 2026-12-19 に承認。E:/A2A/_work/kobun-machi/dekigoto-nara.py） ----
  {
    id: "uikoburi", name: "初冠", itsu: "昼", doko: "平城京の東、春日の里", src: "伊勢物語", text: "f9c215dd74",
    miru: "里の家のすきまから、若い男が美しい姉妹をのぞき見ている",
    kaisetsu: "都が平安京へ移ったあとの奈良。元服したばかりの男が、美しい姉妹を見つけ、着ていた狩衣のすそを切って歌を贈った。**男子の成人の儀式を「元服」「初冠」という。**",
    stage: "heijo-sento", hour: "昼", mid: [45.9, 13.95], w: 2.2,
    yaku: [
      { e: "harakara", at: [45.75, 13.75] }, { e: "kakine", at: [45.3, 14.42] }, { e: "kakine", at: [46.5, 14.42] },
      { e: "shinobu", at: [46.02, 14.56] }, { e: "otoko", at: [45.72, 14.95] },
    ],
  },
  {
    id: "uneme", name: "猿沢の池の采女", itsu: "昼", doko: "興福寺の南、猿沢の池", src: "大和物語",
    miru: "池のほとりに帝と人々が集まり、水の面を見つめている",
    kaisetsu: "帝に一度召されたきりの采女が、悲しみのあまり池に身を投げた。帝はほとりに出かけ、人々に歌をよませた。**采女は、地方の豪族の娘などから選ばれ、帝の食事に仕えた女官。**",
    stage: "kofukuji", hour: "昼", mid: [40.95, 12.85], w: 2.6,
    yaku: [
      { e: "tamamo", at: [41.35, 12.95] }, { e: "mikado", at: [40.5, 12.75] }, { e: "yomite", at: [40.62, 13.1], flip: true },
      { e: "naraon", at: [40.25, 12.95] }, { e: "naraon2", at: [40.2, 13.25] }, { e: "nara3", at: [40.5, 13.45] },
    ],
  },
  {
    id: "sabauri", name: "鯖売りの翁", itsu: "昼", doko: "東大寺の大仏殿の前", src: "今昔物語集",
    miru: "鯖をかついだ老人が、大仏殿の前で呼び止められている",
    kaisetsu: "聖武天皇は夢のお告げで、最初に来た鯖売りの老人を大仏の供養の席に上げた。老人は消え、鯖は経典に変わっていた。**新しい仏像に眼を入れる儀式を「開眼供養」という。**",
    stage: "daibutsu", hour: "昼", mid: [47.05, 7.95], w: 2,
    yaku: [
      { e: "sabauri", at: [47.38, 7.86] }, { e: "yobu", at: [46.96, 7.88] }, { e: "nara2", at: [46.76, 8.04] },
      { e: "hoshi", at: [46.6, 8.24] },
    ],
  },
  {
    id: "ryunobori", name: "猿沢の池の竜", itsu: "昼", doko: "興福寺の南、猿沢の池", src: "宇治拾遺物語",
    miru: "池のまわりに人が集まり、竜が登るのを待っている",
    kaisetsu: "僧の恵印が「竜が登る」とうその札を立てると、ほかの国からも人が集まった。恵印まで本気になって見に行ったが、竜は出なかった。**「ゆかし」は、見たい、知りたいという気持ち。**",
    stage: "kofukuji", hour: "昼", mid: [42.05, 13.75], w: 2.5,
    yaku: [
      { e: "fuda", at: [41.75, 13.72] }, { e: "otoko", at: [42.1, 13.68] }, { e: "onna", at: [42.3, 13.74] }, { e: "kuge3", at: [42.5, 13.66], flip: true },
      { e: "warawa", at: [42.2, 13.95] }, { e: "onna2", at: [42.45, 14.0] }, { e: "otoko", at: [41.95, 14.1] }, { e: "hoshi", at: [42.75, 13.9], flip: true },
      { e: "hanazo", at: [42.35, 14.35] },
    ],
  },
  {
    id: "nishinoichi", name: "西の市の絹", itsu: "昼", doko: "平城京の西市", src: "万葉集",
    miru: "市の店先で、買った絹を広げた人が、しょんぼりしている",
    kaisetsu: "一人で市へ行き、よく見比べずに絹を買って失敗した、という歌。恋の相手を選びそこねた嘆きとする説もある。**都には、役所が取りしまる東の市と西の市があった。**",
    stage: "heijo-ichi", hour: "昼", mid: [10.4, 32.5], w: 2.1,
    yaku: [
      { e: "kinuuri", at: [10.15, 32.42] }, { e: "shonbori", at: [10.8, 32.72] }, { e: "onna", at: [10.25, 32.95] }, { e: "otoko", at: [9.6, 32.6] },
    ],
  },
  {
    id: "dakyu", name: "春日野の打毬", itsu: "年の初め（1〜2月）の昼", doko: "平城京の東、春日野", src: "万葉集",
    miru: "野原で貴族たちが毬を打って遊んでいる。空に黒い雲が出ている",
    kaisetsu: "遊ぶうちに雷雨になったが、宮中には帝のそばを守る人がいなかった。罰として、全員が外出を禁じられた。**打毬は、杖で毬を打って競う遊び。**",
    stage: "heijo-sento", hour: "昼", season: "年の初め", mid: [46.2, 10.65], w: 3,
    yaku: [
      { e: "dakyu", at: [45.95, 11.05] }, { e: "dakyu2", at: [46.6, 10.9] }, { e: "tama", at: [46.42, 11.3] },
      { e: "dakyu2", at: [46.95, 11.7] }, { e: "dakyu", at: [46.1, 11.6] }, { e: "nara3", at: [46.0, 10.5] },
      { e: "raiun", at: [46.75, 11.1], s: 0.85 },
    ],
  },
  {
    id: "unagi", name: "夏やせに鰻", itsu: "夏（6〜8月）の昼", doko: "平城京の北、佐保の家", src: "万葉集",
    miru: "やせた男に、友人が鰻をすすめて笑っている",
    kaisetsu: "大伴家持が、やせた石麻呂に「夏やせには鰻がよい」と歌でからかった。続けて「鰻を取ろうとして川に流されるな」ともよんだ。**『万葉集』には、人をからかう歌もある。**",
    stage: "heijo-sento", hour: "昼", season: "夏", mid: [35.8, 2.35], w: 1.7,
    yaku: [
      { e: "unagi", at: [35.6, 2.3] }, { e: "yase", at: [36.08, 2.26] }, { e: "oke", at: [35.75, 2.62] }, { e: "naraon", at: [35.35, 2.35] },
    ],
  },
  // ---- 文学史の棚をうめる12件（2026-12-20） ----
  {
    id: "ichi-heichu", name: "市で見そめた女", itsu: "昼", doko: "東市の南", src: "平中物語",
    miru: "市の店先で、簾の向こうの女に、男が文をさし出している",
    kaisetsu: "平中は、市で見そめた娘と結ばれた。だが上司や上皇の供、方塞がりで何日も行けず、娘は尼になった。**方塞がりは、行く方角に神がいて行けないこと。**",
    stage: "ichi", hour: "昼", mid: [21, 28.45], w: 2,
    yaku: [
      { e: "sukikage", at: [20.8, 28.35] }, { e: "fumi", at: [21.14, 28.56] },
      { e: "onna", at: [21.62, 28.42] }, { e: "warawa", at: [21.75, 28.66] },
    ],
  },
  {
    id: "ochikubo", name: "縫ひ物をする姫君", itsu: "夜", doko: "中納言の邸", src: "落窪物語", text: "431b9a342b",
    miru: "夜ふけの部屋で、姫君が着物を縫わされている",
    kaisetsu: "継母は姫君を床の低い部屋に住まわせ、「落窪の君」と呼ばせて、夜も着物を縫わせた。**婿の衣装を用意するのは、妻の家の仕事。**",
    stage: "heian-sento", hour: "夜", mid: [28.5, 7.5], w: 1.4, mae: true,
    yaku: [{ e: "nuihime", at: [28.5, 7.5], s: 0.78 }, { e: "tomosu", at: [28.26, 7.74], akari: true, s: 0.85 }],
  },
  {
    id: "nageki", name: "嘆きつつ", itsu: "夜", doko: "道綱の母の家", src: "蜻蛉日記", text: "0213bea23e",
    miru: "閉まった門を、牛車で来た男がたたいている",
    kaisetsu: "ほかの女のもとへ通う夫の兼家が、明け方に来て門をたたいた。作者は開けさせず、翌朝、歌を送った。**当時は、夫が妻の家に通う結婚が多かった。**",
    stage: "heian-sento", hour: "夜", mid: [25.7, 3.95], w: 1.9,
    yaku: [
      { e: "nyobo", at: [25.42, 3.66], s: 0.9 }, { e: "tataku", at: [25.68, 4.0] },
      { e: "ushiguruma", at: [26.45, 4.04] }, { e: "otoko", at: [25.22, 4.14] },
      { e: "taimatsu", at: [25.1, 4.16], akari: true, s: 0.7 },
    ],
  },
  {
    id: "tachibana", name: "橘の花", itsu: "夏（6〜8月）の昼", doko: "和泉式部の家", src: "和泉式部日記", text: "0fa06efdfe",
    miru: "垣根のそばの少年が、縁の女の人に白い花の枝を見せている",
    kaisetsu: "亡くなった宮に仕えていた少年が、宮の弟からの橘の花を届けに来た。新しい恋の始まり。**橘の花の香りは、昔の恋人を思い出させるものとされた。**",
    stage: "heian-sento", hour: "昼", season: "夏", mid: [28.66, 3.66], w: 1.6,
    yaku: [{ e: "hashii", at: [28.46, 3.52] }, { e: "kakine", at: [29.16, 3.62] }, { e: "tachibana", at: [28.78, 4.0] }],
  },
  {
    id: "tsuchimikado-aki", name: "土御門殿の秋", itsu: "秋（9〜11月）の昼", doko: "土御門殿", src: "紫式部日記", text: "068cd465f4",
    miru: "木々の色づいた邸の庭で、僧たちが経をよんでいる",
    kaisetsu: "藤原道長の邸で、娘の彰子が出産を待つ。木々が色づき、僧の読経が昼も夜も続く。**お産のとき、后は内裏を出て実家へもどる。**",
    stage: "tsuchimikado", hour: "昼", season: "秋", mid: [31.5, 1.05], w: 1.6,
    yaku: [
      { e: "momiji", at: [31.14, 1.1], s: 0.8 }, { e: "momiji", at: [31.84, 0.8], s: 0.75 },
      { e: "dokyo", at: [31.36, 0.94], s: 0.9 }, { e: "dokyo", at: [31.56, 0.94], s: 0.9 }, { e: "dokyo", at: [31.76, 0.94], s: 0.9 },
      { e: "nyobo", at: [31.2, 0.86], s: 0.8 },
    ],
  },
  {
    id: "wakamurasaki", name: "若紫やさぶらふ", itsu: "冬（12〜2月）の夜", doko: "土御門殿", src: "紫式部日記",
    miru: "祝いの席で、酔った貴族が几帳の向こうの女房をのぞいている",
    kaisetsu: "皇子の祝いの夜、藤原公任が「若紫はいるか」と紫式部をさがした。『源氏物語』は、もう読まれていた。**生まれて五十日目の祝いを「五十日」といい、子に餅をふくませる。**",
    stage: "tsuchimikado", hour: "夜", season: "冬", mid: [31.47, 0.75], w: 1.4, mae: true,
    yaku: [{ e: "ika", at: [31.47, 0.75], s: 0.8 }, { e: "tomosu", at: [31.1, 0.68], akari: true, s: 0.8 }],
  },
  {
    id: "taika", name: "安元の大火", itsu: "夜", doko: "東南の樋口富小路", src: "方丈記", text: "76758ae087",
    miru: "家々が燃え、人々が荷物を持って逃げていく",
    kaisetsu: "風の強い夜、都の東南から出た火が西北へ広がり、都の三分の一が焼けたという。火が出たのは、戌の時。**戌の時は、午後8時ごろ。**",
    stage: "heian-sento", hour: "夜", mid: [30.3, 20.65], w: 2.2,
    yaku: [
      { e: "nimochi", at: [30.6, 21.02], to: [29.4, 21.02], sec: 9 }, { e: "onna2", at: [30.3, 21.04], to: [29.1, 21.04], sec: 10 },
      { e: "warawa", at: [30.5, 21.06], to: [29.3, 21.06], sec: 10 }, { e: "otoko", at: [29.9, 20.6], flip: true },
      { e: "honoo", at: [30.3, 20.36], akari: true, s: 0.8 }, { e: "honoo", at: [30.68, 20.62], akari: true }, { e: "honoo", at: [30.7, 20.22], akari: true, s: 0.7 },
    ],
  },
  {
    id: "tadanori", name: "忠度の都落ち", itsu: "夜", doko: "五条の俊成の家", src: "平家物語", text: "4c8f90856b",
    miru: "門の前で、鎧の武士が老人に巻物をさし出している",
    kaisetsu: "都を落ちる平忠度が引き返し、歌の師の俊成に、自分の歌の巻物を預けた。**天皇や上皇の命で作る歌集が「勅撰集」。歌が入るのは、大きな名誉だった。**",
    stage: "heian-sento", hour: "夜", mid: [26.85, 19.95], w: 1.9,
    yaku: [
      { e: "okina3", at: [26.5, 20.0] }, { e: "makimono", at: [26.76, 20.06] }, { e: "karauma", at: [27.2, 20.0] },
      { e: "musha", at: [27.5, 20.04] }, { e: "taimatsu", at: [26.24, 20.1], akari: true, s: 0.7 },
    ],
  },
  {
    id: "nue", name: "鵺退治", itsu: "夜", doko: "内裏の紫宸殿", src: "平家物語",
    miru: "御殿の上の黒い雲に怪物がいて、武士が矢を向けている",
    kaisetsu: "夜ごと黒い雲が御殿をおおい、帝がおびえた。源頼政が雲へ矢を放つと、怪物が落ちてきた。**「鵺」は夜に鳴く鳥、トラツグミのこと。声が不吉とされた。**",
    stage: "dairi", hour: "夜", mid: dairi(670, 830), w: 1.15, mae: true,
    yaku: [
      { e: "nue", at: dairi(760, 800), s: 0.32, akari: true }, { e: "yorimasa", at: dairi(645, 925), s: 0.5 },
      { e: "otoko", at: dairi(590, 960), s: 0.45 }, { e: "taimatsu", at: dairi(565, 975), akari: true, s: 0.42 },
    ],
  },
  {
    id: "atsukane", name: "敦兼の北の方", itsu: "夜", doko: "左京の敦兼の家", src: "古今著聞集", text: "956e5deab8",
    miru: "白菊の庭に向かって、縁の男が笛を吹いている",
    kaisetsu: "妻は夫の顔をきらい、口もきかなくなった。静かな月の夜、夫が篳篥を吹いて歌うと、妻の心はもとにもどった。**篳篥は、雅楽で使う竹の縦笛。**",
    stage: "heian-sento", hour: "夜", mid: [22.5, 12.5], w: 1.4,
    yaku: [{ e: "hichiriki", at: [22.5, 12.56], s: 0.85 }],
  },
  {
    id: "akutagawa", name: "芥川", itsu: "夜", doko: "大内裏の東", src: "伊勢物語", text: "3d0d7bf6ee",
    miru: "雷の鳴る中、弓を持った男が古い倉の戸口を守っている",
    kaisetsu: "男が女を盗み出したが、雷雨の夜、あれはてた倉の中で、女は鬼に食われてしまった。**矢を入れて身につける道具を「胡簶」という。**",
    stage: "heian-sento", hour: "夜", mid: [20.56, 1.3], w: 2,
    yaku: [
      { e: "kura", at: [20.42, 1.42], s: 0.8 }, { e: "mamoru", at: [20.86, 1.78] },
      { e: "raiun", at: [21.25, 1.45], akari: true, s: 0.62 },
    ],
  },
  {
    id: "soranaki", name: "平中の空泣き", itsu: "夜", doko: "平中の家", src: "古本説話集",
    miru: "顔が真っ黒になった男が鏡を見ている。屏風のかげで妻が笑う",
    kaisetsu: "平中は、女の前でうそ泣きをするため、水の小びんを持ち歩いた。気づいた妻が墨を入れ、顔は真っ黒になった。**「空泣き」の「空」は、うその、という意味。**",
    stage: "heian-sento", hour: "夜", mid: [22.5, 18.5], w: 1.4, mae: true,
    yaku: [{ e: "soranaki", at: [22.5, 18.5], s: 0.78 }, { e: "tomosu", at: [22.34, 18.16], akari: true, s: 0.75 }],
  },
  {
    id: "monoimi", name: "物忌みの門", itsu: "昼", doko: "左京の、門を閉じた家", src: "枕草子",
    miru: "門を閉じた家から、使いの人が文を持ったまま帰っていく",
    kaisetsu: "手紙を届けに行った使いが、物忌みだからと断られ、そのまま持って帰ってきた。清少納言は、がっかりするものに数える。**物忌みの日は、門を閉じて家にこもり、人に会わない。**",
    stage: "heian-sento", hour: "昼", mid: [30.72, 7.86], w: 1.9,
    yaku: [{ e: "monoimi", at: [30.8, 7.6], s: 0.72 }, { e: "tsukai", at: [30.62, 8.3], to: [31.3, 8.3], sec: 14 }],
  },
  {
    id: "tomonori", name: "方違えの夜の衣", itsu: "夜", doko: "三条の南の、知り合いの家", src: "古今和歌集",
    miru: "泊まりに来た客に、家の主人が衣をかけている",
    kaisetsu: "紀友則は、方違えに行った家で、主人に衣を借りた。翌朝、移り香が濃かったとよんだ歌をそえて返した。**方違えでは、出かける前の夜に、別の方角の家に泊まる。**",
    stage: "heian-sento", hour: "夜", mid: [26.5, 15.5], w: 1.4, mae: true,
    yaku: [{ e: "kinukase", at: [26.5, 15.5], s: 0.78 }, { e: "tomosu", at: [26.24, 15.76], akari: true, s: 0.8 }],
  },
  {
    id: "jisou", name: "時を知らせる声", itsu: "夜", doko: "内裏の清涼殿", src: "枕草子",
    miru: "暗い庭で、弓を持った役人が声を上げ、札に杭をさしている",
    kaisetsu: "寒い夜中、役人が弓の弦を鳴らし、「時、丑三つ」などと知らせて回る。**一つの「時」は約2時間で、四つに分ける。丑三つは、午前2時から2時半ごろ。**",
    stage: "dairi", hour: "夜", mid: dairi(606, 792), w: 0.74, mae: true,
    yaku: [{ e: "jisou", at: dairi(616, 806), s: 0.5 }, { e: "taimatsu", at: dairi(566, 826), akari: true, s: 0.4 }],
  },
];

export const dekigotoOf = (id: string): Dekigoto | undefined => DEKIGOTO.find((d) => d.id === id);
const stageNo = (id: string) => KYOTO_STAGES.findIndex((s) => s.id === id) + 1;
/** その場所がもうできているか（built＝できた段階の数） */
export const basyoReady = (stage: string, built: number): boolean => stageNo(stage) > 0 && stageNo(stage) <= built;

const JST = 9 * 3600e3;
/** 冬＝12〜2月。年の初め＝1〜2月（国司の決まる春の除目のころ）。梅のころ＝2月。桜のころ＝4月の前半。春＝3〜5月。夏＝6〜8月。秋＝9〜11月。葵祭の前＝5月1日〜14日（今の葵祭は5月15日）。日本時間で数える */
export function inSeason(season: Dekigoto["season"], ms: number): boolean {
  if (!season) return true;
  const t = new Date(ms + JST),
    m = t.getUTCMonth() + 1;
  if (season === "冬") return m === 12 || m <= 2;
  if (season === "年の初め") return m <= 2;
  if (season === "梅のころ") return m === 2;
  if (season === "桜のころ") return m === 4 && t.getUTCDate() <= 15;
  if (season === "春") return m >= 3 && m <= 5;
  if (season === "夏") return m >= 6 && m <= 8;
  if (season === "秋") return m >= 9 && m <= 11;
  return m === 5 && t.getUTCDate() <= 14;
}
/** どちらの都の話か */
export const miyakoOf = ({ stage }: { stage: string }): KyotoCapital | undefined => KYOTO_STAGES.find((s) => s.id === stage)?.capital;
export type Ima = { capital: KyotoCapital; built: number; hour: number; rise: number; set: number; ms: number };
/** いま町で起きている出来事。昼＝日の出から日の入りまで */
export function dekigotoNow({ capital, built, hour, rise, set, ms }: Ima): Dekigoto[] {
  const now = hour >= rise && hour < set ? "昼" : "夜";
  return DEKIGOTO.filter((d) => miyakoOf(d) === capital && basyoReady(d.stage, built) && (!d.hour || d.hour === now) && inSeason(d.season, ms));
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
