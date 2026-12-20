/**
 * 単語一覧（/vocab）と単語カード（/word/:lemma）で使う、索引と「見分け方」の純関数（2026-11-15）。
 *
 * ユーザー指示「単語一覧をもっと索引的に」「各語のなかで、見分ける法則を分かるように」
 * 「見分け方は単語カードの中にも出して」。
 *   - 見分け方 = 多義語の意味ごとの決め手（kobunQ v2 の decider.rule・clue）を並べたもの。
 *     データにある文だけを出し、新しい文は作らない。
 *   - 索引 = 五十音の行（あ・か・さ…）か、単語帳の番号の50語ごとの帯。
 * DOM に触れない（描くのは pages/VocabHome.tsx・pages/VocabCard.tsx）。
 */
import deciderTypesJson from '@/data/decider-types.json';
import { listSense } from '@/lib/senseText';

export type DistinguishSense = {
  qid: string;
  sense: string;
  senseNorm?: string;
  meaning_idx?: number;
  decider?: { clue?: string; rule?: string };
};

/**
 * 決め手の型の札（2026-11-15 見本。8語だけ・AI 判定・教員未確認）。
 * 「見分ける」（単語道場）の型を、語ごとの見分け方に札として付ける。札の無い意味は札を出さない。
 */
const DT = deciderTypesJson as { types: Record<string, string>; senses: Record<string, string> };
export const DECIDER_TYPES: Readonly<Record<string, string>> = DT.types;
export function deciderTypeOf(qid: string): string | undefined {
  const t = DT.senses[qid];
  return t && t in DT.types ? t : undefined;
}

export type DistinguishRow = { qid: string; label: string; rule: string; clue?: string; type?: string };

/** 〔 〕 の中だけを取り出す（無ければそのまま） */
export function senseLabel(s: { sense: string; senseNorm?: string }): string {
  if (s.senseNorm) return listSense(s.senseNorm);
  const m = (s.sense || '').match(/〔\s*(.+?)\s*〕/);
  return (m ? m[1] : s.sense || '').trim();
}

/**
 * 見分け方の行（意味の並び順）。意味が2つ以上あり、決め手の文がある意味が2つ以上ある語だけ。
 * 決め手が無い意味は行に出さない（推測で埋めない）。
 */
export function distinguishRows(senses: DistinguishSense[]): DistinguishRow[] {
  if (senses.length < 2) return [];
  const rows = [...senses]
    .sort((a, b) => (a.meaning_idx ?? 0) - (b.meaning_idx ?? 0))
    .filter((s) => (s.decider?.rule ?? '').trim() !== '')
    .map((s) => ({
      qid: s.qid,
      label: senseLabel(s),
      rule: s.decider!.rule!.trim(),
      clue: s.decider?.clue?.trim() || undefined,
      type: deciderTypeOf(s.qid),
    }));
  return rows.length >= 2 ? rows : [];
}

/**
 * 決め手の文の中に〈意味〉が書いてあるか。書いてあれば、見分け方の行に意味の名前を出さない（2026-11-15 ユーザー指示
 * 「気づくと目を覚ますも要らない。説明の中にある」「はずして」）。多義語の決め手616のうち15は〈 〉が無い
 * （「…なら下二段」「同上」など）ので、そのときだけ名前を出す。
 */
export function ruleShowsMeaning(rule: string | undefined): boolean {
  return /〈[^〉]+〉/.test(rule ?? '');
}

/** 五十音の行の見出し（並び順） */
export const KANA_ROWS = ['あ', 'か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ'] as const;
/** かなで始まらない語（漢字の見出しなど）の行。読みは推測しないので、ここにまとめる */
export const OTHER_ROW = '他';

const ROW_MEMBERS: Record<string, string> = {
  あ: 'あいうえおぁぃぅぇぉゔ',
  か: 'かきくけこゕゖ',
  さ: 'さしすせそ',
  た: 'たちつてとっ',
  な: 'なにぬねの',
  は: 'はひふへほ',
  ま: 'まみむめも',
  や: 'やゆよゃゅょ',
  ら: 'らりるれろ',
  わ: 'わゐゑをんゎ',
};

/** 見出しの先頭の「～」「〜」を外す（～あへず → あへず） */
export function indexBase(lemma: string): string {
  return (lemma || '').replace(/^[～〜~]+/, '');
}

/** 語の五十音の行（あ・か…）。かなで始まらなければ OTHER_ROW */
export function kanaRowOf(lemma: string): string {
  let c = indexBase(lemma).charAt(0);
  if (!c) return OTHER_ROW;
  const code = c.charCodeAt(0);
  // カタカナ → ひらがな
  if (code >= 0x30a1 && code <= 0x30f6) c = String.fromCharCode(code - 0x60);
  // 濁点・半濁点を外す（が → か）
  c = c.normalize('NFD').charAt(0);
  for (const row of KANA_ROWS) if (ROW_MEMBERS[row].includes(c)) return row;
  return OTHER_ROW;
}

