import { describe, it, expect, beforeAll } from 'vitest';
import {
  chosenQidFor,
  comprehensionLabel,
  comprehensionOptions,
  isComprehensionCorrect,
  mergedOptions,
  optionOfQid,
} from '../lib/quiz/exampleComprehension';
import { quizMeanings, stripSenseBrackets } from '../components/quiz/writingVerdict';
import { dataParser } from '../utils/dataParser';
import type { MultiMeaningWord, Word } from '../types';

const sense = (qid: string, text: string): Pick<Word, 'qid' | 'sense'> => ({ qid, sense: text });

describe('例文理解のボタン（文字が同じ意味は1つにまとめる）', () => {
  it('文字がちがう意味は、渡された順のまま1つずつ', () => {
    const options = comprehensionOptions([sense('9-2', '〔 驚く 〕'), sense('9-1', '〔 目を覚ます 〕')]);
    expect(options).toEqual([
      { key: '9-2', label: '驚く', qids: ['9-2'] },
      { key: '9-1', label: '目を覚ます', qids: ['9-1'] },
    ]);
    expect(mergedOptions(options)).toEqual([]);
  });

  it('文字が同じ意味は1つのボタンになり、最初に出てきた位置に置く。鍵は番号のいちばん小さい qid', () => {
    const options = comprehensionOptions([
      sense('156-3', '〔 申し上げ 〕'),
      sense('156-2', '〔 聞こえ 〕'),
      sense('156-1', '〔申し上げ〕'),
    ]);
    expect(options).toEqual([
      { key: '156-1', label: '申し上げ', qids: ['156-1', '156-3'] },
      { key: '156-2', label: '聞こえ', qids: ['156-2'] },
    ]);
    // 並べ替えても、鍵とまとめる中身は変わらない
    const other = comprehensionOptions([sense('156-1', '〔申し上げ〕'), sense('156-3', '〔 申し上げ 〕'), sense('156-2', '〔 聞こえ 〕')]);
    expect(other.map((o) => o.key)).toEqual(['156-1', '156-2']);
    expect(other[0].qids).toEqual(['156-1', '156-3']);
  });

  it('意味の番号が2けたでも、番号の小さい順に並べる', () => {
    const options = comprehensionOptions([sense('5-10', '〔 同じ 〕'), sense('5-2', '〔 同じ 〕')]);
    expect(options[0]).toEqual({ key: '5-2', label: '同じ', qids: ['5-2', '5-10'] });
  });

  it('文字は画面と同じ形（外側の 〔 〕 を外す）。qid か sense の無い意味は出さない', () => {
    expect(comprehensionLabel({ sense: '〔 （人から）思われ 〕' })).toBe(stripSenseBrackets('〔 （人から）思われ 〕'));
    const options = comprehensionOptions([sense('1-1', '〔 あ 〕'), sense('', '〔 い 〕'), sense('1-3', '')]);
    expect(options.map((o) => o.key)).toEqual(['1-1']);
  });

  it('まとめたボタンは、入っている意味のどれかが問われている意味なら正解', () => {
    const options = comprehensionOptions([
      sense('156-1', '〔 申し上げ 〕'),
      sense('156-2', '〔 聞こえ 〕'),
      sense('156-3', '〔 申し上げ 〕'),
    ]);
    const merged = options[0];
    // 選んだときに控える qid：問われている意味が入っていればその qid、入っていなければボタンの鍵
    expect(chosenQidFor(merged, '156-1')).toBe('156-1');
    expect(chosenQidFor(merged, '156-3')).toBe('156-3');
    expect(chosenQidFor(merged, '156-2')).toBe('156-1');
    expect(chosenQidFor(options[1], '156-3')).toBe('156-2');

    for (const asked of ['156-1', '156-3']) {
      expect(isComprehensionCorrect(options, asked, chosenQidFor(merged, asked))).toBe(true);
      // 控えた qid がまとめた相手のほうでも正解（画面の外から来た値にも同じ決まり）
      expect(isComprehensionCorrect(options, asked, '156-1')).toBe(true);
      expect(isComprehensionCorrect(options, asked, '156-3')).toBe(true);
      expect(isComprehensionCorrect(options, asked, '156-2')).toBe(false);
    }
    expect(isComprehensionCorrect(options, '156-2', chosenQidFor(merged, '156-2'))).toBe(false);
    expect(isComprehensionCorrect(options, '156-2', '156-2')).toBe(true);
  });

  it('選んでいない例文は不正解。ボタンに無い qid も不正解', () => {
    const options = comprehensionOptions([sense('1-1', '〔 あ 〕'), sense('1-2', '〔 い 〕')]);
    expect(isComprehensionCorrect(options, '1-1', undefined)).toBe(false);
    expect(isComprehensionCorrect(options, '1-1', '')).toBe(false);
    expect(isComprehensionCorrect(options, '1-1', '9-9')).toBe(false);
    expect(optionOfQid(options, '9-9')).toBeUndefined();
    expect(optionOfQid(options, undefined)).toBeUndefined();
  });
});

