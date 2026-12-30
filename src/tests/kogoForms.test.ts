import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

import {
  applyKogoSlot,
  blankSurface,
  copyKogoForm,
  kogoBlankPlan,
  kogoTypeOf,
  kogoTypeOfPos,
  parseKogoForm,
  KOGO_TYPE_CONFLICT,
} from '../lib/quiz/kogoForms';
import { buildWordQuiz, type QuizQuestion } from '../lib/quiz/wordQuiz';
import { buildChoices, type QRow } from '../lib/quiz/choices';
import { buildThread, optionLabel, withHeadword } from '../lib/quiz/chatThread';
import { trapsOf } from '../lib/quiz/modernTraps';
import { dataParser } from '../utils/dataParser';
import type { Word } from '../types';
import type { BlankEntry } from '../lib/blanksLoader';

const root = path.resolve(__dirname, '../..');
const blanks = JSON.parse(fs.readFileSync(path.join(root, 'public/kobun-blanks.json'), 'utf8')) as Record<string, BlankEntry[]>;

const seeded = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let allWords: Word[] = [];
beforeAll(async () => {
  await dataParser.loadData();
  allWords = dataParser.getAllWords();
});

/** 空欄の例文1つだけで1問作る（例文を決め打ち） */
function oneBlankQuestion(w: Word, b: BlankEntry, seed: number): QuizQuestion {
  const r = buildWordQuiz({
    targetWords: [w],
    allWords,
    quizType: 'blank-fill',
    numQuestions: 1,
    autoPick: false,
    blanks: { [w.qid]: [b] },
    records: { stats: null, boxes: null, due: [] },
    corpus: {},
    exampleContexts: {},
    trapsOf,
    recentChoices: [],
    examplesOf: () => ({ kobun: [], modern: [] }),
    rng: seeded(seed),
  });
  if (!r.ok) throw new Error('出題が作れなかった');
  return r.questions[0];
}

/** 本文と空欄入りの文の差（mark を使わない取り方） */
const diffSurface = (b: BlankEntry) => blankSurface(undefined, b.jp, b.jpBlank);

describe('活用の種類（vocabIndex の pos を読むだけ）', () => {
  it('四段・下二段（行つき）・ク・シク・ナリだけを決める', () => {
    expect(kogoTypeOfPos('動詞・カ行四段')).toEqual({ cls: '四段', row: 'カ' });
    expect(kogoTypeOfPos('動詞・ヤ行下二段')).toEqual({ cls: '下二段', row: 'ヤ' });
    expect(kogoTypeOfPos('動詞・ダ行下二段（謙譲語）')).toEqual({ cls: '下二段', row: 'ダ' });
    expect(kogoTypeOfPos('形容詞・ク活用')).toEqual({ cls: 'ク' });
    expect(kogoTypeOfPos('形容詞シク活用')).toEqual({ cls: 'シク' });
    expect(kogoTypeOfPos('形容動詞・ナリ活用')).toEqual({ cls: 'ナリ' });
    // 決めないもの
    for (const p of ['動詞・サ行変格', '動詞・ワ行上一段', '動詞（2系統同音異義）', '動詞・マ行四段／マ行下二段', '形容詞・シク活用（2系統）', '形容詞・ク活用／名詞', '副詞・形容動詞ナリ活用', '名詞', undefined]) {
      expect(kogoTypeOfPos(p), String(p)).toBeNull();
    }
  });

  it('食い違う9語・「・」併記・かな以外の見出し語は決めない', () => {
    for (const l of KOGO_TYPE_CONFLICT) expect(kogoTypeOf(l), l).toBeNull();
    expect(KOGO_TYPE_CONFLICT.size).toBe(9);
    expect(kogoTypeOf('おぼす・おぼしめす')).toBeNull();
    expect(kogoTypeOf('きこゆ・きこえさす')).toBeNull();
    expect(kogoTypeOf('おどろく')).toEqual({ cls: '四段', row: 'カ' });
  });
});

