/**
 * 今日の暦（みんなの平安京の、時計の札から開く）。旧暦の日付・日の干支・月の名・天一神のいる方角と、方違えの道。
 * - 旧暦：月の始まり（朔の日）は E:/A2A/_work/kobun-koyomi/koyomi.py で計算し、国立天文台 暦要項の 2026・2027 年の朔と日付が一致することを確かめた。
 *   中国の暦をそのまま使うと、朔が日本時間の0時すぎに来る月（2027年2月など）で1日ずれる
 * - 天一神（中神）：己酉の日に降り、東北から八方を44日でめぐり（隅に6日、四方に5日）、癸巳から16日は天にいる（デジタル大辞泉・日本国語大辞典・ブリタニカ）
 * - どこから見るか（わが家。無ければ内裏）と、八方を45度ずつに分けることは、この画面の決まり
 * 根拠のまとめ：E:/A2A/_work/kobun-machi/onmyo-research.md
 */
import type { Pt, Rect } from "./art";

const DAY = 86400e3;
/** 1970-01-01 からの日数（日本時間） */
const dayNo = (ms: number): number => Math.floor((ms + 9 * 3600e3) / DAY);

// ---- 旧暦 ----
/** 2026-10-11（旧暦九月一日）からの、月の大（30日）小（29日）。手で写さず、計算の結果を機械で貼る（koyomi.test.ts が全部の日を照合する） */
const DAISHO = "小大大大小大小大小小大小小大大大小大大小大小小大小小大大小大大小大大小小大小小大大小大小大大小大小大小大小大小大小大小大大小大小大小大小小大小大大小大大小大";
const HAJIME = dayNo(Date.parse("2026-10-11T00:00:00+09:00"));
/** 閏月になる、はじめからの月の番号（2028年の閏五月、2031年の閏三月） */
const URUU = [21, 56];
const KAN = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
const kanji = (n: number): string => (n <= 10 ? KAN[n] : n < 20 ? `十${KAN[n - 10]}` : n % 10 ? `${KAN[Math.floor(n / 10)]}十${KAN[n % 10]}` : `${KAN[n / 10]}十`);
const TSUKI = ["睦月", "如月", "弥生", "卯月", "皐月", "水無月", "文月", "葉月", "長月", "神無月", "霜月", "師走"];
const YOMI = ["むつき", "きさらぎ", "やよい", "うづき", "さつき", "みなづき", "ふみづき", "はづき", "ながつき", "かんなづき", "しもつき", "しわす"];
export type Kyureki = { month: number; day: number; uruu: boolean; name: string; yomi: string; tsuki: string; hi: string; kisetsu: string };
/** 旧暦の日付。表に無い日（2033-01-31 から先）は null */
export function kyureki(ms: number): Kyureki | null {
  let d = dayNo(ms) - HAJIME;
  if (d < 0) return null;
  let month = 9;
  for (let i = 0; i < DAISHO.length; i++) {
    if (i) month = URUU.includes(i) ? month : (month % 12) + 1;
    const len = DAISHO[i] === "大" ? 30 : 29;
    if (d < len)
      return {
        month, day: d + 1, uruu: URUU.includes(i), name: TSUKI[month - 1], yomi: YOMI[month - 1],
        tsuki: `${URUU.includes(i) ? "閏" : ""}${month === 1 ? "正" : kanji(month)}月`, hi: `${kanji(d + 1)}日`, kisetsu: "春夏秋冬"[Math.floor((month - 1) / 3)],
      };
    d -= len;
  }
  return null;
}

// ---- 日の干支 ----
const JIKKAN = "甲乙丙丁戊己庚辛壬癸";
const JIKKAN_YOMI = ["きのえ", "きのと", "ひのえ", "ひのと", "つちのえ", "つちのと", "かのえ", "かのと", "みずのえ", "みずのと"];
const JUNISHI = "子丑寅卯辰巳午未申酉戌亥";
const JUNISHI_YOMI = ["ね", "うし", "とら", "う", "たつ", "み", "うま", "ひつじ", "さる", "とり", "いぬ", "い"];
/** 日の干支の番号（甲子が 0） */
const kanshiNo = (ms: number): number => (((dayNo(ms) + 17) % 60) + 60) % 60;
export function kanshi(ms: number): { name: string; yomi: string } {
  const n = kanshiNo(ms);
  return { name: JIKKAN[n % 10] + JUNISHI[n % 12], yomi: `${JIKKAN_YOMI[n % 10]} ${JUNISHI_YOMI[n % 12]}` };
}

