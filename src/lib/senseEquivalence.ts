/**
 * 出題の「正解が2つになる」のを防ぐための同義判定と、それに沿った誤答の選び方。
 *
 * 2つの意味（qid）が「同じ意味として紛れる」とは:
 *   (a) 訳の穴の断片（sense の 〔 〕 の中身）が、括弧の注記を外して正規化すると一致する
 *   (b) 辞書形（senseNorm）を「どれか1つでよい言い方」に分けた（expandNorm）どれかが正規化後に一致する
 * 「（本動詞）」「（活用違い）」「（尊敬）」など括弧の注記だけの違いは同じ意味とみなす。
 *
 * 「同じ語の表記ちがい」の見出し語とは、見出し語を分解した語形（「・」「/」の併記、「～」以降の
 * 「打消」等の注記、括弧を外す）が交わるもの。加えて、形容詞の「〜し」と連用形「〜く」、
 * 形容動詞の「〜なり」と語幹も同じ語とみなす（あいなし⇔あいなく、わりなし⇔わりなく、
 * いたし⇔いたく、あながちなり⇔あながち）。品詞は「〜し」「〜なり」側の語で見る
 * （連体詞の「ありし・ありつる」を動詞「ありく」と同じにしないため）。
 *
 * 純粋関数。クライアント（src/App.tsx）と API（api/getChoices.ts）の両方から使う。
 * API は Node の ESM で動くので、import には拡張子 .js を付ける。
 */
import { expandNorm, normalizeAnswer } from './writingJudge.js';
import { isOverlapPair } from './senseOverlap.js';
import { shuffle } from './shuffle.js';

// 同じ見出し語の別の意味は、誤答に入れてよい（どの形式でも）。意味が2つ以上ある語は、
// 「この語の意味を選ぶ」でも例文を最初から出している（WordQuizContent の contextRequired）ので、例文で区別できる。
// 2026-11-05 に一度「word-meaning では入れない」としたが、例文が隠れているという前提が誤りだったので戻した。

/** 番号が近い（前後10以内）語を先に、残りを後に。それぞれの中は偏りなく混ぜる（API とフォールバックで同じ順に揃える） */
export const NEARBY_GROUP_RANGE = 10;
export function nearbyFirst<T extends object>(words: T[], group: number, rng: () => number = Math.random): T[] {
  const near: T[] = [];
  const far: T[] = [];
  for (const w of words) {
    const g = Number((w as { group?: unknown }).group);
    (Number.isFinite(g) && Math.abs(g - group) <= NEARBY_GROUP_RANGE ? near : far).push(w);
  }
  return [...shuffle(near, rng), ...shuffle(far, rng)];
}

/** 判定に使う1つの意味（Word / kobun_q の1行と同じ形の一部） */
export interface SenseLike {
  qid: string;
  lemma: string;
  /** 訳の穴埋め断片。例: "〔 気づい 〕" */
  sense?: string;
  /** 辞書形の意味。例: "意地が悪い・ひどい" "いらっしゃる（本動詞）" */
  senseNorm?: string;
  /** 品詞。表記ちがいの判定（形容詞・形容動詞）に使う */
  pos?: string;
}

/** 選択肢が「意味」か「見出し語」か */
export type ChoiceMode = 'sense' | 'lemma';

// 全角・半角どちらの括弧も注記として外す
const PAREN = /[（(][^）)]*[）)]/g;
const SEPARATOR = /[・/]/;

/** 〔 〕 の中身。無ければ全体 */
const senseInner = (sense?: string): string[] => {
  const inner = [...(sense ?? '').matchAll(/〔\s*(.+?)\s*〕/g)].map((m) => m[1]);
  return inner.length ? inner : [sense ?? ''];
};

/** 意味の比較キー（正規化済み）。(a) sense の断片と (b) senseNorm の言い方 */
export function senseKeys(w: Pick<SenseLike, 'sense' | 'senseNorm'>): string[] {
  const keys = new Set<string>();
  for (const s of senseInner(w.sense)) {
    const k = normalizeAnswer(s.normalize('NFKC').replace(PAREN, ''));
    if (k) keys.add(k);
  }
  for (const p of expandNorm(w.senseNorm)) {
    const k = normalizeAnswer(p);
    if (k) keys.add(k);
  }
  return [...keys];
}

