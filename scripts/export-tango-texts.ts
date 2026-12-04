/**
 * export-tango-texts.ts — 教材（texts-v3）ごとに「本文に出てくる単語帳の語」を書き出す（読み取り専用の ETL。DB・ネットには接続しない）。
 * 古典小テスト作成ツール（koten-quiz-tool）の「教材から語を選ぶ」が使う。
 *
 * ① 判定は読解画面の単語カード（src/components/kobun/WordCard.tsx・useWordCard.tsx）と同じ関数をそのまま呼ぶ：
 *   見出し         = resolveVocabKey(語, 基本形, 品詞, 活用の種類・敬語)   … 別名表・同形の別語よけ（src/lib/vocabAlias.ts）
 *   単語帳の意味   = getQuizQidsForLemma(見出し, 品詞)                      … src/lib/vocabLookup.ts
 *   この箇所の意味 = cardSenses(見出し, 既定の群, 教材の意味ラベル → 理由データの意味)  … src/lib/kobun/wordCardSenses.ts
 *   理由データが「単語帳の意味…とは別に」で始まり、単語帳の意味に当たらない箇所は off:true を付けて残す
 *   （カードも見出しにはつなげ、「単語帳の「◯◯」を見る（この箇所とは別の意味）」と出す）。
 *   助動詞・助詞・記号は単語にしない（useWordCard と同じ）。
 *
 * ② 見出しに「～」のつく語（え～打消・な～そ・さらに～打消・つゆ～打消・よも～じ・をさをさ～打消・おほかた～打消 など）の補い（rule:'tilde'）：
 *   単語カードは、これらの見出しにはつなげない（別名表が「～」のつく見出しを外している。え・さらに・つゆ・おほかた は補充の見出し No.339・343・348・340 につながる）。
 *   紙の単語テストは No.1〜330 だけを使うので、ここで足す。条件は機械で決まるものだけ：
 *     品詞が「副詞」のトークンで、字（または基本形）が見出しの「～」の前の語（・の併記はそれぞれ）と同じ。
 *     ①でそのトークンが同じ見出しにつながっていれば足さない（二重にしない）。
 *     ①でそのトークンが補充の見出しの意味に結ばれていて、その意味の文に「ない」が無いとき（さらに＝ますます・あらためて／おほかた＝だいたい など）は足さない。
 *     ①でそのトークンに off（単語帳の意味とは別）が付いているときも足さない。
 *   意味は結ばない（qid は null）。後ろに打消・禁止があるかは見ていないので、本文の切り出し（snip）で先生が確かめる。
 *   「～あへず」（～の前に語が無い）は対象外。
 *
 * ここで新しい文は作らない。snip は本文（originalText）の前後を切り出しただけ（記号ごと 1 トークンになっている語は、【 】を語だけに寄せる）。
 *
 * 入力: public/texts-v3/index.json（教材の並び）・public/texts-v3/<id>.json・public/analysis/<id>.json（あれば）・src/data/kobunQ.v2.slim.json
 * 出力: 既定 ../koten-quiz-tool/data-src/tango-texts.json（--out で変更）
 *   {tool:'kobun-tan-tango-texts', version:1, made, texts:[{id, source, title, genre, sentences, off,
 *      words:[{no, lemma, n, occ:[{sid, tid, text, qid, snip, off?, rule?}]}]}], tilde, stats}
 *   no   = 単語帳の番号（qid の「-」の前）。意味ラベルが同じ見出しの別の群にだけ当たるときはその群（下二段の「たまふ」など。カードと同じ）
 *   qid  = この箇所の意味に当たる単語帳の意味（決まらなければ null）
 *   off  = この箇所の意味が単語帳の意味とは別（教材の off はその箇所の数。箇所の off:true はその印。qid は null）
 *   rule = 'tilde'（②で足した箇所。qid は null、off は付かない）。無ければ①
 *   tilde = ②で使った表（～の前の語 → 見出しの番号と見出し）
 *
 * 使い方: node_modules/.bin/tsx scripts/export-tango-texts.ts [--out パス] [--made YYYY-MM-DD]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveVocabKey } from '../src/lib/vocabAlias';
import { getQuizQidsForLemma } from '../src/lib/vocabLookup';
import { cardSenses } from '../src/lib/kobun/wordCardSenses';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const jstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const OUT = opt('--out', join(root, '..', 'koten-quiz-tool', 'data-src', 'tango-texts.json'));
const MADE = opt('--made', jstToday());
const MARGIN = 12; // snip に入れる前後の字数
const PUNCT = /[、。「」『』（）\s]/; // 【 】の端から外す記号

const readJson = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'));
type Index = { id: string; title: string; source?: string; genre?: string };
const index: Index[] = readJson('public/texts-v3/index.json');

// ② の表：見出しに「～」のつく語 → ～の前の語（・の併記はそれぞれ）。同じ語が 2 つの見出しに当たるときは止まる
type QEntry = { qid: string; lemma: string; group?: number; senseNorm?: string; sense?: string };
const kobunQ: QEntry[] = readJson('src/data/kobunQ.v2.slim.json');
const senseText = new Map(kobunQ.map((q) => [q.qid, q.senseNorm ?? q.sense ?? '']));
const TILDE = new Map<string, { no: number; lemma: string }>();
for (const q of kobunQ) {
  const i = q.lemma.search(/[～〜]/);
  if (i <= 0 || typeof q.group !== 'number') continue;
  for (const h of q.lemma.slice(0, i).split('・')) {
    if (!h) continue;
    const cur = TILDE.get(h);
    if (cur && cur.no !== q.group) { console.error(`「～」の前の語「${h}」が 2 つの見出しに当たります: No.${cur.no}・No.${q.group}`); process.exit(1); }
    TILDE.set(h, { no: q.group, lemma: q.lemma });
  }
}

type Occ = { sid: string; tid: string; text: string; qid: string | null; snip: string; off?: true; rule?: 'tilde' };
type Word = { no: number; lemma: string; n: number; occ: Occ[] };
const stats = { texts: 0, tokens: 0, linked: 0, bound: 0, off: 0, noQuiz: 0, tilde: 0, tildeSkipped: 0 };
const texts: any[] = [];

for (const ix of index) {
  const tp = `public/texts-v3/${ix.id}.json`;
  if (!existsSync(join(root, tp))) { console.error(`本文のファイルがありません: ${tp}`); process.exit(1); }
  const doc = readJson(tp);
  const an: Record<string, any> = {};
  const ap = `public/analysis/${ix.id}.json`;
  if (existsSync(join(root, ap))) for (const a of readJson(ap).tokenAnalyses ?? []) an[a.tokenId] = a;

  const words = new Map<number, Word>();
  let off = 0;
  const add = (no: number, lemma: string, occ: Occ) => {
    let w = words.get(no);
    if (!w) { w = { no, lemma, n: 0, occ: [] }; words.set(no, w); }
    w.n++;
    w.occ.push(occ);
  };
  for (const s of doc.sentences ?? []) {
    const original: string = s.originalText ?? '';
    for (const t of s.tokens ?? []) {
      stats.tokens++;
      const g = t.grammarTag ?? {};
      const pos: string = g.pos ?? '';
      if (pos === '助動詞' || /助詞$/.test(pos) || pos === '記号') continue;

      // 本文の切り出し（【 】がその語）
      let st: number | undefined = t.start, en: number | undefined = t.end;
      if (typeof st === 'number' && typeof en === 'number') {
        // 記号ごと 1 トークンになっている語（「、なほ」「やう、」など）は、【 】を語だけに寄せる（本文の字は変えない）
        let a = st, b = en;
        while (a < b && PUNCT.test(original[a])) a++;
        while (b > a && PUNCT.test(original[b - 1])) b--;
        if (a < b) { st = a; en = b; }
      }
      const snip = typeof st === 'number' && typeof en === 'number'
        ? (st - MARGIN > 0 ? '…' : '') + original.slice(Math.max(0, st - MARGIN), st) + '【' + original.slice(st, en) + '】' +
          original.slice(en, en + MARGIN) + (en + MARGIN < original.length ? '…' : '')
        : '【' + t.text + '】';

      // ① 単語カードと同じ判定
      let cardNo: number | undefined, cardQid: string | null = null, cardOff = false;
      const key = resolveVocabKey(t.text, g.baseForm, pos, g);
      const qids = key ? getQuizQidsForLemma(key, pos) : [];
      if (key && !qids.length) stats.noQuiz++; // 解説だけあって単語帳（クイズ）に無い見出し
      if (key && qids.length) {
        const g0 = Number(qids[0].split('-')[0]);
        const defaultGroup = Number.isFinite(g0) ? g0 : undefined;
        const decider = an[t.id]?.decider;
        // この箇所の意味：教材の意味ラベル → 理由データの意味（敬語の類別だけのラベルは理由データを先に）。WordCard と同じ式
        const meaning: string | undefined =
          (g.meaning && !/^(尊敬語|謙譲語|丁寧語)$/.test(g.meaning) ? g.meaning : undefined) ?? decider?.meaning ?? g.meaning;
        const { group, senses, curIdx } = cardSenses(key, defaultGroup, meaning);
        cardOff = !!decider?.summary && /^単語帳の意味/.test(decider.summary) && curIdx < 0; // WordCard の offList と同じ式
        cardNo = group ?? defaultGroup;
        if (cardNo !== undefined) {
          cardQid = curIdx >= 0 ? senses[curIdx].qid : null;
          add(cardNo, key, { sid: s.id, tid: t.id, text: t.text, qid: cardQid, snip, ...(cardOff ? { off: true as const } : {}) });
          stats.linked++;
          if (cardQid) stats.bound++;
          if (cardOff) { off++; stats.off++; }
        }
      }

      // ② 見出しに「～」のつく語の補い（副詞のトークンで、字が ～ の前の語と同じ）
      if (pos === '副詞') {
        const td = TILDE.get(t.text) ?? (g.baseForm ? TILDE.get(g.baseForm) : undefined);
        if (td && td.no !== cardNo) {
          // 足さない：補充の見出しの、打消と呼応しない意味に結ばれている／教材の理由データが「単語帳の意味とは別」としている
          if ((cardQid && !(senseText.get(cardQid) ?? '').includes('ない')) || cardOff) stats.tildeSkipped++;
          else { add(td.no, td.lemma, { sid: s.id, tid: t.id, text: t.text, qid: null, snip, rule: 'tilde' }); stats.tilde++; }
        }
      }
    }
  }
  stats.texts++;
  texts.push({
    id: ix.id, source: ix.source ?? doc.source ?? '', title: ix.title ?? doc.title ?? '', genre: ix.genre ?? doc.genre ?? '',
    sentences: (doc.sentences ?? []).length, off,
    words: [...words.values()].sort((a, b) => a.no - b.no),
  });
}

const tilde = Object.fromEntries([...TILDE.entries()].map(([h, v]) => [h, v]));
const out = { tool: 'kobun-tan-tango-texts', version: 1, made: MADE, texts, tilde, stats };
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n', 'utf8');
console.log(`wrote ${OUT}`);
console.log(JSON.stringify(stats));
console.log('tilde: ' + [...TILDE.entries()].map(([h, v]) => `${h}→${v.no}`).join(' '));
