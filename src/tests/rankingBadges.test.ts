import { describe, it, expect } from 'vitest';
import { senName, badgesByUser, meishobuWeeks, shownBadge, badgeText, nextText, bestWeek, isBadgeChoice, tsukiName, type RecordIn } from '../lib/rankingBadges';

const week = (start: string, userId: string, place: number, correct: number, grade = 1): RecordIn => ({ school: 'KU', grade, period: 'week', start, userId, place, correct });
const month = (start: string, userId: string, place: number, correct: number): RecordIn => ({ school: 'KU', grade: 1, period: 'month', start, userId, place, correct });
const kinds = (rows: RecordIn[], id: string) => (badgesByUser(rows).get(id) ?? []).map((b) => `${b.kind}:${b.tier}:${b.n}`);

describe('称号', () => {
  it('一の人・時めく人は回数で色が上がる（白→銅→銀→金）', () => {
    const rows = [1, 2, 3].map((i) => week(`2026-11-0${i}`, 'a', 1, 50)).concat(week('2026-11-01', 'b', 2, 40));
    expect(kinds(rows, 'a')).toEqual(['ichi:1:3', 'tokimeku:0:3']);
    expect(kinds(rows, 'b')).toEqual(['tokimeku:0:1']);
    const ten = Array.from({ length: 10 }, (_, i) => week(`w${i}`, 'a', 1, 50));
    expect(kinds(ten, 'a')).toEqual(['ichi:3:10', 'tokimeku:2:10']);
    const b = badgesByUser(rows).get('a')!;
    expect(nextText(b[0])).toBe('あと2回で銀');
    expect(badgeText(b[0])).toBe('一の人 ×3');
  });

  it('名勝負：1位が1500問以上で、差が3%以内の人の全員（3位以下も）。1人だけの週は数えない', () => {
    const rows = [week('w1', 'a', 1, 4000), week('w1', 'b', 2, 3900), week('w1', 'c', 3, 3880), week('w1', 'd', 4, 3879)];
    expect(meishobuWeeks(rows).get('KU|1|w1')).toEqual({ kind: 'close', userIds: ['a', 'b', 'c'] });
    expect(kinds(rows, 'c')).toContain('meishobu:0:1');
    expect(kinds(rows, 'd')).not.toContain('meishobu:0:1');
    expect(meishobuWeeks([week('w1', 'a', 1, 1499), week('w1', 'b', 2, 1498)]).size).toBe(0);
    expect(meishobuWeeks([week('w1', 'a', 1, 2000), week('w1', 'b', 2, 1900)]).size).toBe(0);
    expect(meishobuWeeks([week('w1', 'a', 1, 2000), week('w1', 'b', 1, 2000)]).get('KU|1|w1')?.kind).toBe('tie');
    // 学年が違えば別の勝負
    expect(meishobuWeeks([week('w1', 'a', 1, 2000, 1), week('w1', 'b', 1, 1990, 2)]).size).toBe(0);
  });

  it('千度：1週間の自己最高（100で百度、1000から千度・二千度…）', () => {
    expect(kinds([week('w1', 'a', 5, 99)], 'a')).toEqual(['tokimeku:0:1']);
    expect(kinds([week('w1', 'a', 5, 150)], 'a')[0]).toBe('chitabi:0:1');
    expect(kinds([week('w1', 'a', 5, 1200), week('w2', 'a', 5, 300)], 'a')[0]).toBe('chitabi:1:1');
    expect(kinds([week('w1', 'a', 5, 3999)], 'a')[0]).toBe('chitabi:2:3');
    const b = badgesByUser([week('w1', 'a', 5, 4120)]).get('a')![0];
    expect([b.label, b.tier, badgeText(b), b.next]).toEqual(['四千度', 3, '四千度', null]);
    expect([1, 2, 9, 10, 12].map(senName)).toEqual(['千', '二千', '九千', '万', '万']);
    expect(nextText(badgesByUser([week('w1', 'a', 5, 1200)]).get('a')![0])).toBe('1週間であと800問で銀');
  });

  it('月の一の人：いちばん新しい月の名前で、記念の色', () => {
    const b = badgesByUser([month('2026-11-01', 'a', 1, 900), month('2026-12-01', 'a', 1, 900), month('2026-12-01', 'b', 2, 800)]);
    expect(b.get('a')).toEqual([{ kind: 'tsuki', tier: 4, n: 2, label: '十二月の一の人', next: null }]);
    expect(b.has('b')).toBe(false);
    expect(tsukiName('2027-01-01')).toBe('一月');
  });

  it('出す1つ：選んだものを持っていればそれ、無ければ色のいちばん上。付けないも選べる', () => {
    const list = badgesByUser([week('w1', 'a', 1, 4000), week('w1', 'b', 2, 3990)]).get('a')!;
    expect(shownBadge(list, null)?.kind).toBe('chitabi'); // 金
    expect(shownBadge(list, 'ichi')?.kind).toBe('ichi');
    expect(shownBadge(list, 'tsuki')?.kind).toBe('chitabi'); // 持っていない
    expect(shownBadge(list, 'none')).toBeNull();
    expect(shownBadge(undefined, null)).toBeNull();
    expect(isBadgeChoice('ichi') && isBadgeChoice(null) && isBadgeChoice('none')).toBe(true);
    expect(isBadgeChoice('x') || isBadgeChoice(1)).toBe(false);
  });

  it('歴代最高：数える人の中で、同じ数なら先に出した人', () => {
    const rows = [week('2026-11-09', 'a', 1, 4000), week('2026-11-02', 'b', 1, 4000), week('2026-11-16', 'z', 1, 9000)];
    expect(bestWeek(rows, new Set(['a', 'b']))?.userId).toBe('b');
    expect(bestWeek(rows, new Set())).toBeNull();
  });
});
