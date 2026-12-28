import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * 例文のデータに、画面へ出してはいけないものが残っていないかを確かめる。
 *   corpus-examples.json   … 単語クイズの実戦例文
 *   examples.json          … 検索ページの例文
 *   examples-by-lemma.json … 注の窓の例文（中身は examples.json と同じ）
 */
type Row = { lemma: string; meaning_idx: number; meaning: string; sentence: string; source_work: string | null; context: string | null };
const read = <T>(file: string): T =>
  JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../public', file), 'utf8')) as T;
const corpus = read<Record<string, { jp: string; translation: string }[]>>('corpus-examples.json');
const list = read<Row[]>('examples.json');
const byLemma = read<Record<string, Row[]>>('examples-by-lemma.json');

const plain = (s: string) => s.replace(/（[^（）]*）$/, '').replace(/[\s　、。，．「」『』]/g, '');
const repeated = (keys: string[]) => keys.filter((k, i) => keys.indexOf(k) !== i);
/** データを作るときに使う記号。画面にはそのまま文字で出てしまう */
const WORKING_MARK = /★|\*\*|→[❶-❿]$|→※|未照合/u;

describe('例文のデータ', () => {
  it('クイズの実戦例文は、1つの意味に同じ文が2回出ない', () => {
    const bad = Object.entries(corpus).flatMap(([qid, rows]) => repeated(rows.map((r) => plain(r.jp))).map((s) => `${qid} ${s}`));
    expect(bad).toEqual([]);
  });

  it('一覧は、1つの見出し語に同じ文が2回出ない', () => {
    expect(repeated(list.map((e) => `${e.lemma} ${plain(e.sentence)}`))).toEqual([]);
  });

  it('文・訳・出典に、作業用の記号が残っていない', () => {
    const bad = [
      ...Object.entries(corpus).flatMap(([qid, rows]) => rows.filter((r) => WORKING_MARK.test(r.jp) || WORKING_MARK.test(r.translation)).map((r) => `${qid} ${r.jp}`)),
      ...list.filter((e) => [e.sentence, e.context, e.source_work].some((t) => WORKING_MARK.test(t ?? ''))).map((e) => `${e.lemma} ${e.sentence}`),
    ];
    expect(bad).toEqual([]);
  });

  it('見出し語に、作業用の名前（〜_全語）が無い', () => {
    expect([...new Set(list.map((e) => e.lemma))].filter((l) => l.includes('_'))).toEqual([]);
  });

  it('検索ページの一覧と注の窓の一覧は、中身が同じ', () => {
    const key = (e: Row) => JSON.stringify([e.lemma, e.meaning_idx, e.meaning, e.sentence, e.source_work, e.context]);
    expect(Object.values(byLemma).flat().map(key).sort()).toEqual(list.map(key).sort());
    expect(Object.entries(byLemma).filter(([l, rows]) => rows.length === 0 || rows.some((e) => e.lemma !== l))).toEqual([]);
  });
});
