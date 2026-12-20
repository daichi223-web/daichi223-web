/**
 * 紫宸殿と南庭（2026-12-20。清涼殿に続く2つ目）。紫宸殿だけ屋根を外し、まわりの殿舎は屋根のまま。北が上、東が右。
 * 根拠は E:/A2A/_work/kobun-machi/shishinden-research.md（日本国語大辞典・世界大百科事典・ニッポニカ・大辞泉ほか）。
 * 並び順と、桜が東・橘が西は確か。庭とまわりの殿舎は縮めてあり、南階の幅、木の立つ所、陣の座の形は推定。高御座は大極殿の物なので描かない
 */
import { INK, line as L, poly, withTarget, type Pt } from "./art";
import { fude, junbi, type Naka, type Tokoro } from "./naka";

const W = 390, H = 612;
/** 紫宸殿の左の端と1間の幅。11列（西廂・母屋9間・東廂） */
const X0 = 62, U = 22;
const cx = (c: number) => X0 + c * U;
/** 北廂の北・賢聖障子・母屋の南・南廂の南・簀子の南 */
const Y = { kita: 34, shoji: 88, moya: 192, minami: 234, sunoko: 246 };
const M = cx(5.5); // 建物の真ん中
type Waku = readonly [number, number, number, number];
/** fuda は名札の位置。名札の無い所は押したときだけ枠が出る */
type Basho = Tokoro & { r: Waku; fuda?: Pt; tate?: boolean };
/** 重なる所は、先に書いたほうが勝つ */
export const SHISHIN: readonly Basho[] = [
  { id: "rodai", name: "露台", yomi: "ろだい", r: [M - 40, 0, M + 40, 22], fuda: [M - 38, 3], text: "紫宸殿と北の仁寿殿の間にある、屋根のない板敷き。『大鏡』の肝試しで、道兼はこのあたりで怖くなって引き返した。" },
  { id: "naga", name: "長橋", yomi: "ながはし", r: [50, 0, 100, 22], fuda: [52, 3], text: "紫宸殿の後ろから、北西の清涼殿へ通じる細長い板の橋。" },
  { id: "micho", name: "御帳台", yomi: "みちょうだい", r: [M - 34, 92, M + 34, 154], fuda: [M + 36, 100], text: "布を垂らして囲った台。母屋の中央の北寄りにあり、儀式のとき天皇の座になった。", more: ["高御座（たかみくら）", "即位などのときに天皇が着く、八角形の屋形の座。もとは大極殿にあった。"] },
  { id: "kenjo", name: "賢聖障子", yomi: "けんじょうのそうじ", r: [cx(1), 56, cx(10), Y.shoji], fuda: [cx(1) + 1, 90], text: "天皇の座の後ろに立つ障子。中国の賢人や名臣を三十二人、一枚に四人ずつ描く。中央の一枚は獅子・狛犬と亀の絵。" },
  { id: "gogo", name: "御後", yomi: "ごご", r: [cx(1), Y.kita, cx(10), 56], fuda: [cx(1) + 1, Y.kita + 2], text: "賢聖障子の北側の廂。天皇の座の後ろにあたるので、こう呼ぶ。『大鏡』では、夢の中で藤原朝成の霊がここの戸口に立つ。" },
  { id: "omono", name: "御膳宿", yomi: "おものやどり", r: [cx(0), 60, cx(1), Y.moya], fuda: [cx(0) + 3, 108], tate: true, text: "西の廂。節会のとき、天皇の食事を置いた所。ふだんは賢聖障子をここにしまった。", more: ["節会（せちえ）", "節目の日に、天皇が臣下に酒食を出す儀式。"] },
  { id: "higashi", name: "東廂", yomi: "ひがしびさし", r: [cx(10), 60, cx(11), Y.moya], fuda: [cx(10) + 3, 114], tate: true, text: "東の廂。母屋との間に仕切りがなく、通路として使われた。" },
  { id: "moya", name: "母屋", yomi: "もや", r: [cx(1), Y.shoji, cx(10), Y.moya], fuda: [cx(1) + 1, Y.moya - 20], text: "建物の中心の広い部屋。東西に柱の間が九つ並ぶ。天井を張らず、屋根の裏がそのまま見えた。", more: ["柱の間（はしらのま）", "柱と柱のあいだ。広さを数える単位。"] },
  { id: "minami", name: "南廂", yomi: "みなみびさし", r: [cx(1), Y.moya, cx(10), Y.minami], fuda: [cx(1) + 1, Y.moya + 3], text: "母屋の南の細長い部屋。母屋との間に仕切りはない。中央に「紫宸殿」の額が掛かり、そこから階で庭へ下りる。" },
  { id: "nankai", name: "南階", yomi: "なんかい", r: [M - 33, Y.minami, M + 33, 304], fuda: [M - 15, 283], text: "紫宸殿の正面の階段。十八段あり、南庭へ下りる。「御階」といえば、特にこの階段を指すことがある。", more: ["御階（みはし）", "宮中や神社の階段を敬っていう語。"] },
  { id: "sunoko", name: "簀子", yomi: "すのこ", r: [cx(0) - 12, 26, cx(11) + 12, Y.sunoko + 4], fuda: [cx(0) - 8, Y.sunoko - 13], text: "廂の外側を囲む、板敷きの縁。外の端に手すりが付く。東西にも階が二つずつある。" },
  { id: "tachibana", name: "右近の橘", yomi: "うこんのたちばな", r: [60, 252, 128, 336], fuda: [66, 324], text: "南階の西に立つ橘。儀式のとき、右近衛府の役人がこの木から南に並んだ。左右は、天皇の側から南を見たときの向き。", more: ["右近衛府（うこんえふ）", "左近衛府とともに、宮中を守る役所。"] },
  { id: "sakura", name: "左近の桜", yomi: "さこんのさくら", r: [238, 252, 306, 336], fuda: [245, 324], text: "南階の東に立つ桜。儀式のとき、左近衛府の役人がこの木から南に並んだ。もとは梅で、九世紀のうちに桜に変わったとみられる。", more: ["南殿（なでん）", "紫宸殿の別名。『源氏物語』の「花宴」は、南殿の桜の宴から始まる。"] },
  { id: "jin", name: "陣の座", yomi: "じんのざ", r: [cx(11) + 12, 26, 346, 112], fuda: [cx(11) + 8, 28], text: "公卿が集まって、国の大事なことを話し合った席。もとは、宮中を守る近衛の武官が詰める所だった。", more: ["公卿（くぎょう）", "大臣・納言・参議などの高い位の人。"] },
  { id: "konro", name: "軒廊", yomi: "こんろう", r: [cx(11) + 12, 182, 346, 240], fuda: [cx(11) + 14, 182], text: "紫宸殿の東の階の下から、宜陽殿へ続く吹きさらしの廊。日照りや怪しい出来事があると、ここで占いをした。" },
  { id: "kyosho", name: "校書殿", yomi: "きょうしょでん", r: [0, 26, 44, 262], fuda: [13, 110], tate: true, text: "紫宸殿の西、清涼殿の南の建物。代々の書物を納めた。天皇のそばに仕える蔵人の役所、蔵人所もここにあった。" },
  { id: "gekka", name: "月華門", yomi: "げっかもん", r: [0, 262, 50, 322], fuda: [2, 268], text: "南庭の西の門。東の日華門と向き合う。儀式のとき、右近衛府の武官がこの門の内に詰めた。" },
  { id: "anpuku", name: "安福殿", yomi: "あんぷくでん", r: [0, 322, 44, 530], fuda: [13, 400], tate: true, text: "南庭の西の建物。天皇の医者が控えた。東の春興殿と向き合う。" },
  { id: "giyo", name: "宜陽殿", yomi: "ぎようでん", r: [346, 26, W, 262], fuda: [361, 110], tate: true, text: "紫宸殿の東の建物。代々伝わる楽器や書物などの宝物を納めた。西の廂には公卿の席があった。" },
  { id: "nikka", name: "日華門", yomi: "にっかもん", r: [340, 262, W, 322], fuda: [346, 268], text: "南庭の東の門。西の月華門と向き合う。儀式のとき、左近衛府の武官がこの門の内に詰めた。" },
  { id: "shunko", name: "春興殿", yomi: "しゅんこうでん", r: [346, 322, W, 530], fuda: [361, 400], tate: true, text: "南庭の東の建物。武具を納めた。西の安福殿と向き合う。" },
  { id: "shomei", name: "承明門", yomi: "しょうめいもん", r: [M - 52, 530, M + 52, H], fuda: [M - 20, 534], text: "紫宸殿の南の正面にある門。『大鏡』の肝試しでは、花山天皇が道長に、この門から出て大極殿へ行けと命じた。" },
  { id: "nantei", name: "南庭", yomi: "なんてい（だんてい）", r: [44, Y.sunoko, 346, 534], fuda: [M - 16, 496], text: "紫宸殿の前の、白い砂の庭。白馬の節会では馬が引かれ、踏歌の節会では舞妓が歌い舞った。相撲も行われた。", more: ["白馬の節会（あおうまのせちえ）", "正月七日に馬を見る行事。"] },
];
/** 名札の上なら、その名の所。でなければ、押した所 */
export const shishinAt = (x: number, y: number): Basho | undefined =>
  SHISHIN.find(({ name, fuda: f, tate }) => f && x >= f[0] && x < f[0] + (tate ? 15 : name.length * 11.5 + 7) && y >= f[1] && y < f[1] + (tate ? name.length * 12 + 3 : 16)) ??
  SHISHIN.find(({ r }) => x >= r[0] && x < r[2] && y >= r[1] && y < r[3]);

