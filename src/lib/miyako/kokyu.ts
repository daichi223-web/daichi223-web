/**
 * 後宮（七殿五舎）を見下ろした絵（2026-12-20。清涼殿・紫宸殿に続く3つ目）。北が上、東が右。
 * 部屋割りの資料が無いので、殿舎は屋根を載せたまま。並びと東西の幅は dairi.ts（発掘の平面図）から出し、南北の間だけ広げてある。
 * 根拠は E:/A2A/_work/kobun-machi/dairi-research.md の1と6-2。場面は源氏物語（桐壺・花宴・宿木・花散里）と枕草子の本文で確かめた。
 * 藤は「南の庭の藤の花」（宿木）、梅は「西は白く東は紅梅」（枕草子）。梨と桐の立つ所、北舎の大きさは推定
 */
import { INK, line as L, poly, withTarget } from "./art";
import { DAIRI, WATARI } from "./dairi";
import { fude, junbi, sagasu, type Basho, type Naka } from "./naka";

const W = 390, H = 528;
const fx = (x: number) => (x - 414) * 0.695;
const fy = (y: number) => (y - 384) * 1.22 + 4;
/** 殿舎の屋根の [左, 上, 幅, 奥行き] */
const yane = (name: string): [number, number, number, number] => {
  const [l, t, r, b] = DAIRI.find((d) => d.name === name)!.px, h = (b - t) * (name === "玄輝門" ? 0.55 : 1.05);
  return [fx(l), fy((t + b) / 2) - h / 2, (r - l) * 0.695, h];
};
/** 押せる範囲は、屋根と南の壁まで */
const han = (name: string): Basho["r"] => {
  const [x, y, w, h] = yane(name);
  return [Math.max(0, x - 2), Math.max(0, y - 2), Math.min(W, x + w + 2), Math.min(H, y + h + 14)];
};
/** 名札：南北に長い棟は縦、東西に長い棟は横 */
const tate = (name: string) => {
  const [x, y, w, h] = yane(name);
  return { r: han(name), fuda: [x + w / 2 - 7.5, y + h / 2 - 20] as const, tate: true };
};
const yoko = (name: string, dan = 1) => {
  const [x, y, w, h] = yane(name);
  return { r: han(name), fuda: [x + w / 2 - 21, y + h / 2 - (dan * 13 + 3) / 2] as const };
};
/** 重なる所は、先に書いたほうが勝つ */
export const KOKYU_TOKORO: readonly Basho[] = [
  { id: "hosodono", name: "細殿", yomi: "ほそどの", r: [84, 218, 106, 318], fuda: [86, 222], tate: true, text: "弘徽殿の西の廂。南北に細長い。『源氏物語』「花宴」では、光源氏が、開いていた戸口からここに入り、朧月夜の君と出会う。", more: ["局（つぼね）", "仕切って作った、女房などの部屋。『枕草子』は、宮中の局では細殿がとてもよいと書く。"] },
  { id: "watadono", name: "渡殿", yomi: "わたどの", r: [140, 284, 252, 326], fuda: [209, 309], text: "殿舎をつなぐ、屋根のある廊下。『源氏物語』「桐壺」では、更衣が帝のもとへ通う道に、いやがらせのしかけをされる。", more: ["打橋（うちはし）", "建物の間に架け渡した、取り外しのできる板。"] },
  { id: "kokiden", name: "弘徽殿", yomi: "こきでん", ...tate("弘徽殿"), text: "後宮の中で、清涼殿にいちばん近い殿舎。皇后・中宮・女御が住んだ。『源氏物語』の弘徽殿の女御は、朱雀院の母。", more: ["女御（にょうご）", "天皇の妻の位の一つ。皇后・中宮の下で、更衣の上。"] },
  { id: "toka", name: "登華殿", yomi: "とうかでん", ...tate("登華殿"), text: "弘徽殿の北の殿舎。皇后・中宮・女御が住んだ。『枕草子』では、東宮の妃になった妹の淑景舎が、ここで姉の中宮定子と会う。", more: ["東宮（とうぐう）", "皇太子。「春宮」とも書く。"] },
  { id: "jogan", name: "貞観殿", yomi: "じょうがんでん", ...yoko("貞観殿"), text: "後宮のいちばん北の、真ん中の殿舎。天皇の装束を整える所があったので、「御匣殿」とも呼ぶ。", more: ["御匣殿（みくしげどの）", "装束を縫い、整えた所。そこに仕える女性を指すこともある。"] },
  { id: "jonei", name: "常寧殿", yomi: "じょうねいでん", ...yoko("常寧殿"), text: "後宮の真ん中の殿舎。后たちが住んだので「后町」とも呼ぶ。五節のときは、舞姫がここで、本番の前に舞を帝に見せた。", more: ["五節（ごせち）", "十一月に、選ばれた舞姫が舞う行事。"] },
  { id: "shokyo", name: "承香殿", yomi: "しょうきょうでん", ...yoko("承香殿"), text: "仁寿殿の北、常寧殿の南の殿舎。女御などが住んだ。内宴や管絃の遊びも、ここで開かれた。", more: ["七殿五舎（しちでんごしゃ）", "後宮の、七つの「殿」と五つの「舎」を合わせた呼び名。"] },
  { id: "senyo", name: "宣耀殿", yomi: "せんようでん", ...tate("宣耀殿"), text: "麗景殿の北の殿舎。女御などが住んだ。『枕草子』に、『古今和歌集』の歌を覚えていた、村上天皇の宣耀殿の女御の話がある。" },
  { id: "reikei", name: "麗景殿", yomi: "れいけいでん", ...tate("麗景殿"), text: "西の弘徽殿と向かい合う殿舎。皇后・中宮・女御が住んだ。『源氏物語』の花散里は、桐壺院の麗景殿の女御の妹。" },
  { id: "fuji", name: "飛香舎（藤壺）", yomi: "ひぎょうしゃ（ふじつぼ）", na: ["飛香舎", "藤壺"], ...yoko("飛香舎", 2), r: [16, 266, 84, 400], text: "庭に藤を植えたので「藤壺」と呼ぶ。五舎の中で清涼殿にいちばん近く、中宮や女御が住んだ。道長の娘の彰子もここに住んだ。", more: ["壺（つぼ）", "建物に囲まれた庭。"] },
  { id: "ume", name: "凝華舎（梅壺）", yomi: "ぎょうかしゃ（うめつぼ）", na: ["凝華舎", "梅壺"], ...yoko("凝華舎", 2), r: [16, 170, 98, 266], text: "庭に紅梅と白梅を植えたので「梅壺」と呼ぶ。『枕草子』では、頭中将の斉信が、桜の直衣を着てここへ清少納言を訪ねてくる。", more: ["直衣（のうし）", "貴族の男性の、ふだんの服。"] },
  { id: "kaminari", name: "襲芳舎（雷鳴の壺）", yomi: "しほうしゃ（かんなりのつぼ）", na: ["襲芳舎", "雷鳴壺"], ...yoko("襲芳舎", 2), text: "内裏の北西の隅の殿舎。雷のときに天皇が来たので、「雷鳴の壺」と呼ぶ。右大将の泊まる所にもなった。" },
  { id: "kiri", name: "淑景舎（桐壺）", yomi: "しげいしゃ（きりつぼ）", na: ["淑景舎", "桐壺"], ...yoko("淑景舎", 2), r: [308, 58, 384, 220], text: "庭に桐を植えたので「桐壺」と呼ぶ。清涼殿からいちばん遠い。『源氏物語』では、光源氏の母の更衣がここに住んだ。", more: ["更衣（こうい）", "天皇の妻の位の一つ。女御の下。"] },
  { id: "nashi", name: "昭陽舎（梨壺）", yomi: "しょうようしゃ（なしつぼ）", na: ["昭陽舎", "梨壺"], ...yoko("昭陽舎", 2), r: [308, 220, 384, 402], text: "庭に梨を植えたので「梨壺」と呼ぶ。皇太子の住まいにも使われた。951年、ここで『後撰和歌集』をまとめる仕事が始まった。", more: ["梨壺の五人（なしつぼのごにん）", "その仕事をした、清原元輔・源順ら五人。元輔は清少納言の父。"] },
  { id: "koro", name: "後涼殿", yomi: "こうりょうでん", ...tate("後涼殿"), text: "清涼殿の西どなりの殿舎。『源氏物語』「桐壺」では、帝がここにいた更衣をほかへ移し、桐壺更衣の控えの部屋にした。" },
  { id: "seiryo", name: "清涼殿", yomi: "せいりょうでん", ...tate("清涼殿"), text: "天皇がふだん過ごす建物。后や女御、更衣は、後宮の自分の殿舎からここへ上がった。北の端に、后たちの控える「上の御局」がある。" },
  { id: "jiju", name: "仁寿殿", yomi: "じじゅうでん", ...yoko("仁寿殿"), text: "紫宸殿のすぐ北の建物。平安時代のはじめは、天皇がふだん過ごす所だった。のちに、その役目は清涼殿へ移った。" },
  { id: "ryoki", name: "綾綺殿", yomi: "りょうきでん", ...tate("綾綺殿"), text: "仁寿殿の東の建物。東どなりの温明殿と、二つ並んで建つ。" },
  { id: "unmei", name: "温明殿", yomi: "うんめいでん", ...tate("温明殿"), text: "綾綺殿の東の建物。神鏡をまつる所があり、内侍が仕えたので「内侍所」ともいう。", more: ["内侍（ないし）", "天皇のそばに仕え、取り次ぎなどをした女官。"] },
  { id: "genki", name: "玄輝門", yomi: "げんきもん", r: [172, 0, 218, 34], fuda: [175, 4], text: "内裏の内側の囲いの、北の門。後宮のすぐ北にある。" },
];