describe('段写し', () => {
  it('四段：語尾の段を相手の行に写す', () => {
    expect(copyKogoForm('おどろく', 'おどろか', 'あふ')).toBe('あは');
    expect(copyKogoForm('おどろく', 'おどろき', 'ののしる')).toBe('ののしり');
    expect(copyKogoForm('あふ', 'あへ', 'ありく')).toBe('ありけ');
    expect(copyKogoForm('おどろく', 'おどろく', 'あそぶ')).toBe('あそぶ');
  });
  it('下二段：エ段・ウ段と、よ・る・れの付き方を写す', () => {
    expect(copyKogoForm('ながむ', 'ながめ', 'おぼゆ')).toBe('おぼえ');
    expect(copyKogoForm('ながむ', 'ながむる', 'いらふ')).toBe('いらふる');
    expect(copyKogoForm('めづ', 'めづれ', 'まうく')).toBe('まうくれ');
    expect(copyKogoForm('おぼゆ', 'おぼえよ', 'めづ')).toBe('めでよ');
  });
  it('形容詞・形容動詞：同じ種類どうしで語幹だけ入れ替え、語尾（く・う・かり など）はそのまま', () => {
    expect(copyKogoForm('めでたし', 'めでたう', 'ありがたし')).toBe('ありがたう');
    expect(copyKogoForm('うつくし', 'うつくしき', 'いみじ')).toBe('いみじき');
    expect(copyKogoForm('いみじ', 'いみじかり', 'をかし')).toBe('をかしかり');
    expect(copyKogoForm('あはれなり', 'あはれに', 'おろかなり')).toBe('おろかに');
    // ク と シク はまたがない
    expect(copyKogoForm('めでたし', 'めでたく', 'うつくし')).toBeNull();
  });
  it('写し方が一意に決まらない形は読まない（音便・語幹だけ・漢字・別の語を含む）', () => {
    const t4 = kogoTypeOf('ありく')!;
    for (const s of ['ありい', 'ありっ', 'ありん', 'ありきて', '歩き']) expect(parseKogoForm('ありく', t4, s), s).toBeNull();
    const tk = kogoTypeOf('かたはらいたし')!;
    expect(parseKogoForm('かたはらいたし', tk, 'かたはらいた')).toBeNull();
    const tn = kogoTypeOf('おろかなり')!;
    expect(parseKogoForm('おろかなり', tn, 'いふもおろかなり')).toBeNull();
    expect(parseKogoForm('おろかなり', tn, 'おろか')).toBeNull();
  });
  it('自分自身に写すと元の語形に戻る', () => {
    for (const [l, s] of [['おどろく', 'おどろか'], ['ながむ', 'ながむれ'], ['めでたし', 'めでたかり'], ['あさまし', 'あさましう'], ['あはれなり', 'あはれなる']]) {
      const t = kogoTypeOf(l)!;
      expect(applyKogoSlot(l, t, parseKogoForm(l, t, s)!)).toBe(s);
    }
  });
});

