#!/usr/bin/env node
/**
 * 例文ごとの手当て（誤答に出さない意味・前後の本文・補足）を検査して public/example-context.json を作る。
 *   入力: data/enrich/example-context.jsonl（1例文1行。正本。基本例文と、実戦例文 public/corpus-examples.json の文に付けられる）
 *     {"qid","jp","avoid":[qid],"also":[qid],"before","after","contextSource","note","noteBasis","reason"}
 *         data/enrich/example-cues.jsonl（1例文1行。正本。答え合わせで色を付ける、意味を決める手がかりの語句）
 *     {"qid","jp","cue":[例文のとおりの文字],"reason"}　手がかりが文に無い例文は cue を [] にして reason に理由を書く
 *   出力: public/example-context.json（キー = qid|例文の照合キー。手で編集しない）
 *
 * 検査（1つでも NG なら書き出さずに終了コード1）
 *   - qid が単語データ（src/data/kobunQ.v2.slim.json）にあり、jp がその qid の基本例文か実戦例文のどれかと同じ文である
 *   - 1つの文に1行だけ。基本例文と実戦例文に同じ文（句読点・かぎの違いだけ）があれば、1行の設定がその両方に付く
 *   - avoid（4択の誤答に出さない）と also（記述で書いたら不正解に決めない）の qid が存在し、正解と同じ見出し語である（別の語なら警告）。両方には入れない
 *   - before / after は contextSource（vault（00-inbox・90_作業中を除く）か public/texts-v3 のファイル）に一字一句ある
 *     （ユーザー方針 2026-11-05: 前後の本文は vault と教材本文からだけ取る）
 *   - note は40字以内で、正解の選択肢の言葉を含まない
 *   - cue は例文に一字一句あり、1か所だけに当たり、問われている語（mark）とも、ほかの cue とも重ならない
 * 照合キーの作り方は src/lib/exampleContext.ts の normExampleText と同じ（src/tests/exampleContext.test.ts で突き合わせ）。
 *
 * 使い方: node scripts/build-example-context.mjs [--check]   （--check は書き出さずに検査だけ）
 * 実戦例文を作り直したとき（build-corpus-examples.py）は、そのあとにこれも回す。
 * vault は kobun-tan の隣の kokugo-vault を読む。別の場所にあるときは、環境変数 KOKUGO_VAULT で渡す。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SRC = path.join(ROOT, 'data', 'enrich', 'example-context.jsonl');
const CUES = path.join(ROOT, 'data', 'enrich', 'example-cues.jsonl');
const OUT = path.join(ROOT, 'public', 'example-context.json');
const SLIM = path.join(ROOT, 'src', 'data', 'kobunQ.v2.slim.json');
const CORPUS = path.join(ROOT, 'public', 'corpus-examples.json');
const VAULT = process.env.KOKUGO_VAULT ? path.resolve(process.env.KOKUGO_VAULT) : path.resolve(ROOT, '..', 'kokugo-vault');
// vault の中でも AI 生成の下書き（00-inbox）と作業中（90_作業中）は根拠にしない
const VAULT_EXCLUDED = ['00-inbox', '90_作業中'].map((d) => path.join(VAULT, d) + path.sep);
const TEXTS_V3 = path.join(ROOT, 'public', 'texts-v3');
const checkOnly = process.argv.includes('--check');

export const normExampleText = (jp) =>
  (jp ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/[（(][^（）()]*[）)]$/, '')
    .trim();
/** 句読点・かぎの違いを除いて比べる形。基本例文と実戦例文に同じ文が出ているときに、同じ設定を付けるため */
const sentenceOnly = (jp) => normExampleText(jp).replace(/[\p{P}\p{S}\s]/gu, '');
const squash = (t) => (t ?? '').normalize('NFKC').replace(/\s+/g, '');
const senseText = (s) => squash((s ?? '').replace(/[〔〕]/g, ''));

const slim = JSON.parse(fs.readFileSync(SLIM, 'utf8'));
const byQid = new Map(slim.map((w) => [String(w.qid), w]));
const corpus = fs.existsSync(CORPUS) ? JSON.parse(fs.readFileSync(CORPUS, 'utf8')) : {};
const examplesOf = (w) => [...(w.examples ?? []), ...(corpus[String(w.qid)] ?? [])];

const errors = [];
const warns = [];
const out = {};
const lines = fs.existsSync(SRC) ? fs.readFileSync(SRC, 'utf8').split(/\r?\n/) : [];
const sourceCache = new Map();

function readSource(p) {
  // contextSource には、vault を移す前の場所（F:/…/kokugo-vault/…）で書いた行がある。kokugo-vault/ より後ろだけを使う
  const inVaultPath = String(p).replace(/\\/g, '/').match(/(?:^|\/)kokugo-vault\/(.+)$/);
  const abs = inVaultPath ? path.join(VAULT, inVaultPath[1]) : path.resolve(ROOT, p);
  const inVault = abs.startsWith(VAULT + path.sep) && !VAULT_EXCLUDED.some((d) => abs.startsWith(d));
  const inTexts = abs.startsWith(TEXTS_V3 + path.sep);
  if (!inVault && !inTexts) return { error: `contextSource は vault（00-inbox・90_作業中を除く）か public/texts-v3 に限る: ${p}` };
  if (!fs.existsSync(abs)) return { error: `contextSource が無い: ${p}` };
  if (!sourceCache.has(abs)) sourceCache.set(abs, squash(fs.readFileSync(abs, 'utf8')));
  return { text: sourceCache.get(abs) };
}