/** 画面に出る意味（〔 〕 を外したもの）の比較キー。選択肢の表示が重ならないことの確認用 */
export function senseDisplayKey(w: Pick<SenseLike, 'sense'>): string {
  return normalizeAnswer(senseInner(w.sense).join(''));
}

/** 2つの意味が「同じ意味として紛れる」か */
export function isSameMeaning(
  a: Pick<SenseLike, 'qid' | 'sense' | 'senseNorm'>,
  b: Pick<SenseLike, 'qid' | 'sense' | 'senseNorm'>
): boolean {
  if (a.qid === b.qid) return true;
  const kb = senseKeys(b);
  return senseKeys(a).some((k) => kb.includes(k));
}

/**
 * 見出し語を語形に分解する。
 * "え～打消" → ["え"]、"きこゆ・きこえさす" → ["きこゆ", "きこえさす"]、"～あへず" → ["あへず"]、
 * "ゆめ・ゆめゆめ～打消・禁止" → ["ゆめ", "ゆめゆめ"]（「～」以降は注記）。
 * 品詞が形容詞なら「〜し」に「〜く」を、形容動詞なら「〜なり」に語幹を足す。
 */
export function lemmaForms(lemma: string, pos?: string): string[] {
  let s = lemma.normalize('NFKC').replace(PAREN, '').trim().replace(/^[~～]/, '');
  const tilde = s.search(/[~～]/);
  if (tilde >= 0) s = s.slice(0, tilde);
  const forms = s.split(SEPARATOR).map((x) => x.trim()).filter(Boolean);
  const out = new Set(forms);
  for (const f of forms) {
    if (pos?.includes('形容動詞')) {
      if (f.endsWith('なり') && f.length >= 4) out.add(f.slice(0, -2));
    } else if (pos?.includes('形容詞')) {
      if (f.endsWith('し') && f.length >= 3) out.add(f.slice(0, -1) + 'く');
    }
  }
  return [...out];
}

// lemmaForms の結果の控え（鍵は 品詞＋見出し語）。同じ語かどうかを全見出し語に対して調べる所（headwordSenses）で使う
const formsCache = new Map<string, string[]>();
const formsOf = (lemma: string, pos?: string): string[] => {
  const key = `${pos ?? ''}\u0000${lemma}`;
  let forms = formsCache.get(key);
  if (!forms) formsCache.set(key, (forms = lemmaForms(lemma, pos)));
  return forms;
};

/** 2つの見出し語が同じ語（同一か表記ちがい）か */
export function isSameLemma(a: Pick<SenseLike, 'lemma' | 'pos'>, b: Pick<SenseLike, 'lemma' | 'pos'>): boolean {
  if (a.lemma === b.lemma) return true;
  const fb = formsOf(b.lemma, b.pos);
  return formsOf(a.lemma, a.pos).some((f) => fb.includes(f));
}

/**
 * 現代語の罠の文字列が、正解の意味と同じになってしまうか。
 * 「よい」⇔ 罠「よい」のような一致のほか、「〜ている」⇔ 罠「いる（存在する）」のように
 * 片方がもう片方を含む（2文字以上）場合も同じとみなす（安全側。罠は入れずにランダム枠で埋める）。
 */
export function trapOverlapsSense(trap: string, w: Pick<SenseLike, 'sense' | 'senseNorm'>): boolean {
  const keys = senseKeys(w);
  const trapKeys = trap
    .normalize('NFKC')
    .replace(PAREN, '')
    .split(SEPARATOR)
    .map((x) => normalizeAnswer(x))
    .filter(Boolean);
  return trapKeys.some((t) =>
    keys.some((k) => t === k || (t.length >= 2 && k.length >= 2 && (t.includes(k) || k.includes(t))))
  );
}

/** 見出し語 → その語の意味一覧 */
export function indexByLemma<T extends SenseLike>(words: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const w of words) {
    const list = m.get(w.lemma);
    if (list) list.push(w);
    else m.set(w.lemma, [w]);
  }
  return m;
}

