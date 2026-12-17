/**
 * 修行の画面の暮らし（2026-12-17 ユーザー指示「出家のほうをもっとリッチなUIにしたい」「サボってると先生に怒られるようにしよう」）。
 * - 六時（ろくじ）：寺で一昼夜を六つに分けて勤行をした時刻。名前と刻は辞書（デジタル大辞泉・日本国語大辞典、コトバンクで 2026-12-17 に確認）。
 *   大辞泉＝晨朝 卯の刻（午前6時ごろ）・日中 正午・日没 日暮れ・初夜 戌の刻（午後8時ごろ）・中夜 亥〜丑の刻（午後10時〜午前2時ごろ）・
 *   後夜 寅の刻（午前4時ごろ）。日本国語大辞典は晨朝を辰の刻（午前8時ごろ）とし、辞書で違う。
 *   **六つの境目（何時から何時まで）は辞書に無いので、ここで決めたゲームの区切り**。
 *   古文の例は辞書の用例（枕草子・源氏物語）で、原典とは未照合。
 * - 師の小言：最後に学んだ日から何日あいたかで、先生（師）の言葉が変わる。台詞は先生ごとの口調にせず中立（AI 作成・教員未確認）。
 *   罰（段が下がる等）は無い。言葉だけ。
 */
import { STORAGE_KEYS } from './storageKeys';

export type Rokuji = {
  name: string;
  yomi: string;
  /** 辞書の刻と今の時刻 */
  koku: string;
  text: string;
  /** 古文の例（辞書の用例） */
  rei: { t: string; src: string } | null;
  /** その時刻の空（山の絵の色） */
  sky: 'dawn' | 'day' | 'dusk' | 'night';
};

/** from＝始まりの時（24時制）。並びは一日の順 */
const ROKUJI: readonly (Rokuji & { from: number })[] = [
  { from: 3, name: '後夜', yomi: 'ごや', koku: '寅の刻・午前4時ごろ', text: '夜明け前の勤行の時刻。', rei: { t: '後夜など果てて、少しうちやすみたる寝耳に', src: '枕草子' }, sky: 'night' },
  { from: 5, name: '晨朝', yomi: 'じんじょう', koku: '卯の刻・午前6時ごろ', text: '朝の勤行の時刻。', rei: null, sky: 'dawn' },
  { from: 9, name: '日中', yomi: 'にっちゅう', koku: '正午ごろ', text: '昼の勤行の時刻。', rei: null, sky: 'day' },
  { from: 15, name: '日没', yomi: 'にちもつ', koku: '日暮れ', text: '夕べの勤行の時刻。', rei: null, sky: 'dusk' },
  { from: 19, name: '初夜', yomi: 'しょや', koku: '戌の刻・午後8時ごろ', text: '宵の勤行の時刻。', rei: { t: '初夜といひしかども、夜もいたう更けにけり', src: '源氏物語・若紫' }, sky: 'night' },
  { from: 21, name: '中夜', yomi: 'ちゅうや', koku: '亥の刻から丑の刻・午後10時〜午前2時ごろ', text: '夜中の勤行の時刻。', rei: null, sky: 'night' },
];

/** 時（0〜24の小数）→ 六時 */
export function rokujiOf(hour: number): Rokuji {
  const h = ((hour % 24) + 24) % 24;
  let cur = ROKUJI[ROKUJI.length - 1];
  for (const r of ROKUJI) if (h >= r.from) cur = r;
  const { from: _from, ...rest } = cur;
  void _from;
  return rest;
}
export const ROKUJI_NAMES: readonly string[] = ROKUJI.map((r) => r.name);

const dayNo = (key: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : null;
};
const todayNo = (now: Date): number => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;

/** 学んだ日（YYYY-MM-DD）の並び → 最後に学んだ日から今日まで何日あいたか（今日学んだ＝0。分からない＝null） */
export function idleDaysOf(days: readonly (string | null | undefined)[], now: Date): number | null {
  let last: number | null = null;
  for (const d of days) {
    const n = d ? dayNo(d) : null;
    if (n !== null && (last === null || n > last)) last = n;
  }
  if (last === null) return null;
  return Math.max(0, todayNo(now) - last);
}

/** 端末の記録（連続学習の最後の日・先生ごとの最後の日）から、あいた日数 */
export function readIdleDays(now: Date = new Date()): number | null {
  try {
    const days: string[] = [];
    const s = localStorage.getItem(STORAGE_KEYS.streakLastActive);
    if (s) days.push(s);
    const raw = localStorage.getItem(STORAGE_KEYS.teacherBond);
    const bond: unknown = raw ? JSON.parse(raw) : null;
    if (bond && typeof bond === 'object')
      for (const v of Object.values(bond as Record<string, unknown>)) {
        const last = v && typeof v === 'object' ? (v as { last?: unknown }).last : null;
        if (typeof last === 'string' && last) days.push(last);
      }
    return idleDaysOf(days, now);
  } catch {
    return null;
  }
}

/** 0＝今日つとめた（ほめる）・1＝きのうまで（うながす）・2＝2〜3日（叱る）・3＝4〜6日（強く叱る）・4＝7日以上（喝） */
export type ScoldLevel = 0 | 1 | 2 | 3 | 4;
export const scoldLevelOf = (idle: number): ScoldLevel => (idle <= 0 ? 0 : idle === 1 ? 1 : idle <= 3 ? 2 : idle <= 6 ? 3 : 4);

const LINES: Record<ScoldLevel, readonly string[]> = {
  0: ['今日のお勤め、しかと見ました。その調子です。', '今日も経（単語）を開きましたね。よく励んでいます。', '毎日のお勤めこそ修行の道。今日もよく続けました。'],
  1: ['今日のお勤めはまだですか。昨日の分を忘れないうちに。', 'さあ、今日のお勤めを始めましょう。十問からでかまいません。'],
  2: ['{n}日も単語を開いていませんね。修行を怠ってはいけません。', '{n}日もお勤めを休むとは。今日こそ経（単語）を開きなさい。'],
  3: ['{n}日も怠けているとは何事ですか。寺の者に示しがつきません。', 'これ、{n}日もどこへ行っていたのです。修行の道はそんなに甘くありませんよ。'],
  4: ['喝！ {n}日も修行を放り出すとは。今日、まず十問から始めなさい。', '喝！ {n}日も姿を見せぬとは。覚えた言葉も逃げていきますよ。'],
};

/** 小言の一言（seed で選ぶ文を変える。同じ日は同じ文） */
export function scoldLine(idle: number, seed: number): string {
  const lines = LINES[scoldLevelOf(idle)];
  return lines[Math.abs(Math.floor(seed)) % lines.length].replace('{n}', String(idle));
}