export function drawKokyu(cv: HTMLCanvasElement, pick: string | null): void {
  const g = junbi(cv, W, H);
  if (!g) return;
  const { R, O, path, S, T, tono, ki, nafuda, waku, kita } = fude(g);
  withTarget(g, () => {
    // 白い砂の庭と、北・西・東の回廊
    R(0, 0, W, H, "#faf5e8");
    for (let i = 0; i < 330; i++) O((i * 97.3) % W, (i * 61.7) % H, 0.7, 0.5, "#dfd3b8");
    for (const [x, w] of [[0, 180], [210, 180]] as const) tono(x, 6, w, 14, 8);
    for (const x of [-3, 381]) tono(x, 10, 12, H + 10, 8);
    // 渡り廊下（屋根を外して床を見せる）。殿舎の下へ少しもぐらせる
    const aru = (n: string) => KOKYU_TOKORO.some((t) => t.name.startsWith(n)) || n.endsWith("北舎");
    for (const [[l, t, r, b], p, q] of WATARI) {
      if (!aru(p) || !aru(q)) continue;
      const naga = b - t > r - l, x = fx(l) - (naga ? 0 : 5), w = (r - l) * 0.695 + (naga ? 0 : 10), ue = naga && p !== "承香殿" || q === "仁寿殿" ? 16 : 0, y = fy(t) - ue, h = (b - t) * 1.22 + (naga ? ue + 8 : 0); // 承香殿の左右は、角で曲がるので上へ延ばさない
      R(x, y + 3, w, h, "#8f643d", INK, 0.7);
      R(x, y, w, h, "#d3a56c", INK, 0.7);
      if (naga) for (let v = y + 5; v < y + h; v += 5) L([x, v], [x + w, v], "rgba(91,70,54,.35)", 0.6);
      else for (let u = x + 5; u < x + w; u += 5) L([u, y], [u, y + h], "rgba(91,70,54,.35)", 0.6);
      const e = naga ? ([[[x, y], [x, y + h]], [[x + w, y], [x + w, y + h]]] as const) : ([[[x, y], [x + w, y]], [[x, y + h], [x + w, y + h]]] as const);
      for (const [a, c] of e) L([...a], [...c], "#a8382c", 1.3);
    }

    /** 奥から手前へ描く */
    const mono: [number, () => void][] = [];
    const oku = (y: number, fn: () => void) => void mono.push([y, fn]);
    for (const d of DAIRI) {
      if (!aru(d.name)) continue;
      const [x, y, w, h] = yane(d.name);
      oku(y + h + 10, () => tono(x, y, w, h));
    }
    // 細殿：弘徽殿の西の縁と御簾。戸口が一つ開いている
    { const [x, y, , h] = yane("弘徽殿");
      oku(y + h + 11, () => {
        R(x - 7, y + 3, 8, h + 8, "#c99a62", INK, 0.7);
        for (let i = 0; i < 6; i++) R(x - 3.4, y + 5 + i * ((h + 4) / 6), 4, (h + 4) / 6 - 2.4, i === 4 ? "#4a3226" : "#b9c08a", INK, 0.5);
      }); }
    // 木。藤は南の庭、梅は西が白・東が紅
    oku(388, () => { // 藤
      const x = 50, y = 384;
      O(x, y + 1, 22, 5, "rgba(60,45,30,.16)");
      path([[x - 3, y], [x + 2, y - 13], [x - 4, y - 25], [x + 1, y - 34]], "#7a5638", 4);
      for (const [u, v, q] of [[-15, -31, 9], [14, -32, 10], [0, -37, 12]] as const) O(x + u, y + v, q, q * 0.62, "#7f9f6a");
      for (let i = 0; i < 11; i++) { const u = x - 22 + i * 4.4, v = y - 29 + ((i * 5) % 7) - Math.abs(i - 5) * -0.6; for (let j = 0; j < 5; j++) O(u, v + j * 3.3, 2.3 - j * 0.36, 2, j % 2 ? "#b9a0d6" : "#9a7fc0"); }
    });
    oku(262, () => ki(34, 259, ["#f3efe4", "#fbf8ef", "#e9e4d2"], null, 0.72, "#ffffff"));
    oku(262, () => ki(66, 259, ["#d9607a", "#e27c90", "#c94f6c"], null, 0.72, "#fbd5dc"));
    oku(388, () => ki(338, 386, ["#7fa06c", "#8fae7a", "#a3bd8d"], null, 0.74, "#ffffff"));
    oku(214, () => ki(363, 213, ["#7d9c62", "#8dab70", "#9ab87e"], null, 0.72, "#a78bc8"));
    // 場面の人
    const onna = (x: number, y: number, kinu: string, s = 0.84) => oku(y, () => T(x, y, { kinu, nagagami: true }, s));
    const suwari = (x: number, y: number, kinu: string, a: "kanmuri" | "kami", s = 0.84) => oku(y, () => S(x, y, kinu, a, s));
    // 帝のもとへ通う桐壺更衣と供の女房（桐壺）
    onna(181, 305, "#9a7fc0", 0.95); onna(167, 305, "#7fa07a"); onna(154, 305, "#d98a6e");
    // 細殿の戸口に立つ光源氏（花宴）
    oku(322, () => T(94, 320, { kinu: "#e9b8c4", kaburi: "kanmuri" }, 0.95));
    // 登華殿の東で会う中宮定子と淑景舎（枕草子）
    suwari(142, 138, "#c4563c", "kami"); suwari(142, 163, "#d98a96", "kami");
    // 手水を運ぶ童女（枕草子「宣耀殿、貞観殿を通りて」）
    for (const [x, c] of [[240, "#f0bcc4"], [252, "#9db86f"]] as const) oku(119, () => { T(x, 119, { kinu: c, nagagami: true }, 0.72); O(x, 111, 3.6, 1.6, "#33291f"); O(x, 110.4, 2.6, 1, "#bcd6da"); });
    // 五節の舞姫
    for (const x of [170, 221]) oku(270, () => { for (const s of [-1, 1]) poly([[x + s * 2, 258], [x + s * 13, 248], [x + s * 17, 258], [x + s * 11, 259], [x + s * 4, 264]], "#f3e2b0", INK, 0.6); T(x, 270, { kinu: "#c4563c", nagagami: true }, 0.92); });
    // 藤の花の宴（宿木）、梅壺を訪ねる斉信、梨壺の五人
    suwari(24, 396, "#46597f", "kanmuri"); suwari(76, 396, "#2f2a33", "kanmuri");
    oku(212, () => T(91, 211, { kinu: "#f2c6cf", kaburi: "kanmuri" }, 0.9));
    suwari(317, 397, "#93453d", "kanmuri", 0.78); suwari(359, 397, "#46597f", "kanmuri", 0.78);
    oku(398, () => { for (const x of [327, 343]) { R(x, 391, 8, 5, "#fffdf6", INK, 0.5); L([x + 2.4, 392.4], [x + 2.4, 395], INK, 0.5); L([x + 5, 392.4], [x + 5, 395], INK, 0.5); } });
    mono.sort((a, b) => a[0] - b[0]).forEach(([, fn]) => fn());

    const p = KOKYU_TOKORO.find((t) => t.id === pick);
    if (p) waku(...p.r);
    for (const t of KOKYU_TOKORO) if (t.fuda) nafuda(t.fuda[0], t.fuda[1], t.na ?? [t.name], t.id === pick, W, 999, t.tate);
    kita(26, 40);
  });
}

export const KOKYU: Naka = {
  title: "後宮",
  osu: "後宮を見る",
  lead: "后や女御、更衣が暮らした所。七つの「殿」と五つの「舎」がある。渡り廊下だけ、屋根を外してある。殿舎を押すと、どんな所かがわかる。",
  w: W,
  h: H,
  tokoro: KOKYU_TOKORO,
  at: (x, y) => sagasu(KOKYU_TOKORO, x, y),
  draw: drawKokyu,
};