export function drawShishinden(cv: HTMLCanvasElement, pick: string | null): void {
  const g = junbi(cv, W, H);
  if (!g) return;
  const { R, O, path, michodai, S, T, nafuda, waku, kita } = fude(g);
  const ita = (x0: number, y0: number, x1: number, y1: number, yoko = false) => {
    if (yoko) for (let y = y0 + 6; y < y1; y += 6) L([x0, y], [x1, y], "rgba(107,74,50,.26)", 0.6);
    else for (let x = x0 + 6; x < x1; x += 6) L([x, y0], [x, y1], "rgba(107,74,50,.26)", 0.6);
  };
  const hashira = (x: number, y: number, h = 20) => {
    O(x, y, 3, 1.5, "rgba(60,45,30,.25)");
    R(x - 1.9, y - h, 3.8, h, "#b07f4e", INK, 0.6);
    O(x, y - h, 1.9, 0.9, "#d9b07c", INK, 0.5);
  };
  /** 屋根のままの建物（南北に長い棟・東西に長い棟） */
  const tono = (x: number, y: number, w: number, h: number, kabe = 14) => {
    const yoko = w > h, m = Math.min(w, h) / 2, c1 = "#93704f", c2 = "#775739";
    R(x + 3, y + h - 2, w - 6, kabe, "#f8f2e4", INK, 0.7);
    for (let u = x + 6; u <= x + w - 5; u += (w - 12) / Math.max(2, Math.round(w / 13))) R(u - 1.2, y + h - 2, 2.4, kabe, "#c4563c");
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
  /** 木の幹と、葉や花のかたまり */
  const ki = (x: number, y: number, c: readonly string[], mi: string | null) => {
    O(x, y + 1, 17, 5, "rgba(60,45,30,.16)");
    path([[x, y], [x - 1, y - 20], [x - 11, y - 34]], "#7a5638", 4.5);
    path([[x - 1, y - 18], [x + 11, y - 33]], "#7a5638", 3);
    ([[-15, -36, 12], [13, -35, 13], [-1, -46, 15], [-8, -30, 10], [8, -27, 10]] as const).forEach(([u, v, q], i) => O(x + u, y + v, q, q * 0.82, c[i % c.length]));
    for (let i = 0; i < 15; i++) { const q = i * 2.4, d = 3 + ((i * 7) % 11); O(x - 1 + Math.cos(q) * d * 1.75, y - 37 + Math.sin(q) * d * 1.05, mi ? 2.3 : 1.9, mi ? 2.3 : 1.7, mi ?? "#fff5f4", mi ? INK : null, 0.4); }
  };
  /** 弓を持つ武官 */
  const bukan = (x: number, y: number, c: string, s: 1 | -1) => {
    T(x, y, { kinu: c, kaburi: "kanmuri" }, 1.02);
    path([[x + s * 8, y - 23], [x + s * 12.5, y - 11], [x + s * 8, y + 1]], "#6b3d22", 1.5);
    L([x + s * 8, y - 23], [x + s * 8, y + 1], "#efe6d0", 0.7);
  };

  withTarget(g, () => {
    // 庭（白い砂）
    R(0, 0, W, H, "#efe3c4");
    R(44, 22, 302, 512, "#faf5e8");
    for (let i = 0; i < 260; i++) O(46 + ((i * 97.3) % 298), 24 + ((i * 61.7) % 506), 0.7, 0.5, "#dfd3b8");
    // 北の露台と長橋
    R(M - 40, -2, 80, 24, "#c99a62", INK); ita(M - 40, -2, M + 40, 22);
    R(56, -2, 26, 26, "#c99a62", INK); ita(56, -2, 82, 24, true);

    // 簀子と床
    const [a, b] = [cx(0) - 10, cx(11) + 10];
    R(a, Y.kita - 8, b - a, Y.sunoko - Y.kita + 18, "#8f643d", INK, 1);
    R(a, Y.kita - 8, b - a, Y.sunoko - Y.kita + 8, "#c99a62", INK); ita(a, Y.kita - 8, b, Y.sunoko);
    R(cx(0), Y.kita, 11 * U, Y.minami - Y.kita, "#dcb883", INK, 0.7);
    for (const [x, y, h] of [[cx(0), Y.kita, 26], [cx(10), Y.kita, 26], [cx(0), Y.moya, Y.minami - Y.moya], [cx(10), Y.moya, Y.minami - Y.moya]] as const) { R(x - (x === cx(0) ? 1 : 0), y - 1, U + 1, h + 2, "#c99a62"); ita(x, y, x + U, y + h); } // 四隅は部屋がなく、縁が続く
    ita(cx(1), Y.kita, cx(10), Y.shoji, true);
    R(cx(1), Y.shoji, 9 * U, Y.moya - Y.shoji, "#eed9ad");
    ita(cx(1), Y.shoji, cx(10), Y.moya, true);
    R(cx(1), Y.moya, 9 * U, Y.minami - Y.moya, "#e3c48f"); ita(cx(1), Y.moya, cx(10), Y.minami, true);
    R(cx(0), 60, U, Y.moya - 60, "#e3c48f", INK, 0.6); R(cx(10), 60, U, Y.moya - 60, "#e3c48f", INK, 0.6);
    // 北廂の柱
    for (let c = 1; c <= 10; c++) hashira(cx(c), Y.kita + 2, 15);
    // 賢聖障子。9枚。中央は獅子・狛犬と亀、ほかは4人ずつ
    for (let i = 0; i < 9; i++) {
      const x = cx(1 + i), y = 60, h = Y.shoji - 60;
      R(x, y, U, h, "#e7d9ae", "#4a3226", 1.1);
      R(x + 1.6, y + 1.6, U - 3.2, 6, "#f7f0dc");
      for (let u = x + 4; u < x + U - 3; u += 3.6) L([u, y + 2.6], [u, y + 6.4], "#8d8272", 0.7);
      if (i === 4) {
        O(x + 6.4, y + 14, 3.6, 2.6, "#e0a94a", INK, 0.5); O(x + 15.6, y + 14, 3.6, 2.6, "#9db0a0", INK, 0.5);
        O(x + 4, y + 11.8, 1.8, 1.8, "#e0a94a", INK, 0.4); O(x + 18, y + 11.8, 1.8, 1.8, "#9db0a0", INK, 0.4);
        O(x + 11, y + 22.6, 4.4, 2.6, "#5f8064", INK, 0.5); O(x + 16, y + 22, 1.3, 1.1, "#5f8064", INK, 0.4);
      } else
        for (let j = 0; j < 4; j++) {
          const u = x + 4 + j * 4.7, v = y + (j % 2 ? 14 : 11.4);
          poly([[u - 2.3, y + h - 2], [u - 1.2, v + 2], [u + 1.2, v + 2], [u + 2.3, y + h - 2]], ["#46597f", "#93453d", "#5d7a52", "#7a5a86"][(i + j) % 4], INK, 0.35);
          O(u, v, 1.7, 1.8, "#fbeedb", INK, 0.35); R(u - 1.5, v - 3, 3, 1.7, "#33291f");
        }
    }
    R(cx(1) - 1, 57.4, 9 * U + 2, 3, "#8f643d");
    // 西の白い壁
    R(cx(1) - 2, 60, 4, Y.moya - 60, "#fffdf6", INK, 0.6);
    // 御膳宿の膳、東廂
    for (const y of [78, 172]) { R(cx(0) + 5, y, 12, 8, "#a8382c", INK, 0.6); O(cx(0) + 9, y + 3.4, 2, 1.3, "#fffdf6"); O(cx(0) + 13.4, y + 4.6, 2, 1.3, "#e0a94a"); }
    // 母屋の中：御帳台と帝
    michodai(M - 29, 100);
    S(M, 142, "#fbf6ea", "kanmuri", 1.15);
    for (const c of [1, 2, 3, 4, 7, 8, 9, 10]) hashira(cx(c), Y.moya, 17);
    // 南廂の公卿
    ([[2.6, "#2f2a33"], [3.6, "#46597f"], [7.4, "#93453d"], [8.4, "#2f2a33"]] as const).forEach(([c, k]) => S(cx(c), 226, k, "kanmuri", 1.02));
    for (let c = 1; c <= 10; c++) hashira(cx(c), Y.minami, 17);
    // 額
    R(M - 5, Y.minami - 19, 10, 15, "#2f4a6b", "#e9b64f", 1.5); for (const y of [15, 11.4, 7.8]) L([M - 2, Y.minami - y], [M + 2, Y.minami - y], "#f7e3b0", 1.2);
    // 手すり。南階の所はあける
    const tesuri = (x0: number, x1: number, y: number) => { L([x0, y - 6], [x1, y - 6], "#a8382c", 1.6); for (let x = x0; x <= x1 + 0.1; x += (x1 - x0) / 6) L([x, y], [x, y - 7.4], "#a8382c", 1.4); };
    tesuri(a + 1, M - 32, Y.sunoko); tesuri(M + 32, b - 1, Y.sunoko);
    // 南階（18段）
    R(M - 30, Y.sunoko - 2, 60, 56, "#b98650", INK, 0.8);
    for (let i = 0; i < 18; i++) { const y = Y.sunoko - 2 + (i * 56) / 18; R(M - 30, y, 60, 3.1, i % 2 ? "#d3a56c" : "#c2915a"); L([M - 30, y], [M + 30, y], "rgba(91,70,54,.55)", 0.5); }
    for (const s of [-1, 1]) path([[M + s * 31, Y.sunoko - 6], [M + s * 31, 300]], "#a8382c", 2.4);
    // 東西の階（2つずつ）
    for (const y of [40, 208]) for (const s of [-1, 1]) { const x = s < 0 ? a - 8 : b; R(x, y, 8, 18, "#c2915a", INK, 0.6); for (const u of [2, 4, 6]) L([x + u, y], [x + u, y + 18], INK, 0.5); }

    // 東：陣の座と軒廊
    R(b + 8, 44, 24, 66, "#e3c48f", INK, 0.8); R(b + 8, 44, 24, 5, "#93704f", INK, 0.6);
    for (const y of [56, 80]) R(b + 11, y, 18, 18, "#d9d7a0", INK, 0.5);
    S(b + 20, 72, "#46597f", "kanmuri", 0.86); S(b + 20, 96, "#93453d", "kanmuri", 0.86);
    R(b + 8, 206, 24, 26, "#d8c7a0", INK, 0.6); for (const x of [b + 10, b + 20, b + 30]) { hashira(x, 208, 8); hashira(x, 232, 12); }

    // 左右の殿舎と門
    tono(4, 26, 38, 214); tono(348, 26, 38, 214);
    tono(4, 330, 38, 184); tono(348, 330, 38, 184);
    for (const x of [2, 346]) tono(x, 284, 42, 24, 12);
    // 木
    ki(94, 320, ["#4f7a52", "#5f8a5c", "#6f9968"], "#e9962f");
    ki(272, 320, ["#f0bcc4", "#f6cfd4", "#fadfe1"], null);
    for (const [x, y] of [[248, 333], [292, 330], [262, 338], [236, 320]] as const) O(x, y, 1.6, 1, "#f0bcc4");
    // 木から南に並ぶ近衛の武官
    for (const [i, y] of [372, 410, 448].entries()) { bukan(94, y, i % 2 ? "#2f2a33" : "#93453d", -1); bukan(272, y, i % 2 ? "#2f2a33" : "#46597f", 1); }
    // 舞う人（花宴）
    { const x = M, y = 412; O(x, y + 1, 20, 6, "rgba(60,45,30,.12)");
      for (const s of [-1, 1]) poly([[x + s * 3, y - 15], [x + s * 20, y - 27], [x + s * 26, y - 14], [x + s * 18, y - 12], [x + s * 5, y - 6]], "#d9764f", INK, 0.7);
      T(x, y, { kinu: "#c4563c", kaburi: "kanmuri" }, 1.35); }

    // 南の門と回廊
    for (const [x, w] of [[2, 60], [104, 34], [228, 34], [304, 84]] as const) tono(x, 552, w, 18, 12);
    for (const x of [62, 262]) tono(x, 546, 42, 24, 16);
    tono(M - 46, 536 + 12, 92, 32, 22);

    const p = SHISHIN.find((h) => h.id === pick);
    if (p) waku(Math.max(0, p.r[0]), p.r[1], p.r[2], p.r[3]);
    for (const h of SHISHIN) if (h.fuda) nafuda(h.fuda[0], h.fuda[1], [h.name], h.id === pick, W, 999, h.tate);
    kita(17, 15);
  });
}

export const SHISHINDEN: Naka = {
  title: "紫宸殿と南庭",
  lead: "内裏の正殿。節会や元服など、公の儀式を行う。屋根を外して見たところ。部屋や庭の物を押すと、何かがわかる。",
  w: W,
  h: H,
  tokoro: SHISHIN,
  at: shishinAt,
  draw: drawShishinden,
};