describe('例文理解のボタン：実データ（kobunQ.v2.slim.json の全多義語）', () => {
  let words: MultiMeaningWord[] = [];

  beforeAll(async () => {
    await dataParser.loadData();
    // App.tsx の getPolysemyWords と同じ組み方（見出し語ごとにまとめ、意味が2つ以上の語）
    const groups = new Map<string, Word[]>();
    for (const w of dataParser.getAllWords()) {
      const list = groups.get(w.lemma) ?? [];
      list.push(w);
      groups.set(w.lemma, list);
    }
    words = [...groups.entries()].filter(([, m]) => m.length >= 2).map(([lemma, meanings]) => ({ lemma, meanings }));
  });

  it('文字が同じ意味を持つ見出し語は、きこゆ・きこえさす（156-1・156-3「申し上げ」）の1語だけ', () => {
    expect(words.length).toBeGreaterThan(200);
    const affected = words.flatMap((w) =>
      mergedOptions(comprehensionOptions(w.meanings)).map((o) => ({ lemma: w.lemma, label: o.label, qids: o.qids }))
    );
    // データを直してここが変わったら、まとめるボタンが増えた・減ったということ。一覧を直す
    expect(affected).toEqual([{ lemma: 'きこゆ・きこえさす', label: '申し上げ', qids: ['156-1', '156-3'] }]);
  });

  it('どの語も、ボタンの文字は重ならず、ボタンは2つ以上ある', () => {
    for (const w of words) {
      const options = comprehensionOptions(w.meanings);
      const labels = options.map((o) => o.label);
      expect(new Set(labels).size, w.lemma).toBe(labels.length);
      expect(options.length, w.lemma).toBeGreaterThanOrEqual(2);
      // まとめても、意味（qid）は1つも落ちない
      expect(options.flatMap((o) => o.qids).sort(), w.lemma).toEqual(w.meanings.map((m) => m.qid).sort());
    }
  });

  it('どの例文も、正解になるボタンはちょうど1つ。その文字は、その意味の文字と同じ', () => {
    for (const w of words) {
      const options = comprehensionOptions(w.meanings);
      for (const asked of quizMeanings(w)) {
        const right = options.filter((o) => isComprehensionCorrect(options, asked.qid, chosenQidFor(o, asked.qid)));
        expect(right.length, asked.qid).toBe(1);
        expect(right[0].label, asked.qid).toBe(comprehensionLabel(asked));
        // 正解のボタンを選んだときに控える qid は、問われている qid（記録の chosen と target_id が同じになる）
        expect(chosenQidFor(right[0], asked.qid), asked.qid).toBe(asked.qid);
      }
    }
  });

  it('きこゆ・きこえさす：例文は3つのまま、ボタンは2つ。「申し上げ」はどちらの例文でも正解、「差し上げ」の例文では不正解', () => {
    const kikoyu = words.find((w) => w.lemma === 'きこゆ・きこえさす')!;
    const asked = quizMeanings(kikoyu);
    // 例文（問い）の数は変えない＝採点の分母（語ごと）・qid ごとの記録は今までどおり
    expect(asked.map((m) => m.qid)).toEqual(['156-1', '156-2', '156-3']);
    const options = comprehensionOptions(kikoyu.meanings);
    expect(options.map((o) => o.label)).toEqual(['申し上げ', '差し上げ']);
    const moushiage = options[0];
    const sashiage = options[1];

    // 全部正しく選んだとき：3つとも正解（＝語として +1）
    const answers: Record<string, string> = {
      '156-1': chosenQidFor(moushiage, '156-1'),
      '156-2': chosenQidFor(sashiage, '156-2'),
      '156-3': chosenQidFor(moushiage, '156-3'),
    };
    expect(answers).toEqual({ '156-1': '156-1', '156-2': '156-2', '156-3': '156-3' });
    expect(asked.every((m) => isComprehensionCorrect(options, m.qid, answers[m.qid]))).toBe(true);

    // 「差し上げ」の例文で「申し上げ」を選ぶと不正解。控える qid はボタンの鍵 156-1
    expect(chosenQidFor(moushiage, '156-2')).toBe('156-1');
    expect(isComprehensionCorrect(options, '156-2', '156-1')).toBe(false);
    // 「申し上げ」の例文で「差し上げ」を選ぶと不正解
    expect(isComprehensionCorrect(options, '156-3', chosenQidFor(sashiage, '156-3'))).toBe(false);
  });
});
