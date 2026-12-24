/** 助動詞のカードの「接続」と「活用型」：基本形の書いていない形（ける・たる・に など）でも、意味から語を決めて出す */
import { describe, expect, it } from 'vitest';
import { enrichGrammarInfo } from '@/lib/kobun/auxiliaryInfo';

const of = (text: string, meaning?: string, baseForm?: string) => {
  const r = enrichGrammarInfo('助動詞', text, baseForm, undefined, undefined, meaning);
  return [r.connection, r.conjugationType?.replace(/ \(.*/, '') ?? null];
};

describe('助動詞の接続と活用型', () => {
  it('活用した形でも、意味から語を決めて出す', () => {
    expect(of('ける', '過去')).toEqual(['連用形', 'ラ変型']);
    expect(of('し', '過去')).toEqual(['連用形', '特殊型']);
    expect(of('たる', '存続')).toEqual(['連用形', 'ラ変型']);
    expect(of('な', '強意')).toEqual(['連用形', 'ナ変型']);
    expect(of('べき', '当然')).toEqual(['終止形 (ラ変は連体形)', '形容詞ク活用型']);
  });
  it('「なり」は、断定と伝聞・推定で接続が違う。伝聞・推定には断定の活用型を出さない', () => {
    expect(of('なり', '断定')).toEqual(['体言・連体形', '形容動詞ナリ活用型']);
    expect(of('に', '断定')).toEqual(['体言・連体形', '形容動詞ナリ活用型']);
    expect(of('なる', '断定', 'なる')).toEqual(['体言・連体形', '形容動詞ナリ活用型']);
    expect(of('なり', '伝聞')).toEqual(['終止形 (ラ変は連体形)', null]);
    expect(of('なり', '推定', 'なり')).toEqual(['終止形 (ラ変は連体形)', null]);
  });
  it('断定の「たり」に、完了の「たり」の接続を出さない', () => {
    expect(of('たり', '断定')).toEqual([null, null]);
    expect(of('たり', '完了')).toEqual(['連用形', 'ラ変型']);
  });
  it('今まで引けていた語は変わらない（同じ形の「ぬ」「る」も意味で分かれる）', () => {
    expect(of('けり', '過去', 'けり')).toEqual(['連用形', 'ラ変型']);
    expect(of('ぬ', '打消')).toEqual(['未然形', '特殊型']);
    expect(of('ぬ', '完了')).toEqual(['連用形', 'ナ変型']);
    expect(of('る', '存続')).toEqual(['サ変未然・四段已然 (サ未四已)', 'ラ変型']);
    expect(of('む')).toEqual(['未然形', '四段型']);
  });
});