describe('空欄補充の全例文（kobun-blanks.json × slim）', () => {
  it('空欄の語形：mark の位置の文字と、本文と空欄入りの文の差が一致する', () => {
    let n = 0;
    for (const [qid, list] of Object.entries(blanks)) {
      const w = allWords.find((x) => x.qid === qid);
      if (!w) continue;
      for (const b of list) {
        const ex = w.examples.find((e) => e.jp === b.jp);
        if (ex?.mark?.length !== 1) continue;
        expect(blankSurface(w.examples, b.jp, b.jpBlank), `${qid} ${b.jp}`).toBe(diffSurface(b));
        n++;
      }
    }
    expect(n).toBeGreaterThan(1200);
  });

  it('対象の問題は活用した形・4つとも別の文字・誤答は同じ活用の種類で語尾も同じ型。対象外は今までどおり（見出し語）', () => {
    let total = 0;
    let fitted = 0;
    let seed = 0;
    const byQid = new Map(allWords.map((w) => [w.qid, w]));
    const qmap = byQid as unknown as Map<string, QRow>;
    for (const [qid, list] of Object.entries(blanks)) {
      const w = byQid.get(qid);
      if (!w) continue;
      for (const b of list) {
        total++;
        const s = seed++;
        const q = oneBlankQuestion(w, b, s);
        expect(q.options, `${qid}`).toHaveLength(4);
        expect(q.options.filter((o) => o.qid === w.qid)).toHaveLength(1);
        const surface = blankSurface(w.examples, b.jp, b.jpBlank);
        const plan = kogoBlankPlan(w.lemma, surface);
        if (q.optionLabels) {
          fitted++;
          expect(plan, `${qid} ${b.jp}`).not.toBeNull();
          // 正解の文字は空欄に元々入っていた語形（本文と空欄入りの文の差とも一致）
          expect(q.optionLabels[w.qid]).toBe(surface);
          expect(q.optionLabels[w.qid]).toBe(diffSurface(b));
          const labels = q.options.map((o) => q.optionLabels![o.qid]);
          expect(labels.every(Boolean), `${qid}`).toBe(true);
          expect(new Set(labels).size, `${qid} ${labels}`).toBe(4);
          for (const o of q.options) {
            if (o.qid === w.qid) continue;
            const t = kogoTypeOf(o.lemma);
            expect(t?.cls, `${qid} ${o.lemma}`).toBe(plan!.type.cls);
            expect(KOGO_TYPE_CONFLICT.has(o.lemma)).toBe(false);
            expect(parseKogoForm(o.lemma, t!, q.optionLabels[o.qid]), `${qid} ${o.lemma} ${q.optionLabels[o.qid]}`).toEqual(plan!.slot);
            expect(o.lemma).not.toBe(w.lemma);
          }
        } else {
          // 対象外：選択肢の文字は今までどおり見出し語。誤答の選び方も今までと同じ
          // （出題の組み立てが buildChoices を呼ぶ前に乱数を使うのは、語を選ぶ1回と空欄の例文を選ぶ1回）
          expect(q.optionLabels).toBeUndefined();
          if (!plan) {
            const rng = seeded(s);
            rng();
            rng();
            const ref = buildChoices({
              correct: w as unknown as QRow,
              qmap,
              candidateRows: [],
              traps: trapsOf(w.lemma),
              excludeQids: [w.qid],
              mode: 'word-reverse',
              rng,
            }).choices;
            expect(q.options.map((o) => o.qid), `${qid}`).toEqual(ref.map((c) => c.qid));
          }
        }
      }
    }
    expect(total).toBe(1260); // 2026-12-30: あぢきなし 91-1 の第2例文と、おぼろけなり 244-1 の第1例文を外した（-2）。2026-12-20: めす 167-3 の第2例文を外した（-1）。2026-12-22: そらごと 263-1 の第2例文（別語「そらに」の文）を外した（-1）
    // 2026-12-12 時点の対象は 522 件（四段121・下二段48・ク145・シク118・ナリ90）
    expect(fitted).toBeGreaterThan(500);
  });

  it('代表例（期待値を固定）', () => {
    const find = (qid: string, head: string) => {
      const w = allWords.find((x) => x.qid === qid)!;
      const b = blanks[qid].find((e) => e.jp.startsWith(head))!;
      return { w, b };
    };
    const check = (qid: string, head: string, correct: string, endsWith: RegExp, cls: string) => {
      const { w, b } = find(qid, head);
      for (let s = 0; s < 5; s++) {
        const q = oneBlankQuestion(w, b, s);
        expect(q.optionLabels?.[w.qid], `${qid} ${head}`).toBe(correct);
        for (const o of q.options) {
          expect(q.optionLabels![o.qid], `${qid} ${o.lemma}`).toMatch(endsWith);
          expect(kogoTypeOf(o.lemma)?.cls).toBe(cls);
        }
      }
    };
    // おどろく（カ四）未然形「おどろか」＋れぬる。誤答も四段の未然形（ア段で終わる）
    check('1-1', '秋来ぬと', 'おどろか', /[かがさたなはばまやらわ]$/, '四段');
    // おぼゆ（ヤ下二）連体形「おぼゆる」。誤答も下二段のウ段＋る
    check('4-1', 'よき人かな', 'おぼゆる', /[くぐすつづぬふぶむゆるう]る$/, '下二段');
    // うつくし（シク）連用形のウ音便「うつくしう」。誤答もシクの「〜しう」
    check('12-1', '三寸ばかり', 'うつくしう', /[しじ]う$/, 'シク');
    // おぼつかなし（ク）連体形「おぼつかなき」。誤答もクの「〜き」
    check('20-2', 'おぼつかなきもの', 'おぼつかなき', /き$/, 'ク');
    // あはれなり（ナリ）連用形「あはれに」。誤答もナリの「〜に」
    check('26-2', '滝の音', 'あはれに', /に$/, 'ナリ');

    // 種を固定したときの4つ（おどろく 1-1）
    const { w, b } = find('1-1', '秋来ぬと');
    const q = oneBlankQuestion(w, b, 0);
    const labels = q.options.map((o) => `${q.optionLabels![o.qid]}（${o.lemma}）`).sort();
    expect(labels).toEqual(FIXED_1_1_SEED0);
  });

  it('対象外の例：漢字書きの語形（みゆ「見ゆ」）・活用しない語・食い違う9語（きこゆ）は見出し語のまま', () => {
    // みゆ「見ゆ」（漢字書き）・かたち（名詞）・いと（副詞）
    for (const lemma of ['みゆ', 'かたち', 'いと']) {
      const ws = allWords.filter((x) => x.lemma === lemma && blanks[x.qid]?.length);
      expect(ws.length, lemma).toBeGreaterThan(0);
      for (const w of ws) for (const b of blanks[w.qid]) expect(oneBlankQuestion(w, b, 1).optionLabels, `${w.qid} ${b.jp}`).toBeUndefined();
    }
    const kikoyu = allWords.find((x) => x.lemma === 'きこゆ' && blanks[x.qid]?.length);
    if (kikoyu) expect(oneBlankQuestion(kikoyu, blanks[kikoyu.qid][0], 1).optionLabels).toBeUndefined();
  });
});