// headwordSenses の控え。byLemma（単語データから1度作った索引）ごとに、語 → その語の意味と比較キー。
// 索引と単語データの行は作ったあと書き換えない前提
type HeadwordEntry = { row: SenseLike; keys: string[] };
const headwordCache = new WeakMap<object, Map<string, HeadwordEntry[]>>();
function headwordEntries<T extends SenseLike>(w: Pick<SenseLike, 'lemma' | 'pos'>, byLemma: Map<string, T[]>): HeadwordEntry[] {
  let perWord = headwordCache.get(byLemma);
  if (!perWord) headwordCache.set(byLemma, (perWord = new Map()));
  const key = `${w.pos ?? ''}\u0000${w.lemma}`;
  let entries = perWord.get(key);
  if (!entries) {
    entries = [];
    for (const [lemma, rows] of byLemma) {
      if (lemma !== w.lemma && !rows.some((r) => isSameLemma(r, w))) continue;
      for (const row of rows) entries.push({ row, keys: senseKeys(row) });
    }
    perWord.set(key, entries);
  }
  return entries;
}

/**
 * その語の意味の一覧（渡した意味そのものも含む）。
 * 同じ語の表記ちがいの見出し語（あいなし⇔あいなく、きこゆ⇔きこゆ・きこえさす など）の意味も含める。
 */
export function headwordSenses<T extends SenseLike>(w: Pick<SenseLike, 'lemma' | 'pos'>, byLemma: Map<string, T[]>): T[] {
  return headwordEntries(w, byLemma).map((e) => e.row as T);
}

/**
 * 別の語から持ってきた候補 c が、正解の語の「ほかの意味」のどれかと同じ意味として紛れるなら、その意味を返す（2026-12-22）。
 * 例: ものす 67-3「来る」の問題に わたる 64-4「いらっしゃる」を出すと、ものす 67-6「いらっしゃる」と同じ言葉になり、
 *     正解が2つに見える。正解の意味とだけ比べていたときは、これを外せなかった。
 * 「意味が重なる組」の表（senseOverlap）で組になっている場合も同じ扱い（いまの表は同じ語の中の組だけ）。
 * c が正解の語（表記ちがいを含む）の意味のときは対象外で undefined。同じ語の別の意味を誤答に入れるかどうかは、ここでは決めない。
 */
export function siblingSenseClash<T extends SenseLike>(
  c: Pick<SenseLike, 'qid' | 'lemma' | 'sense' | 'senseNorm' | 'pos'>,
  correct: Pick<SenseLike, 'qid' | 'lemma' | 'pos'>,
  byLemma: Map<string, T[]>
): T | undefined {
  if (isSameLemma(c, correct)) return undefined;
  const kc = senseKeys(c);
  const hit = headwordEntries(correct, byLemma).find(
    (e) => e.row.qid !== correct.qid && (kc.some((k) => e.keys.includes(k)) || isOverlapPair(c.qid, e.row.qid))
  );
  return hit?.row as T | undefined;
}

/**
 * 現代語の罠の文字列が、正解の語の意味のどれか（正解の意味・同じ語のほかの意味）と同じになってしまうか（2026-12-22）。
 * 例: つれなし 89-1「平然としている」の罠「冷淡だ・よそよそしい」は、つれなし 89-2「冷淡だ」と同じ言葉。
 *     罠として出すと、その語の本当の意味を「現代語の罠」として×にすることになる。
 * 比べ方は trapOverlapsSense と同じ（一致か、2文字以上の包含）。
 */
export function trapOverlapsHeadword<T extends SenseLike>(
  trap: string,
  correct: Pick<SenseLike, 'lemma' | 'pos' | 'sense' | 'senseNorm'>,
  byLemma: Map<string, T[]>
): boolean {
  return trapOverlapsSense(trap, correct) || headwordSenses(correct, byLemma).some((s) => trapOverlapsSense(trap, s));
}

