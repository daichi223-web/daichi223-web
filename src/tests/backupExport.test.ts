/** 学習履歴の書き出し：1,000行を超えた分も入れ、読めなければ止める */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ n: 0, fail: false }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => {
      const rows = () => Array.from({ length: db.n }, (_, i) => ({ qid: `q${i}` }));
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        range: async (from: number, to: number) => (db.fail ? { data: null, error: new Error('down') } : { data: rows().slice(from, to + 1), error: null }),
        // 続きを取らない読み方（1回に1,000行まで。失敗は error に入る）
        then: (ok: (v: unknown) => unknown) => Promise.resolve(db.fail ? { data: null, error: new Error('down') } : { data: rows().slice(0, 1000), error: null }).then(ok),
      };
      return q;
    },
  },
}));
vi.mock('@/lib/anonAuth', () => ({ currentAuthUid: async () => 'user-1' }));
vi.mock('@/lib/wordStats', () => ({ getUserId: async () => 'user-1' }));
import { exportAll } from '@/lib/backup';

beforeEach(() => {
  Object.assign(db, { n: 0, fail: false });
});

describe('exportAll', () => {
  it('1,000行を超えた成績も、全部入る', async () => {
    db.n = 1001;
    const f = await exportAll();
    expect(f.server.wordStats).toHaveLength(1001);
    expect(f.server.srsState).toHaveLength(1001);
  });
  it('成績が読めないときは、空のファイルを渡さずに止める', async () => {
    db.fail = true;
    await expect(exportAll()).rejects.toThrow();
  });
});
