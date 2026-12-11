/**
 * 空欄補充（blank-fill）の古語の選択肢を、例文の空欄に入る「活用した形」で出す（純粋関数。DOM・fetch・DB に触れない）。
 *
 * 2026-12-12 ユーザー指示「単語は終止形ではなく活用した形で選択肢にして欲しい」（定期考査では文中の活用した形で問われる）。
 * 事前調査 = E:\A2A\_work\kobun-grammar-rethink\tango-katsuyou-sentakushi.md（案A＋案Cの絞り込み）。
 * 照合 = E:\A2A\_work\kobun-grammar-rethink\tango\impl\（教材 texts-v3 と用例バンクの実例で、型ごとに写し方を確かめた）。
 *
 *   正解 … 空欄に元々入っていた語形（slim の例文の mark の位置の文字。例「おどろか」）
 *   誤答 … 正解と同じ活用の種類の語（動詞は段の種類が同じなら行は問わない・形容詞はク／シク・形容動詞はナリ）に、
 *          正解の語尾を写した形（段写し。「おどろか」→ あふ「あは」・ありく「ありか」）
 *
 * 決められないものは null を返し、呼ぶ側はその問題を今までどおり（4つとも見出し語）で出す。1問の中で活用した形と見出し語を混ぜない。
 *   ・正解の語形・見出し語にかな以外（漢字など）や「～」「・」・空白がある
 *   ・活用しない語（名詞・副詞・連語など）・活用の種類がデータ（vocabIndex の pos）から1つに決まらない語
 *   ・単語データの活用の種類が教材の実例と食い違う9語（KOGO_TYPE_CONFLICT。誤答の候補からも外す）
 *   ・動詞の音便形（い・う・っ・ん）・形容詞の語幹だけ・撥音便など、語尾の写し方が一意に決まらない形
 *   ・変格活用・上一段など、扱う種類（四段・下二段・ク・シク・ナリ）の外。上二段・タリ活用の見出し語はデータに無い
 *
 * 活用の種類は src/data/vocabIndex.json の pos を読むだけ（単語データは変えない）。
 */
import bundledVocabIndex from '../../data/vocabIndex.json';

/** 扱う活用の種類（動詞は行を問わない種類の名前） */
export type KogoClass = '四段' | '下二段' | 'ク' | 'シク' | 'ナリ';

export type KogoType = { cls: KogoClass; /** 動詞の行（カ・ハ…）。形容詞・形容動詞は無し */ row?: string };

/**
 * 語尾の型。誤答へは、この型をそのまま写す。
 *   四段   … dan＝ア段0・イ段1・ウ段2・エ段3（語幹＋行のその段の字）
 *   下二段 … dan＝'E'（エ段）か 'U'（ウ段）、suffix＝''・'よ'（エ段の後ろ）・'る'・'れ'（ウ段の後ろ）
 *   ク・シク・ナリ … 語幹の後ろの文字列（ク・シクは「く・から・かり・う・き・かる・けれ・かれ」と終止、ナリは「なら・なり・に・なる・なれ」）
 */
export type KogoSlot =
  | { cls: '四段'; dan: 0 | 1 | 2 | 3 }
  | { cls: '下二段'; dan: 'E' | 'U'; suffix: '' | 'よ' | 'る' | 'れ' }
  | { cls: 'ク' | 'シク' | 'ナリ'; ending: string };

/** 行ごとのア・イ・ウ・エ段の字 */
const ROWS: Record<string, string> = {
  カ: 'かきくけ',
  ガ: 'がぎぐげ',
  サ: 'さしすせ',
  ザ: 'ざじずぜ',
  タ: 'たちつて',
  ダ: 'だぢづで',
  ナ: 'なにぬね',
  ハ: 'はひふへ',
  バ: 'ばびぶべ',
  マ: 'まみむめ',
  ヤ: 'やいゆえ',
  ラ: 'らりるれ',
  ワ: 'わゐうゑ',
};

/**
 * 単語データ（vocabIndex の pos）の活用の種類が、教材 texts-v3 のトークンの活用の種類と食い違う語（事前調査 s6）。
 * 正解にも誤答にも使わない（どちらが正しいかは未確認。きこゆ・まゐらすは教材では下二段）。
 */
export const KOGO_TYPE_CONFLICT: ReadonlySet<string> = new Set([
  'きこゆ',
  'まゐらす',
  'たまふ',
  'おこす',
  'しる',
  'くだる',
  'たてまつる',
  'まどふ',
  'ものす',
]);

