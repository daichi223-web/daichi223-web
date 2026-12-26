// ランキング（出世争い）の決まりのうち、サーバー（api/ranking.ts・api/_rankingInput.ts）と画面（src/lib/ranking.ts）の両方で使うもの。
// 純関数だけ。ほかのファイルを import しない（api から ../src/lib/rankingRules.js で読むため）。設計 = docs/ranking-design.md

export const NICKNAME_MAX = 12;
/** 位階の点数の最大（330語 × ★12） */
export const RANK_SCORE_MAX = 3960;

/** 位階の点数の上限 = min(3960, 12 × 正解したことのある qid の数)。SQL の ranking_score_cap と同じ式 */
export function scoreCapFor(correctQidCount: number): number {
  const n = Number.isFinite(correctQidCount) ? Math.max(0, Math.floor(correctQidCount)) : 0;
  return Math.min(RANK_SCORE_MAX, 12 * n);
}

/** ニックネームを整える：NFKC・前後の空白を除く・中の連続した空白を1つに */
export function normalizeNickname(raw: string): string {
  return raw.normalize('NFKC').trim().replace(/\s+/g, ' ');
}

/** 文字数（サロゲートペアを1字に数える。SQL の char_length と同じ） */
export function charLength(s: string): number {
  return [...s].length;
}

/** 重複の判定に使う形：大小・全半角（NFKC）・空白を同一視する */
export function nicknameKey(nickname: string): string {
  return normalizeNickname(nickname).toLowerCase().replace(/\s+/g, '');
}

// 見えない文字・制御文字・行区切り・私用領域
const CONTROL_RE = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}]/u;
// URL・メール・SNS の ID らしいもの
const URL_RE =
  /(https?:|:\/\/|www\.|[a-z0-9-]+\.(com|net|org|jp|io|me|ly|co|app|dev|info|xyz|link|page|gl|to|tv|cc|site)\b|@[a-z0-9_.]{2,}|[a-z0-9._-]+@[a-z0-9-]+)/i;

/**
 * 小さな NG 語の表（ひらがなに寄せ、記号と空白を除いた形で部分一致を見る）。
 * 人の名前に入りうる短い語（かす・ぶす など）は誤って弾くので入れない。足りない分は先生の「非表示」で補う。
 */
export const NG_WORDS: readonly string[] = [
  'しね', '死ね', 'ころす', '殺す', 'ころせ', '殺せ', 'ばか', '馬鹿', 'あほ', '阿呆', 'きもい', 'きしょい', 'うざい',
  'がいじ', 'ちんこ', 'ちんぽ', 'まんこ', 'うんこ', 'せっくす', 'えろ', 'おっぱい', 'れいぷ',
  'fuck', 'shit', 'bitch', 'sex', 'porn', 'dick',
  // なりすまし（「匿名」は、ニックネームを入れていない人の表示「匿名 N」と紛れるため）
  '運営', '管理者', 'admin', '先生', '匿名',
];

/** カタカナをひらがなに寄せる */
function toHiragana(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** NG 語の判定用の形（NFKC・小文字・ひらがな・記号と空白を除く） */
export function ngFoldKey(s: string): string {
  return toHiragana(s.normalize('NFKC').toLowerCase()).replace(/[\s\p{P}\p{S}ー〜~_]/gu, '');
}

export function hasNgWord(s: string): boolean {
  const k = ngFoldKey(s);
  return NG_WORDS.some((w) => k.includes(ngFoldKey(w)));
}

export type NicknameCheck = { ok: true; nickname: string; key: string } | { ok: false; error: string };

/** ニックネームの検査（利用者に見せてよい短い理由を返す）。重複は DB を見ないと分からないので別 */
export function checkNickname(raw: unknown): NicknameCheck {
  if (typeof raw !== 'string') return { ok: false, error: 'ニックネームを書いてください' };
  if (CONTROL_RE.test(raw.normalize('NFKC'))) return { ok: false, error: '使えない文字が入っています' };
  const nickname = normalizeNickname(raw);
  const len = charLength(nickname);
  if (len < 1) return { ok: false, error: 'ニックネームを書いてください' };
  if (len > NICKNAME_MAX) return { ok: false, error: `${NICKNAME_MAX}字までです` };
  if (URL_RE.test(nickname)) return { ok: false, error: 'URL やメールのような文字は使えません' };
  if (hasNgWord(nickname)) return { ok: false, error: 'そのニックネームは使えません' };
  return { ok: true, nickname, key: nicknameKey(nickname) };
}

// ---- 匿名の表示（2026-12-09 ユーザー指示「基本全員参加。匿名で。ニックネームを入れたら名前が変わる」） ----

/** ニックネームを入れていない人の表示名 */
export function anonName(no: number): string {
  return `匿名 ${no}`;
}

/**
 * 匿名の番号：同じ学校・学年の参加者を、参加した順（created_at、同じなら pid）に 1, 2, 3… と数える。
 * ニックネームを入れた人・出ない人も数に入れる（番号が出る出ないや名前の変更で、ほかの人の番号が変わらないように）
 */
export function anonNumbers(rows: readonly { pid: string; createdAt: string }[]): Map<string, number> {
  const sorted = [...rows].sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || a.pid.localeCompare(b.pid));
  return new Map(sorted.map((r, i) => [r.pid, i + 1]));
}

