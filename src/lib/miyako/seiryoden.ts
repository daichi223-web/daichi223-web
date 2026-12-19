/**
 * 清涼殿の中（2026-12-19 ユーザー「平安京は内裏を細部まで見たい」）。屋根を外して、南から見下ろした間取り。北が上、東が右。
 * 間取りの根拠は E:/A2A/_work/kobun-machi/dairi-research.md の 2・5（世界大百科事典・日本国語大辞典・大辞泉ほか）。1間を同じ大きさの升目にした（実寸は未照合）。
 * 西廂の5室と2つの上の御局の間数、殿上の間の長さ、滝口と黒戸の位置は推定。解説の文は 2026-12-20 にユーザー確認
 */
import { INK, line as L, poly, withTarget, type Pt } from "./art";
import { hitoAt, suwaruAt } from "./dekigotoArt";

/** 升目1間の大きさと、北西の角 */
const U = 56, V = 46, X0 = 22, Y0 = 62;
export const SEIRYO_W = 390, SEIRYO_H = 666;
const px = (c: number) => X0 + c * U, py = (r: number) => Y0 + r * V;
/** [左の列, 上の行, 右の列, 下の行] */
type Waku = readonly [number, number, number, number];
export type Heya = { id: string; name: string; yomi: string; r: Waku; text: string; more?: readonly [string, string]; na?: readonly string[]; /** 名札を部屋の上の端から下げる分（ふつうは北の壁に重ねる） */ ny?: number };
export const HEYA: readonly Heya[] = [
  { id: "kuro", ny: 2, name: "黒戸", yomi: "くろど", r: [0.2, -1.1, 1.9, -0.25], text: "清涼殿の北、滝口の戸の西に続く細長い部屋。薪のすすで黒くなっていたので、この名があるという。『枕草子』にも出てくる。" },
  { id: "kita", ny: 2, name: "北廂", yomi: "きたびさし", r: [0, 0, 3, 1], text: "清涼殿の北の端の廂。北の廊下を通って、弘徽殿や承香殿へ行ける。", more: ["廂（ひさし）", "建物の中心の部屋のまわりに付いた、細長い部屋。"] },
  { id: "taki", ny: 2, name: "滝口", yomi: "たきぐち", r: [4.1, -1.1, 6.3, 0.5], text: "清涼殿の北東の、溝の水が落ちる所。ここに詰めて宮中を守った武士も「滝口」と呼ぶ。清涼殿に上がることは許されなかった。", more: ["名対面（なだいめん）", "宿直の人が、決まった時刻に名を名のること。"] },
  { id: "oyudono", name: "御湯殿の上", yomi: "おゆどののうえ", r: [0, 1, 1, 2], text: "西の廂の北の端の部屋。天皇に湯を用意する女房が控えた。", more: ["女房（にょうぼう）", "宮中に部屋をもらって仕える女官。"] },
  { id: "chozu", name: "御手水の間", yomi: "おちょうずのま", r: [0, 2, 1, 3], text: "天皇が毎朝、手や顔を洗った部屋。" },
  { id: "asa", name: "朝餉の間", yomi: "あさがれいのま", r: [0, 3, 1, 5], na: ["朝餉の間"], text: "天皇が簡単な食事をしたり、着替えたりする部屋。『枕草子』では、帝がここにいるときに犬の翁丸の騒ぎが起こる。" },
  { id: "daiban", name: "台盤所", yomi: "だいばんどころ", r: [0, 5, 1, 8], text: "女房たちの詰め所。食べ物をのせる台盤が置かれ、当番の女房の名を書いた札もあった。", more: ["台盤（だいばん）", "食べ物をのせる、脚のある台。"] },
  { id: "oni", name: "鬼の間", yomi: "おにのま", r: [0, 8, 1, 10], text: "壁に、白沢王という人が鬼を斬る絵が描かれていたので、この名がある。" },
  { id: "fuji", name: "藤壺の上の御局", yomi: "ふじつぼのうえのみつぼね", r: [1, 1, 2, 3], na: ["藤壺の", "上の御局"], text: "后や女御が、天皇のもとへ上がるときに控える部屋。花山天皇はこの部屋の小戸から出て、出家に向かったと『大鏡』は語る。", more: ["女御（にょうご）", "皇后・中宮の次、更衣の上の位の、天皇の妻。"] },
  { id: "hagi", name: "萩の戸", yomi: "はぎのと", r: [2, 1, 3, 3], text: "もとは、北の廂の東に面した戸の名。のちに、そのわきの部屋のあたりまでこう呼んだ。" },
  { id: "koki", name: "弘徽殿の上の御局", yomi: "こきでんのうえのみつぼね", r: [3, 1, 4, 3], na: ["弘徽殿の", "上の御局"], text: "后や女御が、天皇のもとへ上がるときに控える部屋。後宮にある自分の殿舎とは別に与えられた。『枕草子』では、戸を開けると荒海の障子が見える。" },
  { id: "yoru", name: "夜の御殿", yomi: "よるのおとど", r: [1, 3, 3, 5], text: "天皇の寝室。壁で囲まれた部屋で、妻戸から出入りした。天皇は東を枕にして寝た。", more: ["塗籠（ぬりごめ）", "まわりを壁で塗りこめた部屋。"] },
  { id: "futa", name: "二間", yomi: "ふたま", r: [3, 3, 4, 5], text: "柱と柱の間が二つあるので、この名がある。夜、天皇を守る祈りをする僧が控えた。" },
  { id: "hiru", name: "昼の御座", yomi: "ひのおまし", r: [1, 5, 4, 8], text: "天皇が昼のあいだ過ごす所。東の廂に畳を敷いた座があり、ここで政務も聞いた。奥には、休むための御帳台が置かれた。", more: ["御帳台（みちょうだい）", "まわりに帳を垂らした台。天皇が休む座。"] },
  { id: "hiru2", name: "昼の御座", yomi: "ひのおまし", r: [1, 8, 3, 10], na: [], text: "昼の御座の南の部分。西側に、物を入れる厨子が置かれた。" },
  { id: "ishi", ny: 1, name: "石灰の壇", yomi: "いしばいのだん", r: [3, 8, 4, 10], text: "土を盛り、石灰で塗り固めた床。天皇は毎朝ここで、伊勢神宮や内侍所を拝んだ。", more: ["内侍所（ないしどころ）", "神鏡をまつる所。内裏の温明殿にあった。"] },
  { id: "araumi", name: "荒海の障子", yomi: "あらうみのそうじ", r: [4, 0.5, 5, 1.5], ny: -28, text: "荒れた海と、手長・足長という怪物を描いた衝立。『枕草子』の清少納言たちは、これをこわがって笑った。裏には、宇治の網代の絵がある。" },
  { id: "kon", name: "昆明池の障子", yomi: "こんめいちのそうじ", r: [4, 2.4, 5, 3.2], na: [], text: "中国の昆明池を描いた衝立。裏には、嵯峨野で小さな鷹を使って狩りをする絵がある。" },
  { id: "hiro", ny: 72, name: "弘廂", yomi: "ひろびさし", r: [4, 1.5, 5, 10], text: "東の廂のさらに外に付いた、細長い板敷き。役人を任命する除目のときなどに、公卿が集まった。", more: ["公卿（くぎょう）", "三位以上の人と、四位の参議。"] },
  { id: "tenjo", name: "殿上の間", yomi: "てんじょうのま", r: [0, 10, 4, 11], text: "昇殿を許された公卿や殿上人、蔵人が控え、会議もした部屋。名前を書いた札が置かれ、その札に名のある人が殿上人。", more: ["昇殿（しょうでん）", "殿上の間に上がるのを許されること。"] },
  { id: "nenju", name: "年中行事の障子", yomi: "ねんちゅうぎょうじのそうじ", r: [4, 10, 5, 11], na: ["年中行事", "の障子"], text: "一年の宮中の行事の名を、表と裏に書いた衝立。" },
  { id: "naga", ny: 1, name: "長橋", yomi: "ながはし", r: [5, 10, 6.4, 11], text: "清涼殿の南東の角から、紫宸殿の後ろへ通じる細長い板の橋。" },
  { id: "koniwa", ny: 4, name: "小庭", yomi: "こにわ", r: [0, 11.5, 5, 12.6], text: "殿上の間の南の小さな庭。『十訓抄』では、藤原実方が藤原行成の冠を打ち落として、この庭へ投げ捨てた。" },
  { id: "koita", name: "小板敷", yomi: "こいたじき", r: [2, 11, 4, 11.5], na: [], text: "庭から殿上の間へ上がる所の板敷き。蔵人が控えた。" },
  { id: "niwa", ny: 2, name: "東の庭", yomi: "ひがしのにわ", r: [5, 0.5, 6.4, 10], text: "北寄りに呉竹、南寄りに河竹を植えた台があり、溝を水が流れる。" },
];
/** 部屋の真ん中（絵の中の位置） */
export const mannaka = ({ r }: Heya): Pt => [px((r[0] + r[2]) / 2), py((r[1] + r[3]) / 2)];
export const heyaAt = (x: number, y: number): Heya | undefined => {
  const c = (x - X0) / U, r = (y - Y0) / V;
  return HEYA.find(({ r: q }) => c >= q[0] && c < q[2] && r >= q[1] && r < q[3]);
};