/**
 * 候補 c を誤答に使ってよいか。
 *   意味が選択肢のとき: 正解と同じ意味でない・正解の表記ちがいの語でない・
 *                      別の語の意味なら、正解の語のほかの意味とも同じ意味でない（siblingSenseClash）・
 *                      既に選んだ誤答と同じ意味でなく表示も重ならない
 *   見出し語が選択肢のとき: 正解と同じ語（表記ちがい含む）でない・
 *                      正解と同じ意味の qid を持つ語でない（例文に当てはまるか機械では決められないので安全側）・
 *                      既に選んだ誤答と同じ語でない
 */
export function canUseAsDistractor<T extends SenseLike>(
  c: T,
  correct: T,
  picked: T[],
  mode: ChoiceMode,
  byLemma: Map<string, T[]>
): boolean {
  if (c.qid === correct.qid) return false;
  if (mode === 'lemma') {
    if (isSameLemma(c, correct)) return false;
    if ((byLemma.get(c.lemma) ?? []).some((w) => isSameMeaning(w, correct))) return false;
    return !picked.some((p) => isSameLemma(c, p));
  }
  if (isSameMeaning(c, correct)) return false;
  // 意味が重なる組（senseOverlap の表）は、正解と並べない・誤答どうしでも一方だけ（2026-11-05）
  if (isOverlapPair(c.qid, correct.qid)) return false;
  if (c.lemma !== correct.lemma && isSameLemma(c, correct)) return false;
  // 別の語の意味は、正解の語のほかの意味とも照らす（同じ語の別の意味そのものは、今までどおりここでは外さない）
  if (c.lemma !== correct.lemma && siblingSenseClash(c, correct, byLemma)) return false;
  const display = senseDisplayKey(c);
  if (display === senseDisplayKey(correct)) return false;
  return !picked.some((p) => isSameMeaning(c, p) || isOverlapPair(c.qid, p.qid) || senseDisplayKey(p) === display);
}

type FallbackQuizType = 'word-meaning' | 'word-reverse' | 'sentence-meaning' | 'blank-fill';

/**
 * API が使えないときの選択肢（src/App.tsx のフォールバック）。
 * 前後10単語（group番号±10）から選び、足りなければ全単語から試行上限つきで補う。
 * 例文つき（sentence-meaning）は同じ語の別の意味を先に最大2つ入れる。
 * 戻り値は正解を含めてシャッフル済み。誤答が3つ集まらないこともある（呼び出し側は長さで判断する）。
 */
export function buildFallbackOptions<T extends SenseLike & { group: number }>(
  correct: T,
  allWords: T[],
  qType: FallbackQuizType,
  rng: () => number = Math.random,
  byLemma: Map<string, T[]> = indexByLemma(allWords)
): T[] {
  const mode: ChoiceMode = qType === 'word-reverse' || qType === 'blank-fill' ? 'lemma' : 'sense';
  const incorrect: T[] = [];
  const usable = (w: T | undefined): w is T =>
    !!w && !!w.lemma && !!w.sense && canUseAsDistractor(w, correct, incorrect, mode, byLemma);

  const others = allWords.filter((w) => w.qid !== correct.qid);
  // 前後10単語を先に、足りなければ残りの全単語から（API の buildChoices と同じ順）
  const ordered = nearbyFirst(others, correct.group, rng);

  if (qType === 'sentence-meaning') {
    for (const m of ordered) {
      if (incorrect.length >= 2) break;
      if (m.lemma === correct.lemma && usable(m)) incorrect.push(m);
    }
    for (const w of ordered) {
      if (incorrect.length >= 3) break;
      if (w.lemma !== correct.lemma && usable(w)) incorrect.push(w);
    }
  } else {
    for (const w of ordered) {
      if (incorrect.length >= 3) break;
      if (usable(w)) incorrect.push(w);
    }
  }

  return shuffle([correct, ...incorrect], rng);
}

/**
 * ○×（true-false）の「誤りの意味」を選ぶ。
 * 半々で、同じ見出し語の別の意味（正しい意味と紛れるものを除く）か、別の見出し語の意味
 * （表記ちがいの語と、正しい意味と紛れるものを除く）。同じ語に候補が無ければ別の語から選ぶ。
 * 試行上限内で見つからなければ null。
 */
