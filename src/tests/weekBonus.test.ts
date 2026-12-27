/** 週のボーナス得点（2026-12-26 ユーザー指示） */
import { describe, expect, it } from 'vitest';
import { bonusWeeks, weekBonusOf, WEEK_BONUS_START } from '../lib/rankingRules';
import { mergeWeekBonus, withWeekBonus } from '../lib/weekBonus';

const W = 7 * 86400e3;
const iso = (n: number) => new Date(WEEK_BONUS_START + n * W).toISOString();

describe('週のボーナス', () => {
  it('正解数の区切りちょうどで点数が付く', () => {
    expect([0, 249, 250, 499, 500, 999, 1000, 1500, 2000, 2499, 2500, 9000].map(weekBonusOf)).toEqual([0, 0, 5, 5, 10, 10, 20, 30, 40, 40, 50, 50]);
  });
  it('数える週：続きからいまの週まで。正しくない続きは、はじめから', () => {
    const now = WEEK_BONUS_START + 3 * W + 5000;
    expect(iso(0)).toBe('2026-12-20T15:00:00.000Z');
    expect(bonusWeeks(undefined, now)).toHaveLength(4);
    expect(bonusWeeks(iso(2), now)).toEqual([WEEK_BONUS_START + 2 * W, WEEK_BONUS_START + 3 * W]);
    for (const bad of ['x', iso(-1), iso(4), '2026-12-22T00:00:00.000Z', ['a']]) expect(bonusWeeks(bad, now)).toHaveLength(4);
    expect(bonusWeeks(undefined, WEEK_BONUS_START - 1)).toEqual([]);
  });
  it('週をまたいでも、終わった週の分は残り、二重に足さない', () => {
    const a = mergeWeekBonus(null, null, { from: iso(0), next: iso(0), closed: 0, week: 5 });
    expect(a).toEqual({ from: iso(0), closed: 0, week: 5 });
    const r = { from: iso(0), next: iso(1), closed: 10, week: 0 };
    const b = mergeWeekBonus(a, iso(0), r);
    expect(b).toEqual({ from: iso(1), closed: 10, week: 0 });
    expect(mergeWeekBonus(b, iso(0), r)).toEqual(b); // 同時に頼んだもう1つの返事
    expect(mergeWeekBonus(b, iso(1), { from: iso(0), next: iso(2), closed: 15, week: 5 })).toEqual({ from: iso(2), closed: 15, week: 5 }); // はじめから数え直し
  });
  it('満点は3960のまま', () => {
    expect(withWeekBonus(390, 10)).toBe(400);
    expect(withWeekBonus(3950, 50)).toBe(3960);
  });
});