// 活用の種類を読み取れる pos の書き方（これ以外＝「2系統」「／」「同音異義」「副詞・…」などは決めない）。
// 末尾の（ ）は、活用の種類を変えない注記だけを許す
const VERB_POS = /^動詞・(.)行(四段|下二段)(?:活用)?(?:（(?:尊敬語|謙譲語|敬語動詞)）)?$/;
const ADJ_POS = /^形容詞・?(ク|シク)活用$/;
const ADJV_POS = /^形容動詞・ナリ活用(?:（感動詞としても）)?$/;

/** pos（vocabIndex の書き方）から活用の種類。決められなければ null */
export function kogoTypeOfPos(pos: string | undefined | null): KogoType | null {
  if (!pos) return null;
  const v = VERB_POS.exec(pos);
  if (v) return ROWS[v[1]] ? { cls: v[2] as '四段' | '下二段', row: v[1] } : null;
  const a = ADJ_POS.exec(pos);
  if (a) return { cls: a[1] as 'ク' | 'シク' };
  if (ADJV_POS.test(pos)) return { cls: 'ナリ' };
  return null;
}

const KANA_ONLY = /^[\u3041-\u3096]+$/;

type VocabIndexEntry = { pos?: string };
const VOCAB_INDEX = bundledVocabIndex as unknown as Record<string, VocabIndexEntry>;

/**
 * 見出し語の活用の種類（段写しに使えるときだけ）。
 * かなだけの見出し語・食い違う9語でない・pos から種類が1つに決まる・見出し語の語尾がその種類の形、のときだけ返す。
 */
export function kogoTypeOf(lemma: string, index: Record<string, VocabIndexEntry> = VOCAB_INDEX): KogoType | null {
  if (!lemma || !KANA_ONLY.test(lemma) || KOGO_TYPE_CONFLICT.has(lemma)) return null;
  const t = kogoTypeOfPos(index[lemma]?.pos);
  if (!t) return null;
  if (t.cls === '四段' || t.cls === '下二段') {
    // 見出し語（終止形）はウ段で終わり、語幹が1字以上
    if (lemma.length < 2 || lemma[lemma.length - 1] !== ROWS[t.row!][2]) return null;
  } else if (t.cls === 'ク' || t.cls === 'シク') {
    if (lemma.length < 2 || !lemma.endsWith('し') && !(t.cls === 'シク' && lemma.endsWith('じ'))) return null;
  } else if (t.cls === 'ナリ') {
    if (lemma.length < 3 || !lemma.endsWith('なり')) return null;
  }
  return t;
}

// 形容詞の語尾（ク・シク共通。シクは見出し語の後ろ、クは「し」を除いた語幹の後ろ）。
// 終止形はクの「し」・シクの ''。語幹だけ（語幹用法）・イ音便「い」・撥音便「ん」は扱わない
const ADJ_ENDINGS = new Set(['く', 'から', 'かり', 'う', 'き', 'かる', 'けれ', 'かれ']);
// 形容動詞ナリ活用の語尾。語幹だけ・撥音便「なん」・「な」は扱わない
const ADJV_ENDINGS = new Set(['なら', 'なり', 'に', 'なる', 'なれ']);

/** 語幹（見出し語のうち、活用で変わらない部分） */
function stemOf(lemma: string, t: KogoType): string {
  if (t.cls === 'シク') return lemma; // シクは見出し語の後ろに語尾が付く形で扱う（あさまし＋く）
  if (t.cls === 'ナリ') return lemma.slice(0, -2);
  return lemma.slice(0, -1); // 四段・下二段・ク
}

/** 見出し語と語形から語尾の型を読む。読めなければ null */
export function parseKogoForm(lemma: string, t: KogoType, surface: string): KogoSlot | null {
  if (!KANA_ONLY.test(surface)) return null;
  const stem = stemOf(lemma, t);
  if (!surface.startsWith(stem)) return null;
  const rest = surface.slice(stem.length);
  switch (t.cls) {
    case '四段': {
      const row = ROWS[t.row!];
      if (rest.length !== 1) return null;
      const dan = row.indexOf(rest);
      // 音便（い・う・っ・ん）は行の字に無いので、ここで外れる
      return dan >= 0 ? { cls: '四段', dan: dan as 0 | 1 | 2 | 3 } : null;
    }
    case '下二段': {
      const row = ROWS[t.row!];
      const head = rest[0];
      const suffix = rest.slice(1);
      if (head === row[3] && (suffix === '' || suffix === 'よ')) return { cls: '下二段', dan: 'E', suffix };
      if (head === row[2] && (suffix === '' || suffix === 'る' || suffix === 'れ')) return { cls: '下二段', dan: 'U', suffix };
      return null;
    }
    case 'ク':
      return rest === 'し' || ADJ_ENDINGS.has(rest) ? { cls: 'ク', ending: rest } : null;
    case 'シク':
      return rest === '' || ADJ_ENDINGS.has(rest) ? { cls: 'シク', ending: rest } : null;
    case 'ナリ':
      return ADJV_ENDINGS.has(rest) ? { cls: 'ナリ', ending: rest } : null;
  }
}