// ---- 天一神 ----
/** 北から右回り */
export const HOGAKU = ["北", "東北", "東", "東南", "南", "西南", "西", "西北"];
/** いる方角（HOGAKU の番号。天にいる間は null）と、今日を入れてあと何日いるか */
export function tenichi(ms: number): { muki: number | null; ato: number } {
  let n = (kanshiNo(ms) - 45 + 60) % 60; // 己酉が 0
  for (let k = 1; k <= 8; k++) {
    const len = k % 2 ? 6 : 5;
    if (n < len) return { muki: k % 8, ato: len - n };
    n -= len;
  }
  return { muki: null, ato: 16 - n };
}

// ---- 方違え ----
/** a から見た b の方角（地図は x が東、y が南） */
export const hogaku = (a: Pt, b: Pt): number => (Math.round(Math.atan2(b[0] - a[0], a[1] - b[1]) / (Math.PI / 4)) + 8) % 8;
const MIYA: Rect = [11.5, -2.5, 20.5, 8.5];
const toi = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** 塞がった方角の行き先へ行くとき、前の夜に泊まる所（都の中の町の真ん中）。なるべく道の中ほどで、向きがはっきり変わり、遠回りの少ない所を選ぶ */
export function tomaru(ie: Pt, saki: Pt, muki: number): Pt | null {
  let best: Pt | null = null,
    min = Infinity;
  const zen = toi(ie, saki);
  for (let x = 0.5; x < 32; x++)
    for (let y = -1.5; y < 36; y++) {
      const p: Pt = [x, y];
      if (x > MIYA[0] && x < MIYA[2] && y > MIYA[1] && y < MIYA[3]) continue;
      if (toi(ie, p) < 3 || toi(p, saki) < 2 || hogaku(ie, p) === muki || hogaku(p, saki) === muki) continue;
      const [a, b] = [toi(ie, p), toi(p, saki)],
        d = a + b + Math.max(0, zen * 0.4 - a) * 4 + Math.max(0, zen * 0.4 - b) * 4 + Math.max(0, zen * 1.12 - a - b) * 4;
      if (d < min) [best, min] = [p, d];
    }
  return best;
}

// ---- 月 ----
/** その日の月の呼び名と説明（旧暦の日） */
export function tsukiNoNa(day: number): { name: string; text: string } {
  const T: Record<number, [string, string]> = {
    1: ["朔（ついたち）", "月は見えない。旧暦では、この日から月が始まる。"],
    3: ["三日月（みかづき）", "夕方、西の空に細く見え、まもなく沈む。"],
    7: ["上弦の月", "弓を張ったような形なので、「弓張月」ともいう。夕方に見え、夜中に沈む。"],
    15: ["望月（もちづき）", "満月。日が沈むころに出て、夜通し空にある。"],
    16: ["十六夜（いざよい）の月", "満月より少しおくれ、ためらうように出るので「いざよふ」月という。"],
    17: ["立待月（たちまちづき）", "立って待つうちに出てくる月。"],
    18: ["居待月（いまちづき）", "出るのがおそいので、すわって待つ月。"],
    19: ["寝待月（ねまちづき）", "もっとおそいので、寝て待つ月。"],
    20: ["更待月（ふけまちづき）", "夜が更けるのを待って出る月。"],
    22: ["下弦の月", "夜中に出て、朝まで残る。これも弓の形なので「弓張月」という。"],
  };
  const hit = T[day === 8 ? 7 : day === 23 ? 22 : day];
  if (hit) return { name: hit[0], text: hit[1] };
  if (day < 11) return { name: "夕月（ゆうづき）", text: "夕方から見える月。夜が更ける前後に沈み、明け方は暗い。" };
  if (day < 15) return { name: "満ちていく月", text: "夕方にはもう空にあり、夜中を過ぎるまで明るい。" };
  return { name: "有明の月（ありあけのつき）", text: "夜がおそくなってから出て、明けても空に残る月。男が帰る朝の場面によく出てくる。" };
}
