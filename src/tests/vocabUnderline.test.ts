// 教材の本文で、単語帳の下線が付く語の決まり（lookupVocabStatus）を、公開している全教材で確かめる
import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import texts from '@/data/textsV3Index.json';
import { lookupVocabStatus } from '@/lib/vocabLookup';

type Token = { text: string; grammarTag?: { baseForm?: string; pos?: string; conjugationType?: string | null; honorific?: string | null } };
const DIR = path.resolve(__dirname, '../../public/texts-v3');

it('助詞・助動詞には、単語帳の下線を付けない（「て」＝手、「なり」＝成る などの同じ形の語に当てない）', () => {
  const hit: string[] = [];
  let others = 0;
  for (const { id } of texts as { id: string }[]) {
    const t = JSON.parse(fs.readFileSync(path.join(DIR, `${id}.json`), 'utf8')) as { sentences: { tokens: Token[] }[] };
    for (const k of t.sentences.flatMap((s) => s.tokens)) {
      const pos = k.grammarTag?.pos ?? '';
      const s = lookupVocabStatus(k.text, k.grammarTag?.baseForm, k.grammarTag?.pos, k.grammarTag);
      if (!s.hasQuiz && !s.hasExplanation) continue;
      if (pos === '助動詞' || /助詞$/.test(pos)) hit.push(`${id} ${k.text}（${pos}）`);
      else others += 1;
    }
  }
  expect(hit.slice(0, 5)).toEqual([]);
  expect(others).toBeGreaterThan(5000); // ほかの品詞の下線まで消えていないこと
});