/** 語尾の型を別の見出し語に当てはめた語形。種類が違えば null */
export function applyKogoSlot(lemma: string, t: KogoType, slot: KogoSlot): string | null {
  if (slot.cls !== t.cls) return null;
  const stem = stemOf(lemma, t);
  switch (slot.cls) {
    case '四段':
      return stem + ROWS[t.row!][slot.dan];
    case '下二段':
      return stem + ROWS[t.row!][slot.dan === 'E' ? 3 : 2] + slot.suffix;
    default:
      return stem + slot.ending;
  }
}

/** 見出し語 src の語形 srcSurface の語尾を、見出し語 dst に写した語形。写せなければ null */
export function copyKogoForm(srcLemma: string, srcSurface: string, dstLemma: string): string | null {
  const ts = kogoTypeOf(srcLemma);
  const td = kogoTypeOf(dstLemma);
  if (!ts || !td || ts.cls !== td.cls) return null;
  const slot = parseKogoForm(srcLemma, ts, srcSurface);
  return slot ? applyKogoSlot(dstLemma, td, slot) : null;
}

const BLANK = /〔[\s\u3000]*[〕\]]/;

/**
 * 空欄補充の例文で、空欄に元々入っていた語形。
 * slim の例文（同じ本文）の mark が1か所ならその位置の文字、無ければ本文と空欄入りの文の差（空欄が1か所のときだけ）。
 * 空欄が2か所以上（え〜ず などの呼応）・取れないときは null
 */
export function blankSurface(
  examples: ReadonlyArray<{ jp: string; mark?: [number, number][] }> | undefined,
  jp: string,
  jpBlank: string | undefined
): string | null {
  const ex = examples?.find((e) => e.jp === jp);
  if (ex?.mark) {
    if (ex.mark.length !== 1) return null;
    const [a, n] = ex.mark[0];
    const s = jp.slice(a, a + n);
    return s.length === n && n > 0 ? s : null;
  }
  if (!jpBlank) return null;
  const parts = jpBlank.split(BLANK);
  if (parts.length !== 2) return null;
  const [head, tail] = parts;
  if (!jp.startsWith(head) || !jp.endsWith(tail) || jp.length <= head.length + tail.length) return null;
  return jp.slice(head.length, jp.length - tail.length);
}

/** 正解の語と空欄の語形から作る「段写し」の計画。対象外なら null */
export type KogoPlan = {
  surface: string;
  type: KogoType;
  slot: KogoSlot;
  /** 誤答の候補 w を使えるか（同じ活用の種類・語形が作れる・正解とも、既に選んだ誤答とも文字が重ならない） */
  accept: (w: { lemma?: unknown }, picked: ReadonlyArray<{ lemma?: unknown }>) => boolean;
  /** 4つの選択肢の文字（qid → 文字）。1つでも作れなければ null（その問題は今までどおり） */
  labels: (options: ReadonlyArray<{ qid: string; lemma: string }>, correctQid: string) => Record<string, string> | null;
};

export function kogoBlankPlan(correctLemma: string, surface: string | null | undefined): KogoPlan | null {
  if (!surface) return null;
  const type = kogoTypeOf(correctLemma);
  if (!type) return null;
  const slot = parseKogoForm(correctLemma, type, surface);
  if (!slot) return null;
  const formOf = (lemma: unknown): string | null => {
    if (typeof lemma !== 'string') return null;
    const t = kogoTypeOf(lemma);
    return t && t.cls === type.cls ? applyKogoSlot(lemma, t, slot) : null;
  };
  return {
    surface,
    type,
    slot,
    accept: (w, picked) => {
      const f = formOf(w.lemma);
      if (!f || f === surface) return false;
      return !picked.some((p) => formOf(p.lemma) === f);
    },
    labels: (options, correctQid) => {
      const out: Record<string, string> = {};
      const seen = new Set<string>();
      for (const o of options) {
        const label = o.qid === correctQid ? surface : formOf(o.lemma);
        if (!label || seen.has(label)) return null;
        seen.add(label);
        out[o.qid] = label;
      }
      return out[correctQid] === surface ? out : null;
    },
  };
}
