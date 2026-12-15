/**
 * 奈良・平安の宮中の時刻（2026-12-15 ユーザー「現実の時間とリンクさせて」「当時の時間はどういう計算なのか調べて」）。みんなの都（/kyoto）と api/ranking.ts が使う。
 * - 『延喜式』巻十六 陰陽寮の決まり：1日＝12辰刻、1辰刻＝4刻、1刻＝10分（今の30分。当時の1分は今の3分）。1刻の長さは昼も夜も季節でも変わらない（定時法）
 * - 子の刻＝23〜1時。同じ表の春分の日の出が卯三刻（＝6時）、日の入りが酉三刻（＝18時）なので、卯の刻は5時、子の刻は23時に始まる
 * - 日の出・日の入りは、同じ巻の「撃開閇諸門鼓」の表（二十四節気で40の期間）を今日の節気で引く。諸門を開ける鼓は日の出の約18分前、閉じる鼓は日の入りの約18分後
 * - 当時の時刻はその土地の太陽に合わせたもの。ここでは日本標準時にそのまま当てる（京都での差は最大でも20分ほど）
 * 本文は維基文庫。写し誤りとみられる2か所（雨水十日・寒露三日の日入）は、閉門の鼓との差がほかの行と同じになるように直した。調べた記録 = kokugo-vault の下書き「奈良・平安の時刻」
 */

/** "節気＋その何日目から 日の出 日の入り"。辰12＝辰一刻二分、X＝終わり */
const TABLE: readonly string[] = [
  "大雪13 辰12 申46", "小寒1 辰11 申47", "小寒13 卯4X 酉11", "大寒8 卯47 酉12",
  "立春1 卯45 酉15", "立春9 卯42 酉17", "雨水2 卯40 酉21", "雨水10 卯37 酉22",
  "驚蟄3 卯35 酉25", "驚蟄11 卯32 酉27", "春分3 卯30 酉30", "春分10 卯27 酉32",
  "清明3 卯25 酉35", "清明11 卯22 酉37", "穀雨4 卯21 酉40", "穀雨12 卯17 酉42",
  "立夏5 卯15 酉45", "立夏13 卯12 酉47", "小満6 卯11 酉4X", "芒種1 寅47 戌11",
  "芒種13 寅46 戌12", "小暑1 寅47 戌11", "小暑13 卯11 酉4X", "大暑8 卯12 酉47",
  "立秋1 卯15 酉45", "立秋9 卯17 酉42", "処暑2 卯21 酉40", "処暑10 卯22 酉37",
  "白露3 卯25 酉35", "白露11 卯27 酉32", "秋分3 卯30 酉30", "秋分10 卯32 酉27",
  "寒露3 卯35 酉25", "寒露11 卯37 酉22", "霜降4 卯40 酉21", "霜降12 卯42 酉17",
  "立冬5 卯45 酉15", "立冬13 卯47 酉12", "小雪6 卯4X 酉11", "大雪1 辰11 申47",
];
const SEKKI = [..."春分清明穀雨立夏小満芒種夏至小暑大暑立秋処暑白露秋分寒露霜降立冬小雪大雪冬至小寒大寒立春雨水驚蟄".matchAll(/../g)].map((m) => m[0]);
const SHI = "子丑寅卯辰巳午未申酉戌亥";
const DAY = 86400e3;
const JST = 9 * 3600e3;
const mod = (a: number, b: number) => ((a % b) + b) % b;

/** 辰12 → 今の時刻（時。7.1 など） */
const toHour = (s: string): number =>
  mod(SHI.indexOf(s[0]) * 2 - 1, 24) + (Number(s[1]) - 1) / 2 + (s[2] === "X" ? 10 : Number(s[2])) / 20;

const ROWS = TABLE.map((r) => {
  const [head, rise, set] = r.split(" ");
  // 春分を 0、1日＝1度とした位置
  return { at: SEKKI.indexOf(head.slice(0, 2)) * 15 + Number(head.slice(2)) - 1, rise: toHour(rise), set: toHour(set) };
}).sort((a, b) => a.at - b.at);

/** 太陽の黄経（度。春分＝0。誤差は0.1度より小さい） */
function sunLongitude(ms: number): number {
  const d = ms / DAY - 10957.5; // 2000-01-01 12:00 UTC から
  const g = ((357.529 + 0.98560028 * d) * Math.PI) / 180;
  return mod(280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g), 360);
}

/** 0〜24 の時刻（日本標準時） */
export const hourJst = (ms: number): number => mod(ms + JST, DAY) / 3600e3;
/** その日の0時（日本標準時） */
const dayStart = (ms: number): number => ms - mod(ms + JST, DAY);

/** その日の日の出と日の入り（時） */
export function sunHours(ms: number): { rise: number; set: number } {
  const at = sunLongitude(dayStart(ms) + DAY / 2);
  const row = ROWS.filter((r) => r.at <= at).pop() ?? ROWS[ROWS.length - 1];
  return { rise: row.rise, set: row.set };
}
/** 諸門を開ける鼓・閉じる鼓の、日の出・日の入りからの差（時） */
export const GATE = 0.3;

/** 当時の時刻。name＝子の刻、full＝子一刻二分 */
export function jikoku(hour: number): { name: string; full: string } {
  const h = mod(hour + 1, 24),
    shi = SHI[Math.floor(h / 2)],
    bu = Math.floor(mod(h, 2) * 20 + 1e-6),
    b = bu % 10;
  return { name: `${shi}の刻`, full: `${shi}${"一二三四"[Math.floor(bu / 10)]}刻${b ? `${"一二三四五六七八九"[b - 1]}分` : ""}` };
}

/** いちばん近い過去の日の出と、その前の日の出・次の日の出（ms） */
export function sunrises(ms: number): { prev: number; last: number; next: number } {
  const at = (d: number) => {
    const day = dayStart(ms) + d * DAY;
    return day + Math.round(sunHours(day).rise * 60) * 60e3;
  };
  const k = ms >= at(0) ? 0 : -1;
  return { prev: at(k - 1), last: at(k), next: at(k + 1) };
}

/** 日の出から日の入りまでの、仕事の進み 0〜1（日の出の前は、前の日の仕事が終わったあとなので 1） */
export function workDone(ms: number): number {
  const { last } = sunrises(ms);
  const { rise, set } = sunHours(last);
  return Math.min(1, (ms - last) / ((set - rise) * 3600e3));
}
