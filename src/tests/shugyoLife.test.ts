import { describe, expect, it } from 'vitest';
import { idleDaysOf, rokujiOf, scoldLevelOf, scoldLine } from '../lib/shugyoLife';

describe('修行の暮らし', () => {
  it('六時は一日を切れ目なく六つに分ける', () => {
    expect(rokujiOf(4).name).toBe('後夜');
    expect(rokujiOf(6).name).toBe('晨朝');
    expect(rokujiOf(12).name).toBe('日中');
    expect(rokujiOf(17).name).toBe('日没');
    expect(rokujiOf(20).name).toBe('初夜');
    expect(rokujiOf(23).name).toBe('中夜');
    expect(rokujiOf(1).name).toBe('中夜');
    expect(rokujiOf(2.99).name).toBe('中夜');
  });
  it('あいた日数は最後に学んだ日から数える', () => {
    const now = new Date(2026, 11, 17, 21, 0);
    expect(idleDaysOf(['2026-12-17'], now)).toBe(0);
    expect(idleDaysOf(['2026-12-10', '2026-12-16', ''], now)).toBe(1);
    expect(idleDaysOf(['2026-11-30'], now)).toBe(17);
    expect(idleDaysOf([null, 'x'], now)).toBeNull();
  });
  it('休むほど小言が強くなり、日数が文に入る', () => {
    expect([0, 1, 2, 3, 4, 6, 7, 30].map(scoldLevelOf)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
    expect(scoldLine(5, 0)).toContain('5日');
    expect(scoldLine(9, 1)).toMatch(/^喝！/);
    expect(scoldLine(0, 2)).not.toContain('{n}');
  });
});