// ---- フリックで引く索引（2026-12-11、ユーザー指示「引けるが飛べない」「ふりっくで」「なるべく早く索引検索できるように」）----
// 行（あ・か…）のボタンを押したまま払うと、スマホの文字入力と同じ向きの字（左＝い・上＝う・右＝え・下＝お）へ飛ぶ。
// 一覧の見出しは行ではなく字（あ・い・う…）ごとにする。

/** 行ごとのフリックの字：[中央, 左, 上, 右, 下]。空は字なし（や行の左右など） */
export const FLICK_KANA: Readonly<Record<string, readonly [string, string, string, string, string]>> = {
  あ: ['あ', 'い', 'う', 'え', 'お'],
  か: ['か', 'き', 'く', 'け', 'こ'],
  さ: ['さ', 'し', 'す', 'せ', 'そ'],
  た: ['た', 'ち', 'つ', 'て', 'と'],
  な: ['な', 'に', 'ぬ', 'ね', 'の'],
  は: ['は', 'ひ', 'ふ', 'へ', 'ほ'],
  ま: ['ま', 'み', 'む', 'め', 'も'],
  や: ['や', '', 'ゆ', '', 'よ'],
  ら: ['ら', 'り', 'る', 'れ', 'ろ'],
  // わ行はスマホの配列（左＝を・上＝ん）に、古文の ゐ・ゑ を右・下に足す
  わ: ['わ', 'を', 'ん', 'ゐ', 'ゑ'],
};

export type FlickDir = 'center' | 'left' | 'up' | 'right' | 'down';
const DIR_INDEX: Record<FlickDir, number> = { center: 0, left: 1, up: 2, right: 3, down: 4 };

/** 指の動き（押した所からのずれ）から払った向き。threshold 未満は中央 */
export function flickDir(dx: number, dy: number, threshold = 16): FlickDir {
  if (Math.hypot(dx, dy) < threshold) return 'center';
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

/** 五十音の字の並び（索引の見出しの順）。最後に OTHER_ROW */
export const KANA_ORDER: readonly string[] = [
  ...KANA_ROWS.flatMap((row) => {
    const f = FLICK_KANA[row];
    // わ行は わ・ゐ・ゑ・を・ん の順
    return row === 'わ' ? ['わ', 'ゐ', 'ゑ', 'を', 'ん'] : [f[0], f[1], f[2], f[3], f[4]].filter(Boolean);
  }),
  OTHER_ROW,
];

const SMALL_TO_LARGE: Record<string, string> = {
  ぁ: 'あ', ぃ: 'い', ぅ: 'う', ぇ: 'え', ぉ: 'お', ゕ: 'か', ゖ: 'け', っ: 'つ', ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', ゎ: 'わ',
};

/** 語の頭の字（索引の見出し）。カタカナ・濁点・小さい字はならす。かなで始まらなければ OTHER_ROW */
export function kanaOf(lemma: string): string {
  let c = indexBase(lemma).charAt(0);
  if (!c) return OTHER_ROW;
  const code = c.charCodeAt(0);
  if (code >= 0x30a1 && code <= 0x30f6) c = String.fromCharCode(code - 0x60);
  c = c.normalize('NFD').charAt(0);
  c = SMALL_TO_LARGE[c] ?? c;
  return KANA_ORDER.includes(c) ? c : OTHER_ROW;
}

/** その字の行（あ・か…）。OTHER_ROW はそのまま */
export function rowOfKana(kana: string): string {
  for (const row of KANA_ROWS) if (FLICK_KANA[row].includes(kana)) return row;
  return OTHER_ROW;
}

/**
 * 行のボタンを払った向きから、飛ぶ先の字を決める。
 * その字に語が無ければ、同じ行の後ろの字→前の字の順で語のある字へ。行に語が無ければ null
 */
export function flickTarget(row: string, dir: FlickDir, available: ReadonlySet<string>): string | null {
  if (row === OTHER_ROW) return available.has(OTHER_ROW) ? OTHER_ROW : null;
  const f = FLICK_KANA[row];
  if (!f) return null;
  const want = f[DIR_INDEX[dir]] || f[0];
  if (available.has(want)) return want;
  const inRow = KANA_ORDER.filter((k) => rowOfKana(k) === row);
  const i = inRow.indexOf(want);
  for (let j = i + 1; j < inRow.length; j++) if (available.has(inRow[j])) return inRow[j];
  for (let j = i - 1; j >= 0; j--) if (available.has(inRow[j])) return inRow[j];
  return null;
}

const collator = new Intl.Collator('ja');
/** 五十音順の比較（先頭の～は無視） */
export function compareKana(a: string, b: string): number {
  return collator.compare(indexBase(a), indexBase(b));
}

/** 単語帳の番号の帯（50語ごと）。番号の無い語（9999）は「追加」 */
export const BAND_SIZE = 50;
export function numberBandOf(group: number): string {
  if (!Number.isFinite(group) || group >= 9999 || group < 1) return '追加';
  const start = Math.floor((group - 1) / BAND_SIZE) * BAND_SIZE + 1;
  return `${start}–${start + BAND_SIZE - 1}`;
}
