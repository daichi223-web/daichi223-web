import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { exampleContextKey, lookupExampleContext, normExampleText, reibunLengthClass } from '../lib/exampleContext';
import { cueSpansOf, resolveTargetSpans } from '../lib/targetMark';
import type { Word } from '../types';
import { repairDistractors } from '../lib/senseEquivalence';
import slim from '../data/kobunQ.v2.slim.json';

describe('例文の照合キー', () => {
  it('空白と末尾の（出典）を外す', () => {
    expect(normExampleText('雨など降るも をかし。（枕草子）')).toBe('雨など降るもをかし。');
    expect(normExampleText('浪の下にも都のさぶらふぞ。(平家物語)')).toBe('浪の下にも都のさぶらふぞ。');
  });

  it('lookup は qid と例文の両方が合うときだけ返す', () => {
    const map = { [exampleContextKey('15-2', 'A（徒然草）')]: { avoid: ['15-1'] } };
    expect(lookupExampleContext(map, '15-2', 'A（徒然草）')?.avoid).toEqual(['15-1']);
    expect(lookupExampleContext(map, '15-1', 'A（徒然草）')).toBeUndefined();
    expect(lookupExampleContext(map, '15-2', undefined)).toBeUndefined();
  });

  it('生成スクリプトのキーと同じ作り方である', () => {
    // スクリプトは実行すると書き出すので import しない。関数の本体を文字列で突き合わせる
    const src = fs.readFileSync(path.resolve(__dirname, '../../scripts/build-example-context.mjs'), 'utf8');
    expect(src).toContain(".replace(/\\s+/g, '')");
    expect(src).toContain(".replace(/[（(][^（）()]*[）)]$/, '')");
  });
});

describe('誤答に出さない意味の入れ替え', () => {
  const correct = { qid: '15-2', lemma: 'をかし', sense: '〔 おもしろく 〕' };
  const near = { qid: '15-1', lemma: 'をかし', sense: '〔 趣がある 〕' };
  const a = { qid: '1-1', lemma: 'おどろく', sense: '〔 目を覚まし 〕' };
  const b = { qid: '2-1', lemma: 'ののしる', sense: '〔 大騒ぎする 〕' };
  const spare = { qid: '3-1', lemma: 'ねんず', sense: '〔 我慢する 〕' };

  it('avoid の意味を外し、同じ位置に代わりを入れる', () => {
    const out = repairDistractors([a, near, correct, b], correct, (o) => o.qid === '15-1', [near, spare]);
    expect(out.map((o) => o.qid)).toEqual(['1-1', '3-1', '15-2', '2-1']);
  });
});

describe('public/example-context.json（生成物）', () => {
  const p = path.resolve(__dirname, '../../public/example-context.json');
  const exists = fs.existsSync(p);
  const corpus = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../public/corpus-examples.json'), 'utf8')
  ) as Record<string, { jp: string }[]>;
  it.runIf(exists)('すべてのキーが単語データの qid と、基本例文か実戦例文に当たる', () => {
    const map = JSON.parse(fs.readFileSync(p, 'utf8')) as Record<string, { avoid?: string[]; also?: string[] }>;
    const byQid = new Map((slim as Array<{ qid: string; examples?: { jp: string }[] }>).map((w) => [String(w.qid), w]));
    for (const key of Object.keys(map)) {
      const [qid, jp] = key.split('|');
      const w = byQid.get(qid);
      expect(w, key).toBeTruthy();
      const examples = [...(w!.examples ?? []), ...(corpus[qid] ?? [])];
      expect(examples.some((e) => normExampleText(e.jp) === jp), key).toBe(true);
      const { avoid = [], also = [] } = map[key];
      for (const q of [...avoid, ...also]) expect(byQid.has(q), `${key} ${q}`).toBe(true);
      expect(also.filter((q) => avoid.includes(q)), key).toEqual([]);
    }
  });

  it.runIf(exists)('意味を決める手がかり（cue）は、例文に一字一句あり、問われている語に重ならない', () => {
    const map = JSON.parse(fs.readFileSync(p, 'utf8')) as Record<string, { cue?: string[] }>;
    let checked = 0;
    for (const w of slim as unknown as Word[]) {
      for (const { jp, mark } of [...w.examples, ...((corpus[w.qid] ?? []) as Word['examples'])]) {
        const cue = lookupExampleContext(map, w.qid, jp)?.cue;
        if (!cue) continue;
        checked++;
        expect(cueSpansOf(jp, cue, resolveTargetSpans(jp, w, mark).spans), `${w.qid} ${jp}`).toHaveLength(cue.length);
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it.runIf(exists)('基本例文と実戦例文に同じ文（句読点・かぎの違いだけ）があれば、設定も同じ', () => {
    const map = JSON.parse(fs.readFileSync(p, 'utf8')) as Record<string, unknown>;
    const sentenceOnly = (jp: string) => normExampleText(jp).replace(/[\p{P}\p{S}\s]/gu, '');
    const bad: string[] = [];
    let same = 0;
    for (const w of slim as Array<{ qid: string; examples?: { jp: string }[] }>) {
      const seen = new Map<string, unknown>();
      for (const { jp } of [...(w.examples ?? []), ...(corpus[String(w.qid)] ?? [])]) {
        const key = sentenceOnly(jp);
        const ctx = lookupExampleContext(map as Parameters<typeof lookupExampleContext>[0], String(w.qid), jp);
        if (seen.has(key)) {
          same++;
          if (JSON.stringify(seen.get(key)) !== JSON.stringify(ctx)) bad.push(`${w.qid} ${jp}`);
        }
        seen.set(key, ctx);
      }
    }
    expect(bad).toEqual([]);
    expect(same).toBeGreaterThan(100);
  });
});

describe('長い例文の字の大きさの段', () => {
  it('60字・75字を境に段を下げ、添えた前後の本文も数える', () => {
    expect(reibunLengthClass(undefined)).toBe('');
    expect(reibunLengthClass('あ'.repeat(59))).toBe('');
    expect(reibunLengthClass('あ'.repeat(74))).toBe('is-long');
    expect(reibunLengthClass('あ'.repeat(60))).toBe('is-long');
    expect(reibunLengthClass('あ'.repeat(75))).toBe('is-xlong');
    expect(reibunLengthClass('あ'.repeat(30), { before: 'い'.repeat(30) })).toBe('is-long');
  });
});