export function drawSeiryoden(cv: HTMLCanvasElement, pick: string | null): void {
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const g: CanvasRenderingContext2D = ctx;
  const D = Math.min(3, window.devicePixelRatio || 1), k = cv.clientWidth / SEIRYO_W;
  cv.width = cv.clientWidth * D;
  cv.height = SEIRYO_H * k * D;
  g.setTransform(k * D, 0, 0, k * D, 0, 0);
  const R = (x: number, y: number, w: number, h: number, c: string, st: string | null = null, lw = 0.7) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, st, lw);
  const O = (x: number, y: number, rx: number, ry: number, c: string, st: string | null = null, lw = 0.6) => {
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = c; g.fill();
    if (st) { g.strokeStyle = st; g.lineWidth = lw; g.stroke(); }
  };
  const path = (ps: readonly Pt[], c: string, lw: number) => {
    g.beginPath(); ps.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = g.lineCap = "round"; g.stroke(); g.lineCap = "butt";
  };
  const fl = ([a, b, c, d]: Waku, col: string) => R(px(a), py(b), (c - a) * U, (d - b) * V, col);
  /** 板目（南北に長い板） */
  const ita = ([a, b, c, d]: Waku) => { for (let x = px(a) + 8; x < px(c); x += 8) L([x, py(b)], [x, py(d)], "rgba(107,74,50,.28)", 0.6); };
  /** 畳 */
  const tatami = (x: number, y: number, w: number, h: number, fuchi = "#4d6b4a") => { R(x, y, w, h, "#d9d7a0", INK, 0.6); R(x, y, w, 2.4, fuchi); R(x, y + h - 2.4, w, 2.4, fuchi); };
  /** 東西の壁・障子（高さ h。北から見えないように低く） */
  const kabe = (c0: number, c1: number, r: number, c = "#f8f2e4", h = 15) => { R(px(c0), py(r) - h, (c1 - c0) * U, h, c, INK, 0.7); R(px(c0), py(r) - h - 2, (c1 - c0) * U, 2.4, "#8f643d"); };
  /** 東西の御簾 */
  const misu = (c0: number, c1: number, r: number) => {
    const x = px(c0), w = (c1 - c0) * U, y = py(r) - 17;
    R(x, y, w, 15, "rgba(175,190,112,.92)", INK, 0.6);
    for (let i = 2; i < 15; i += 2.4) L([x, y + i], [x + w, y + i], "rgba(70,84,36,.45)", 0.5);
    for (let u = x + 14; u < x + w; u += 28) L([u, y], [u, y + 15], "#8f3f36", 1);
    R(x, y - 2, w, 3.4, "#5f7a3c");
  };
  /** 南北の仕切り（上から見た細い壁） */
  const tate = (c: number, r0: number, r1: number, col = "#f8f2e4", w = 3.4) => R(px(c) - w / 2, py(r0) - 12, w, (r1 - r0) * V, col, INK, 0.6);
  const hashira = (c: number, r: number) => { O(px(c), py(r), 3, 1.6, "rgba(60,45,30,.25)"); R(px(c) - 2, py(r) - 19, 4, 19, "#b07f4e", INK, 0.6); O(px(c), py(r) - 19, 2, 1, "#d9b07c", INK, 0.5); };
  /** 几帳 */
  const kicho = (x: number, y: number, w: number, c: string) => { R(x, y - 20, w, 18, c, INK, 0.6); for (let u = x + w / 4; u < x + w - 1; u += w / 4) L([u, y - 20], [u, y - 2], "rgba(90,50,50,.45)", 0.8); L([x - 3, y - 21], [x + w + 3, y - 21], "#4a3226", 1.8); };
  /** 朱や黒の台 */
  const dai = (x: number, y: number, w: number, d: number, c = "#a8382c") => { for (const u of [x + 2, x + w - 2]) L([u, y + d], [u, y + d + 5], "#3a2a22", 1.8); R(x, y, w, d, c, INK, 0.7); R(x + 1.5, y + 1.5, w - 3, d - 3, "rgba(255,255,255,.14)"); };
  const sara = (x: number, y: number, c = "#fffaf0") => { O(x, y, 3.4, 1.9, "#fffdf6", INK, 0.5); O(x, y - 0.8, 1.7, 1, c); };
  const S = (x: number, y: number, kinu: string, atama: "kanmuri" | "kami", s = 1.05) => suwaruAt(g, x, y, s * 1.22, kinu, atama);
  const T = (x: number, y: number, o: Parameters<typeof hitoAt>[4], s = 1.05) => hitoAt(g, x, y, s * 1.2, o);

  withTarget(g, () => {
    // 庭
    R(0, 0, SEIRYO_W, SEIRYO_H, "#f3e9cc");
    for (let i = 0; i < 240; i++) O((i * 97.3) % SEIRYO_W, (i * 61.7) % SEIRYO_H, 0.7, 0.5, "#dcc99a");
    // 溝の水。北東で落ちて滝口になる
    path([[356, -4], [356, 52], [362, 120], [360, 300], [364, 470], [362, 512]], "#8a7a5c", 13);
    path([[356, -4], [356, 52], [362, 120], [360, 300], [364, 470], [362, 512]], "#8fbccb", 9.5);
    for (const y of [26, 33, 40]) path([[351, y], [355, y + 2], [361, y]], "#fffdf6", 1.4);
    for (const y of [110, 210, 330, 430]) path([[359, y], [362, y + 6], [360, y + 12]], "#e6f4f6", 1);
    // 竹の台
    const take = (x: number, y: number, n: number, c: string) => {
      R(x - 15, y - 3, 30, 12, "#c9b184", INK, 0.7); R(x - 13, y - 1, 26, 8, "#a98f5e");
      for (let i = 0; i < n; i++) { const u = x - 11 + (i * 22) / (n - 1), h = 34 + ((i * 7) % 13); path([[u, y + 4], [u + (i % 3) - 1, y - h]], c, 1.8);
        for (let j = 0; j < 6; j++) path([[u, y - h + j * 6], [u + (j % 2 ? 6 : -6), y - h + j * 6 + 3]], j % 2 ? "#8fb05c" : "#5f8a44", 1.6); }
    };
    take(332, 168, 6, "#7c9a4c");
    take(332, 452, 5, "#6f9148");
    // 黒戸と北の廊下
    R(px(0.2), py(-1.1), 1.7 * U, 0.85 * V, "#5a4636", INK); ita([0.2, -1.1, 1.9, -0.25]);
    R(px(2.25), 0, 0.6 * U, py(0), "#c99a62", INK); ita([2.25, -1.4, 2.85, 0]);

    // 床
    R(px(0) - 5, py(0) - 4, 5 * U + 10, 11 * V + 14, "#a97b49", INK, 1);
    fl([0, 0, 3, 1], "#dcb883"); ita([0, 0, 3, 1]);
    R(px(3), py(0) - 5, 2 * U + 6, V - 11, "#f3e9cc"); // 北東の角は建物の外
    fl([0, 1, 1, 10], "#ecd9a8"); fl([1, 1, 4, 3], "#f0dfb4"); fl([3, 3, 4, 5], "#e8d3a0"); fl([1, 5, 3, 10], "#f3e4bb"); fl([3, 5, 4, 8], "#ecd9a8");
    fl([1, 3, 3, 5], "#e2cfa0");
    fl([4, 0.75, 5, 10], "#d0a26a"); ita([4, 0.75, 5, 10]);
    fl([0, 10, 4, 11], "#dcb883"); ita([0, 10, 4, 11]);
    fl([4, 10, 5, 11], "#bd8d56"); ita([4, 10, 5, 11]);
    for (const r of [2, 3, 5, 8]) L([px(0), py(r)], [px(1), py(r)], "rgba(107,74,50,.35)", 0.7);

    // 北の列から順に
    for (const c of [0, 1, 2, 3]) hashira(c, 0);
    // 荒海の障子
    { const x = px(4) + 3, y = py(1) - 2, w = U - 6; R(x, y - 34, w, 32, "#dbe7e2", "#3a2a22", 1.8);
      for (let i = 0; i < 4; i++) path(Array.from({ length: 9 }, (_, j): Pt => [x + 2 + (j * (w - 4)) / 8, y - 8 - i * 5 + (j % 2 ? -2.6 : 1)]), i % 2 ? "#5f8fa6" : "#3f6f8f", 1.1);
      // 手長を背負う足長
      path([[x + 17, y - 4], [x + 18, y - 17]], "#7a4a3a", 1.4); path([[x + 22, y - 4], [x + 20, y - 17]], "#7a4a3a", 1.4); O(x + 19, y - 19, 3, 2.6, "#c98a62", INK, 0.5);
      O(x + 20, y - 25, 2.6, 2.6, "#d9a07a", INK, 0.5); path([[x + 22, y - 23], [x + 33, y - 17], [x + 41, y - 10]], "#b8735a", 1.4); path([[x + 22, y - 24], [x + 35, y - 21], [x + 44, y - 14]], "#b8735a", 1.4); }
    kabe(0, 3, 1, "#f6ecd2"); misu(3, 4, 1);
    // 西廂の北の2室
    S(px(0.7), py(1.6), "#7fa07a", "kami", 0.95); O(px(0.26), py(1.54), 8, 4, "#a8744a", INK); O(px(0.26), py(1.5), 6.4, 2.8, "#b9dbe4"); for (const u of [-3, 1]) path([[px(0.26) + u, py(1.46)], [px(0.26) + u + 2, py(1.36)], [px(0.26) + u, py(1.24)]], "rgba(255,255,255,.95)", 1.2);
    kabe(0, 1, 2, "#f6ecd2", 11);
    dai(px(0.32), py(2.34), 24, 8, "#3a2a22"); O(px(0.53), py(2.38), 8, 3.4, "#e9c15f", INK); O(px(0.53), py(2.37), 6, 2.2, "#b9dbe4");
    // 上の御局
    kicho(px(1.08), py(1.96), 24, "#f0c9d0"); S(px(1.62), py(2.5), "#8f6fa8", "kami", 1.15);
    path([[px(2.5), py(2.9)], [px(2.46), py(2.5)], [px(2.36), py(2.2)]], "#5f8a44", 1.2); for (const [a, b] of [[2.36, 2.2], [2.5, 2.3], [2.44, 2.45], [2.6, 2.5], [2.3, 2.42], [2.56, 2.65]] as const) O(px(a), py(b), 2.6, 1.8, "#c987b0");
    kicho(px(3.1), py(1.96), 24, "#cfe0c0"); S(px(3.62), py(2.5), "#c9566e", "kami", 1.15);
    tate(2, 1, 3); tate(3, 1, 3);
    // 荒海の障子を見る女房たち（枕草子）
    T(px(4.36), py(2.1), { kinu: "#e0a94a", nagagami: true, warai: true }, 1.05); T(px(4.72), py(2.2), { kinu: "#6f9a8c", nagagami: true, warai: true }, 1.05);
    // 昆明池の障子
    { const x = px(4) + 3, y = py(3) - 1, w = U - 6; R(x, y - 20, w, 19, "#eadfb8", "#3a2a22", 1.6); O(x + w / 2, y - 8, 17, 4, "#8fbccb", "#5f8fa6"); path([[x + 8, y - 12], [x + 13, y - 16], [x + 19, y - 12]], "#6f8f5a", 1.6); path([[x + 30, y - 13], [x + 36, y - 17], [x + 43, y - 13]], "#6f8f5a", 1.6); }
    kabe(0, 1, 3, "#f6ecd2", 11);
    // 夜の御殿（塗籠）
    R(px(1), py(3) - 18, 2 * U, 18, "#fffaf0", INK, 0.9); R(px(1), py(3) - 20, 2 * U, 2.6, "#8f643d");
    tatami(px(1.34), py(3.42), 76, 44, "#7d4a7e"); R(px(1.5), py(3.62), 50, 24, "#c8dbe0", INK); R(px(1.5), py(3.62), 50, 5, "#f7f1e2", INK, 0.5); R(px(2.44), py(3.7), 8, 16, "#e9b64f", INK);
    for (const u of [1.3, 2.74]) { R(px(u) - 2, py(3.2), 5, 62, "rgba(201,86,110,.55)", INK, 0.5); }
    // 二間
    kabe(3, 4, 3, "#f6ecd2"); { const x = px(3.68); R(x, py(3) - 13, 13, 24, "#e9dcc0", INK, 0.6); O(x + 6.5, py(3) - 3, 2.2, 2.4, "#f3cf7a", INK, 0.4); poly([[x + 2.4, py(3) + 8], [x + 6.5, py(3)], [x + 10.6, py(3) + 8]], "#f7f1e2", INK, 0.4); }
    T(px(3.5), py(4.56), { kinu: "#4f4a52", kesa: true }, 1.1); dai(px(3.66), py(3.62), 18, 6, "#3a2a22");
    tate(1, 3, 5, "#fffaf0", 5); tate(3, 3, 5, "#fffaf0", 5);
    // 朝餉の間
    tatami(px(0.14), py(3.7), 40, 36); dai(px(0.26), py(4.34), 26, 9); sara(px(0.4), py(4.42)); sara(px(0.6), py(4.46), "#e0a94a"); sara(px(0.5), py(4.36), "#c8402a");
    kabe(0, 1, 5, "#f6ecd2", 11);
    // 昼の御座
    R(px(1), py(5) - 18, 2 * U, 18, "#fffaf0", INK, 0.9); R(px(1), py(5) - 20, 2 * U, 2.6, "#8f643d"); misu(3, 4, 5);
    // 御帳台
    { const x = px(1.5), y = py(5.55), w = 58, h = 46; R(x - 3, y + 30, w + 6, 18, "#3a2a22", INK); tatami(x, y + 28, w, 16, "#b8463a"); R(x, y, w, 30, "#f6e3e3", INK, 0.5);
      for (const u of [x, x + w - 12]) { poly([[u, y], [u + 12, y], [u + (u === x ? 7 : 12), y + h - 8], [u + (u === x ? 0 : 5), y + h - 8]], "#d98a96", INK, 0.6); } R(x - 4, y - 6, w + 8, 9, "#c9566e", INK); for (let u = x + 4; u < x + w; u += 10) L([u, y - 5], [u, y + 2], "#f6e3e3", 1); }
    // 大床子
    dai(px(1.42), py(7.1), 30, 10, "#3a2a22"); dai(px(2.14), py(7.1), 30, 10, "#3a2a22");
    // 平敷の御座と帝
    tatami(px(3.08), py(6.08), 47, 34, "#b8463a"); S(px(3.5), py(6.76), "#fbf6ea", "kanmuri", 1.3);
    // 台盤所
    dai(px(0.22), py(5.9), 32, 12); for (const [a, b, c] of [[0.36, 6.02, "#e0a94a"], [0.56, 6.06, "#7fa07a"], [0.7, 5.98, "#c8402a"]] as const) sara(px(a), py(b), c);
    S(px(0.32), py(7.2), "#d98a4e", "kami", 1); S(px(0.7), py(7.5), "#6f8f73", "kami", 1);
    kabe(0, 1, 8, "#f6ecd2", 11);
    // 鬼の間の壁の絵
    { const x = px(0) + 3, y = py(9.0); R(x, y - 34, U - 7, 34, "#efe2bd", "#8f643d", 1.2); O(x + 35, y - 18, 4, 4, "#c8402a", INK, 0.5); poly([[x + 32, y - 21], [x + 33, y - 26], [x + 35, y - 22]], "#f3cf7a", INK, 0.4); poly([[x + 36, y - 22], [x + 38, y - 26], [x + 39, y - 20]], "#f3cf7a", INK, 0.4); poly([[x + 30, y - 2], [x + 32, y - 14], [x + 39, y - 14], [x + 41, y - 2]], "#b8463a", INK, 0.5);
      O(x + 14, y - 22, 3, 3.2, "#fbeedb", INK, 0.5); poly([[x + 8, y - 2], [x + 11, y - 19], [x + 17, y - 19], [x + 20, y - 2]], "#46597f", INK, 0.5); path([[x + 16, y - 16], [x + 22, y - 18], [x + 31, y - 27]], "#8c98a0", 1.8); }
    // 厨子
    for (const r of [8.5, 9.4]) { const x = px(1.12), y = py(r); R(x, y - 22, 30, 24, "#6d4529", INK); R(x - 2, y - 25, 34, 4, "#8a5a38", INK); L([x + 15, y - 21], [x + 15, y + 1], "#3a2a22", 1); for (const u of [12, 18]) O(x + u, y - 10, 1.2, 1.2, "#e9b64f"); }
    T(px(2.34), py(9.2), { kinu: "#b65560", nagagami: true }, 1.1);
    // 石灰の壇
    R(px(3), py(8) - 4, U, 2 * V + 2, "#fffefb", INK, 0.9); R(px(3), py(10) - 6, U, 6, "#d9d3c4", INK, 0.6); R(px(3.66), py(9.4), 12, 9, "#6b5a48", INK); R(px(3.7), py(9.45), 8, 5, "#3a2a22");
    // 弘廂の公卿
    S(px(4.5), py(5.5), "#46597f", "kanmuri", 1.1); S(px(4.5), py(6.6), "#2f2a33", "kanmuri", 1.1); S(px(4.5), py(7.7), "#93453d", "kanmuri", 1.1);
    for (const r of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) { if (r > 1) hashira(5, r); if (r > 4 && r < 8) hashira(4, r); }
    for (const r of [5, 8, 10]) for (const c of [0, 1]) hashira(c, r);
    for (const [c, r] of [[3, 6], [3, 7], [3, 8], [2, 10], [3, 10], [4, 10]] as const) hashira(c, r);
    // 殿上の間
    kabe(0, 4, 10, "#f6ecd2"); R(px(0.14), py(10) + 6, 13, 24, "#e9cf9d", INK); for (const u of [3, 6, 9]) L([px(0.14) + u, py(10) + 9], [px(0.14) + u, py(10) + 25], "#4a3226", 0.8);
    dai(px(1.5), py(10.36), 92, 11); for (const u of [1.7, 2.1, 2.5, 2.9]) sara(px(u), py(10.46), u > 2.3 ? "#7fa07a" : "#e0a94a");
    S(px(1.2), py(10.92), "#5d7a52", "kanmuri", 1.02); S(px(2.2), py(10.96), "#46597f", "kanmuri", 1.02); S(px(3.36), py(10.92), "#7a5a86", "kanmuri", 1.02);
    // 年中行事の障子
    { const x = px(4) + 5, y = py(10.98); R(x, y - 30, U - 12, 30, "#fffaf0", "#3a2a22", 1.8); for (let u = x + 5; u < x + U - 14; u += 5) L([u, y - 27], [u, y - 4 - ((u * 3) % 9)], "#7c7368", 1); L([x, y - 15], [x + U - 12, y - 15], "#a8382c", 0.8); }
    // 長橋・小板敷
    R(px(5) + 5, py(10.2), 100, 26, "#c99a62", INK); for (let x = px(5) + 12; x < 390; x += 8) L([x, py(10.2)], [x, py(10.2) + 26], "rgba(107,74,50,.4)", 0.7);
    for (const y of [py(10.2), py(10.2) + 26]) { L([px(5) + 5, y - 8], [390, y - 8], "#8f643d", 1.6); for (let x = px(5) + 8; x < 390; x += 22) L([x, y], [x, y - 9], "#8f643d", 1.6); }
    R(px(2), py(11) + 10, 2 * U, 14, "#c99a62", INK); ita([2, 11.22, 4, 11.5]);
    // 小庭の冠（十訓抄）
    poly([[px(1.2), py(12.2)], [px(1.2) + 2, py(12.2) - 7], [px(1.2) + 10, py(12.2) - 6], [px(1.2) + 12, py(12.2)]], "#33291f", null); path([[px(1.2) + 9, py(12.2) - 5], [px(1.2) + 17, py(12.2) - 9], [px(1.2) + 18, py(12.2) - 1]], "#33291f", 1.6);
    // 滝口の武士
    T(330, 40, { kinu: "#5d7a52", kaburi: "eboshi" }, 1.15); path([[342, 8], [349, 24], [342, 40]], "#6b3d22", 1.8); L([342, 8], [342, 40], "#efe6d0", 0.8);

    // 選んだ所
    const p = HEYA.find((h) => h.id === pick);
    if (p) { const [a, b, c, d] = p.r; g.strokeStyle = "#c4563c"; g.lineWidth = 3; g.strokeRect(px(a) + 1.5, py(b) + 1.5, (c - a) * U - 3, (d - b) * V - 3); }
    // 名札
    g.font = '700 11.5px "Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif'; g.textBaseline = "middle";
    for (const h of HEYA) {
      const na = h.na ?? [h.name]; if (!na.length) continue;
      const haba = h.r[2] - h.r[0] === 1 && na.length === 1 && h.id !== "araumi" ? U - 8 : 999; // 1間の部屋の名は、となりにはみ出さない
      const w = Math.min(haba, Math.max(...na.map((t) => g.measureText(t).width))) + 7, hh = na.length * 13 + 3, x = Math.min(px(h.r[0]) + 2, SEIRYO_W - w - 1), y = Math.max(1, py(h.r[1]) + (h.ny ?? -17));
      R(x, y, w, hh, h.id === pick ? "#c4563c" : "rgba(255,252,243,.93)", "rgba(91,70,54,.6)", 0.6);
      g.fillStyle = h.id === pick ? "#fff" : "#3d2f26"; na.forEach((t, i) => g.fillText(t, x + 3.5, y + 8.6 + i * 13, haba));
    }
    // 方角
    O(17, 22, 12, 12, "rgba(255,252,243,.93)", INK, 0.8); poly([[17, 11], [20.5, 20], [13.5, 20]], "#c4563c", null); g.fillStyle = "#3d2f26"; g.fillText("北", 11.2, 27);
  });
}
