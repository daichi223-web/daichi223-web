/** 文法の到達度：別の端末で先に上がった最高点を下げない */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ saved: null as { mastery_pct: number } | null, fail: false, wrote: [] as Record<string, unknown>[] }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => (db.fail ? { data: null, error: new Error('down') } : { data: db.saved, error: null }),
        upsert: async (row: Record<string, unknown>) => (db.wrote.push(row), { error: null }),
      };
      return q;
    },
  },
}));
vi.mock('@/lib/wordStats', async (orig) => ({ ...(await orig<object>()), getUserId: async () => 'user-1' }));
import { saveTopicResult } from '@/lib/kobun/dojoData';

const save = (masteryPct: number) => saveTopicResult('jodoshi-ki@2', { drillTotal: 10, drillCorrect: masteryPct / 10, masteryPct });
beforeEach(() => {
  Object.assign(db, { saved: null, fail: false, wrote: [] });
});

describe('saveTopicResult', () => {
  it('DB の値のほうが高ければ、その値のまま書く（問題の数と正解の数は、この回の値）', async () => {
    db.saved = { mastery_pct: 90 };
    expect(await save(60)).toBe(90);
    expect(db.wrote).toHaveLength(1);
    expect(db.wrote[0]).toMatchObject({ user_id: 'user-1', topic_id: 'jodoshi-ki@2', drill_total: 10, drill_correct: 6, mastery_pct: 90 });
  });
  it('この回のほうが高ければ、この回の値を書く', async () => {
    db.saved = { mastery_pct: 40 };
    expect(await save(60)).toBe(60);
  });
  it('記録が無いとき・読めないときは、渡された値を書く', async () => {
    expect(await save(60)).toBe(60);
    db.fail = true;
    expect(await save(70)).toBe(70);
    expect(db.wrote.map((r) => r.mastery_pct)).toEqual([60, 70]);
  });
});