lines.forEach((line, i) => {
  if (!line.trim()) return;
  const at = `L${i + 1}`;
  let r;
  try {
    r = JSON.parse(line);
  } catch {
    errors.push(`${at}: JSON が読めない`);
    return;
  }
  const w = byQid.get(String(r.qid));
  if (!w) return errors.push(`${at}: qid ${r.qid} が単語データに無い`);
  const same = examplesOf(w).filter((e) => sentenceOnly(e.jp) === sentenceOnly(r.jp));
  if (!same.length) return errors.push(`${at}: ${r.qid} の例文に「${r.jp}」が無い`);
  const entry = {};
  for (const f of ['avoid', 'also']) {
    if (!Array.isArray(r[f]) || !r[f].length) continue;
    for (const q of r[f]) {
      const a = byQid.get(String(q));
      if (!a) errors.push(`${at}: ${f} の qid ${q} が無い`);
      else if (a.lemma !== w.lemma) warns.push(`${at}: ${f} ${q}（${a.lemma}）は ${r.qid}（${w.lemma}）と別の語`);
      if (String(q) === String(r.qid)) errors.push(`${at}: ${f} に正解 ${q} 自身が入っている`);
      if (f === 'also' && (r.avoid ?? []).map(String).includes(String(q))) errors.push(`${at}: ${q} が avoid と also の両方に入っている`);
    }
    entry[f] = r[f].map(String);
  }
  for (const side of ['before', 'after']) {
    if (!r[side]) continue;
    if (!r.contextSource) {
      errors.push(`${at}: ${side} があるのに contextSource が無い`);
      continue;
    }
    const src = readSource(r.contextSource);
    if (src.error) {
      errors.push(`${at}: ${src.error}`);
      continue;
    }
    if (!src.text.includes(squash(r[side]))) {
      errors.push(`${at}: ${side}「${r[side]}」が ${r.contextSource} に一字一句ない`);
      continue;
    }
    entry[side] = r[side];
  }
  if (r.note) {
    const note = String(r.note);
    if ([...note].length > 40) errors.push(`${at}: note が40字を超える`);
    const answer = senseText(w.sense);
    if (answer && squash(note).includes(answer)) errors.push(`${at}: note に正解の言葉「${answer}」が入っている`);
    entry.note = note;
  }
  if (Object.keys(entry).length === 0) return;
  for (const k of new Set(same.map((e) => `${r.qid}|${normExampleText(e.jp)}`))) {
    if (out[k]) errors.push(`${at}: ${k} の設定が2行ある（同じ文は1行にまとめる）`);
    out[k] = entry;
  }
});

// 意味を決める手がかり（cue）。手当てのある例文には足し、無い例文には cue だけの設定を作る
let cueNone = 0;
const cueSeen = new Set();
(fs.existsSync(CUES) ? fs.readFileSync(CUES, 'utf8').split(/\r?\n/) : []).forEach((line, i) => {
  if (!line.trim()) return;
  const at = `cues L${i + 1}`;
  let r;
  try {
    r = JSON.parse(line);
  } catch {
    errors.push(`${at}: JSON が読めない`);
    return;
  }
  const w = byQid.get(String(r.qid));
  if (!w) return errors.push(`${at}: qid ${r.qid} が単語データに無い`);
  const same = examplesOf(w).filter((e) => sentenceOnly(e.jp) === sentenceOnly(r.jp));
  if (!same.length) return errors.push(`${at}: ${r.qid} の例文に「${r.jp}」が無い`);
  if (!Array.isArray(r.cue)) return errors.push(`${at}: cue が配列でない`);
  const seenKey = `${r.qid}|${sentenceOnly(r.jp)}`;
  if (cueSeen.has(seenKey)) errors.push(`${at}: 同じ例文の行が2つある`);
  cueSeen.add(seenKey);
  if (!r.cue.length) {
    if (!r.reason) errors.push(`${at}: cue が空なのに reason が無い`);
    cueNone++;
    return;
  }
  for (const e of same) {
    const taken = (e.mark ?? []).map(([s, l]) => [s, s + l]);
    for (const c of r.cue) {
      const s = c ? e.jp.indexOf(c) : -1;
      if (s < 0) errors.push(`${at}: 「${c}」が例文「${e.jp}」に無い`);
      else if (e.jp.indexOf(c, s + 1) >= 0) errors.push(`${at}: 「${c}」が例文「${e.jp}」に2か所ある（長くして1か所に決める）`);
      else if (taken.some(([a, b]) => s < b && a < s + c.length)) errors.push(`${at}: 「${c}」が問われている語か、ほかの cue に重なる（${e.jp}）`);
      else taken.push([s, s + c.length]);
    }
  }
  for (const k of new Set(same.map((e) => `${r.qid}|${normExampleText(e.jp)}`))) out[k] = { ...out[k], cue: r.cue };
});

for (const m of warns) console.warn('警告', m);
if (errors.length) {
  for (const m of errors) console.error('NG', m);
  console.error(`NG ${errors.length} 件。書き出していません。`);
  process.exit(1);
}
const counts = Object.values(out).reduce(
  (c, e) => ({
    avoid: c.avoid + (e.avoid ? 1 : 0),
    also: c.also + (e.also ? 1 : 0),
    context: c.context + (e.before || e.after ? 1 : 0),
    note: c.note + (e.note ? 1 : 0),
    cue: c.cue + (e.cue ? 1 : 0),
  }),
  { avoid: 0, also: 0, context: 0, note: 0, cue: 0 }
);
console.log(`OK ${Object.keys(out).length} 例文（誤答に出さない ${counts.avoid}・記述で不正解に決めない ${counts.also}・前後の本文 ${counts.context}・補足 ${counts.note}・手がかり ${counts.cue}／手がかりなし ${cueNone}）`);
if (!checkOnly) {
  fs.writeFileSync(OUT, JSON.stringify(out, null, 0) + '\n', 'utf8');
  console.log(`書き出し: ${path.relative(ROOT, OUT)}`);
}