export function pickTrueFalseWrongMeaning<T extends SenseLike>(
  target: T,
  groupMeanings: T[],
  allWords: T[],
  rng: () => number = Math.random,
  maxAttempts = 50
): T | null {
  const sameGroup = groupMeanings.filter(
    (m) => m.qid !== target.qid && !isSameMeaning(m, target) && !isOverlapPair(m.qid, target.qid)
  );
  if (rng() < 0.5 && sameGroup.length > 0) {
    return sameGroup[Math.floor(rng() * sameGroup.length)];
  }
  for (let attempts = 0; attempts < maxAttempts; attempts++) {
    const c = allWords[Math.floor(rng() * allWords.length)];
    if (!c || !c.lemma || !c.sense) continue;
    if (c.lemma !== target.lemma && !isSameLemma(c, target) && !isSameMeaning(c, target)) return c;
  }
  return null;
}

/**
 * 例文の訳の穴（〔 〕の中身）と同じ言葉で表示される誤答を、例文の訳に合わせて入れ替える（2026-11-04）。
 * 例: さぶらふ 166-2「あります」の例文「浪の下にも都のさぶらふぞ」の訳は「都が〔ございます〕よ」。
 *     166-3 の表示「ございます」を誤答に出すと、訳どおりに選んだ生徒が×になる（正解が2つ）。
 * 選択肢が「意味」の形式（word-meaning / sentence-meaning）だけで使う。
 */
export function translationBlankKeys(translation?: string): string[] {
  const inner = [...(translation ?? '').matchAll(/〔\s*(.+?)\s*〕/g)].map((m) => m[1]);
  const keys = new Set<string>();
  for (const s of inner) {
    const k = normalizeAnswer(s.normalize('NFKC').replace(PAREN, ''));
    if (k) keys.add(k);
  }
  const joined = normalizeAnswer(inner.join(''));
  if (joined) keys.add(joined);
  return [...keys];
}

/** 誤答 c の表示が、例文の訳の穴の言葉と同じか */
export function clashesWithTranslation(c: Pick<SenseLike, 'sense'>, translation?: string): boolean {
  const keys = translationBlankKeys(translation);
  if (keys.length === 0) return false;
  const display = senseDisplayKey(c);
  const bare = normalizeAnswer(senseInner(c.sense).join('').normalize('NFKC').replace(PAREN, ''));
  return keys.includes(display) || (!!bare && keys.includes(bare));
}

/**
 * 選択肢から「訳の穴と同じ言葉の誤答」を外し、代わりを replacements から足す（足りなければそのまま短くなる）。
 * 正解は動かさない。並び順は元の位置を保ち、外した位置に代わりを入れる。
 */
export function repairTranslationClashes<T extends SenseLike>(
  options: T[],
  correct: T,
  translation: string | undefined,
  replacements: T[]
): T[] {
  return repairDistractors(options, correct, (o) => clashesWithTranslation(o, translation), replacements);
}

/**
 * 誤答のうち isBad に当たるものを外し、代わりを replacements から足す（足りなければそのまま短くなる）。
 * 正解は動かさない。並び順は元の位置を保ち、外した位置に代わりを入れる。
 * 例文ごとの「誤答に出さない意味」（lib/exampleContext の avoid）にも使う。
 */
export function repairDistractors<T extends SenseLike>(
  options: T[],
  correct: T,
  isBad: (o: T) => boolean,
  replacements: T[]
): T[] {
  const bad = (o: T) => o.qid !== correct.qid && isBad(o);
  if (!options.some(bad)) return options;
  const used = new Set(options.map((o) => o.qid));
  const shown = new Set(options.filter((o) => !bad(o)).map((o) => senseDisplayKey(o)));
  const pool = replacements.filter(
    (r) => !used.has(r.qid) && !bad(r) && !isSameMeaning(r, correct) && !shown.has(senseDisplayKey(r))
  );
  const out: T[] = [];
  for (const o of options) {
    if (!bad(o)) {
      out.push(o);
      continue;
    }
    const r = pool.shift();
    if (r) {
      out.push(r);
      shown.add(senseDisplayKey(r));
    }
  }
  return out;
}