/** 表示名：ニックネームがあればそれ、無ければ「匿名 N」 */
export function displayName(nickname: string | null | undefined, anonNo: number | undefined): string {
  return nickname ? nickname : anonName(anonNo ?? 0);
}

const DAY_MS = 864e5;
const JST_MS = 9 * 3600e3;

/** その時刻を含む週（月曜0時 JST はじまり）の始まりの時刻（ms epoch） */
export function weekStartJst(nowMs: number): number {
  const jst = new Date(nowMs + JST_MS);
  const dow = jst.getUTCDay(); // 0=日
  const back = (dow + 6) % 7; // 月曜から何日たったか
  const day0 = Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate()) - back * DAY_MS;
  return day0 - JST_MS;
}

/** 週のボーナス得点（2026-12-26 ユーザー指示）。[その週の正解数, その週のボーナスの合計]。画面の説明（RankingPage の TensuNote）もこの表から */
export const WEEK_BONUS: readonly (readonly [number, number])[] = [
  [250, 5], [500, 10], [1000, 20], [1500, 30], [2000, 40], [2500, 50],
];
/** 1週の正解数に応じたボーナス */
export function weekBonusOf(correct: number): number {
  return WEEK_BONUS.reduce((best, [n, p]) => (correct >= n ? p : best), 0);
}
/** ボーナスを数え始めた週（2026-12-21 の月曜0時 JST）。前の週までさかのぼらない（位が急に大きく動くため） */
export const WEEK_BONUS_START = Date.UTC(2026, 11, 21) - JST_MS;
const WEEK_MS = 7 * DAY_MS;
/** 数える週の始まり（JST の月曜0時）の並び。from が週の始まりでない・数え始めより前・先の週なら、はじめから */
export function bonusWeeks(from: unknown, nowMs: number): number[] {
  const now = weekStartJst(nowMs);
  const t = typeof from === 'string' ? Date.parse(from) : NaN;
  const ok = t >= WEEK_BONUS_START && t <= now && weekStartJst(t) === t;
  const weeks: number[] = [];
  for (let w = ok ? t : WEEK_BONUS_START; w <= now; w += WEEK_MS) weeks.push(w);
  return weeks;
}

/** その時刻が入る月の1日0時（JST）の UTC ミリ秒 */
export function monthStartJst(nowMs: number): number {
  const jst = new Date(nowMs + JST_MS);
  return Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), 1) - JST_MS;
}

/** 月の始まり（monthStartJst の値）の、前の月の1日0時（JST） */
export function prevMonthStartJst(monthStartMs: number): number {
  const jst = new Date(monthStartMs + JST_MS);
  return Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth() - 1, 1) - JST_MS;
}

/** 期間の始まり（JST の0時の UTC ミリ秒）→ "YYYY-MM-DD"（JST の日付） */
export function jstDateKey(ms: number): string {
  return new Date(ms + JST_MS).toISOString().slice(0, 10);
}

/** "YYYY-MM-DD"（JST の日付）→ その日0時（JST）の UTC ミリ秒 */
export function jstDateMs(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d) - JST_MS;
}

/** 記録に入れる順位の下限（週間・月間の上位10人。2026-12-09 ユーザー指示） */
export const RECORD_TOP = 10;

/** 正解数から記録の順位（同じ数は同じ順位 1, 2, 2, 4）。0問の人と RECORD_TOP 位より下は入れない */
export function recordPlaces<T extends { n: number }>(rows: readonly T[], top = RECORD_TOP): (T & { place: number })[] {
  const sorted = rows.filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
  const out: (T & { place: number })[] = [];
  sorted.forEach((r, i) => {
    const prev = out[i - 1];
    const place = prev && prev.n === r.n ? prev.place : i + 1;
    if (place <= top) out.push({ ...r, place });
  });
  return out;
}

/** 端末の昇進の記録の時刻として受け付ける範囲の始まり（2025-04-01 0時 JST）。これより前と未来は使わない */
export const HISTORY_FROM_MS = Date.UTC(2025, 3, 1) - JST_MS;
