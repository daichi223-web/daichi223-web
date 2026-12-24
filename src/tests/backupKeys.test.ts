import { describe, expect, it } from 'vitest';
import { EXPORTABLE_KEYS, STORAGE_KEYS } from '@/lib/storageKeys';

describe('学習履歴の書き出し', () => {
  it('同じ学校のほかの人の表示が入る控えは、書き出しも読み込みもしない', () => {
    expect(EXPORTABLE_KEYS).not.toContain(STORAGE_KEYS.rankingBoardCache);
    expect(EXPORTABLE_KEYS).not.toContain(STORAGE_KEYS.rankingHomeSummary);
  });
  it('学習の進み具合の鍵は、これまでどおり書き出す', () => {
    for (const k of ['yomiProgress', 'yomiVocab', 'noblePeakTiers', 'noblePromotionHistory', 'gardenRuns', 'tamawariItems', 'kasane', 'teacherBond'] as const) expect(EXPORTABLE_KEYS).toContain(STORAGE_KEYS[k]);
    expect(EXPORTABLE_KEYS.length).toBe(Object.keys(STORAGE_KEYS).length - 2);
  });
});