describe('答え合わせの表示（活用した形と見出し語をちぐはぐにしない）', () => {
  it('自分の答え・先生の「正しくは」に見出し語を添える。見出し語と同じ文字ならそのまま', () => {
    expect(withHeadword('おどろか', 'おどろく')).toBe('おどろか（おどろく）');
    expect(withHeadword('ののしる', 'ののしる')).toBe('ののしる');
    const w = allWords.find((x) => x.qid === '1-1')!;
    const b = blanks['1-1'].find((e) => e.jp.startsWith('秋来ぬと'))!;
    const q = oneBlankQuestion(w, b, 0);
    const wrong = q.options.find((o) => o.qid !== w.qid)!;
    const t = buildThread({
      teacher: 'sei',
      word: w,
      quizType: 'blank-fill',
      selected: wrong,
      isCorrect: false,
      optionLabels: q.optionLabels,
      exampleKobun: q.exampleKobun,
      exampleModern: q.exampleModern,
      seed: w.qid,
      voice: false,
    });
    expect(t.bubbles[0]).toEqual({ side: 'me', kind: 'answer', text: `${q.optionLabels![wrong.qid]}（${wrong.lemma}）` });
    const verdict = t.bubbles[1];
    expect(verdict.kind === 'verdict' && verdict.text).toBe('正しくは「おどろか（おどろく）」。');
    // optionLabels が無い（今までどおりの問題）は見出し語だけ
    const t2 = buildThread({ teacher: 'sei', word: w, quizType: 'blank-fill', selected: wrong, isCorrect: false, seed: w.qid, voice: false });
    expect(t2.bubbles[0]).toEqual({ side: 'me', kind: 'answer', text: optionLabel(wrong, 'blank-fill') });
    expect(t2.bubbles[1].kind === 'verdict' && t2.bubbles[1].text).toBe('正しくは「おどろく」。');
  });
});

// 種 0 で おどろく 1-1 を作ったときの4つ（並べ替え済み）。誤答の選び方を変えたらここも変わる
const FIXED_1_1_SEED0 = ['あは（あふ）', 'ありか（ありく）', 'おどろか（おどろく）', 'ののしら（ののしる）'];
