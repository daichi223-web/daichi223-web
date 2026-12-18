import { beforeEach, describe, it, expect, vi } from 'vitest';

const db = vi.hoisted(() => ({ cohort: 'default', rows: [] as { cohort: string; active: boolean }[] }));
vi.mock('../lib/cohort', () => ({ getCohort: () => db.cohort, DEFAULT_COHORT: 'default' }));
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => {
      let rows: Record<string, unknown>[] = db.rows;
      const q = {
        select: () => q,
        eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q),
        then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
      };
      return q;
    },
  },
}));

import { daysUntil, getActiveQuizRange, invalidateQuizRangeCache, quizRangeHeadline, type QuizRange } from '../lib/quizRange';

const now = new Date(2026, 8, 6); // 2026-09-06 ローカル
const range = (over: Partial<QuizRange> = {}): QuizRange => ({
  cohort: 'default',
  label: '金曜の小テスト',
  from: 101,
  to: 150,
  dueDate: '2026-09-11',
  note: null,
  ...over,
});

describe('daysUntil', () => {
  it('先の日付は正の日数', () => expect(daysUntil('2026-09-11', now)).toBe(5));
  it('当日は 0', () => expect(daysUntil('2026-09-06', now)).toBe(0));
  it('過ぎていれば負', () => expect(daysUntil('2026-09-04', now)).toBe(-2));
  it('日付なし・不正は null', () => {
    expect(daysUntil(null, now)).toBeNull();
    expect(daysUntil('9/11', now)).toBeNull();
  });
});

describe('quizRangeHeadline', () => {
  it('あとN日', () => expect(quizRangeHeadline(range(), now)).toBe('金曜の小テスト・あと5日'));
  it('明日・今日', () => {
    expect(quizRangeHeadline(range({ dueDate: '2026-09-07' }), now)).toBe('金曜の小テスト・明日');
    expect(quizRangeHeadline(range({ dueDate: '2026-09-06' }), now)).toBe('金曜の小テスト・今日');
  });
  it('日付が無ければ名前だけ', () => {
    expect(quizRangeHeadline(range({ dueDate: null }), now)).toBe('金曜の小テスト');
  });
  it('ラベルが空なら「小テスト」', () => {
    expect(quizRangeHeadline(range({ label: null, dueDate: null }), now)).toBe('小テスト');
  });
  it('過ぎた範囲は出さない', () => {
    expect(quizRangeHeadline(range({ dueDate: '2026-09-05' }), now)).toBeNull();
  });
});

describe('getActiveQuizRange', () => {
  beforeEach(() => {
    invalidateQuizRangeCache();
    db.rows = [{ cohort: 'default', active: true }];
  });
  it('浦和高校の範囲は、浦和西の生徒に出ない', async () => {
    db.cohort = 'nishi';
    expect(await getActiveQuizRange()).toBeNull();
    invalidateQuizRangeCache();
    db.rows = [{ cohort: 'default', active: true }, { cohort: 'nishi', active: true }];
    expect((await getActiveQuizRange())?.cohort).toBe('nishi');
  });
  it('浦和高校の生徒には、今までどおり出る', async () => {
    db.cohort = 'default';
    expect((await getActiveQuizRange())?.cohort).toBe('default');
  });
});
