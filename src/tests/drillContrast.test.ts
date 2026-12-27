import { describe, expect, it } from 'vitest';
import { findContrast } from '../lib/kobun/drillContrast';
import type { GrammarDrill } from '../lib/kobun/types';

const d = (id: string, over: Partial<GrammarDrill> = {}): GrammarDrill => ({
  id, topicId: 'jodoshi-mu', kind: 'imi', sort: 101, prompt: '意味は？', context: `${id}【む】`,
  choices: ['推量', '意志', '勧誘'], answer: '推量', explanation: `${id}の解説`, ...over,
});
const failed = d('q', { answer: '意志' });
const none = new Set<string>();

describe('まちがえた答えが正解になる問題（見くらべ）', () => {
  it('選んだ答えが正解の、同じ単元・同じ種類の問題を返す', () => {
    const bank = [failed, d('a', { answer: '勧誘' }), d('b', { topicId: 'jodoshi-beshi' }), d('c', { kind: 'shikibetsu' }), d('ok')];
    expect(findContrast(failed, '推量', bank, none)?.id).toBe('ok');
  });
  it('無ければ null（例文・解説の無い問題、例文が同じ問題、正解が複数の問題も使わない）', () => {
    const bank = [d('a', { context: undefined }), d('b', { explanation: ' ' }), d('c', { context: failed.context }), d('e', { answer: ['推量', '意志'] })];
    expect(findContrast(failed, '推量', bank, none)).toBeNull();
  });
  it('これから出る問題は、答えが先に見えるので使わない', () => {
    expect(findContrast(failed, '推量', [d('a'), d('b')], new Set(['a']))?.id).toBe('b');
  });
  it('同じ語を問うもの → 難度の近いもの → 例文の短いもの、の順', () => {
    const other = d('other', { context: '【め】' });
    const far = d('far', { sort: 401 });
    const long = d('long', { context: '長い長い長い例文【む】' });
    const best = d('best');
    expect(findContrast(failed, '推量', [other, far, long, best], none)?.id).toBe('best');
    expect(findContrast(failed, '推量', [other, far, long], none)?.id).toBe('long');
    expect(findContrast(failed, '推量', [other, far], none)?.id).toBe('far');
  });
});
