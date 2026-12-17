import { describe, expect, it } from 'vitest';
import { SHUGYO_STEPS, nextShugyo, shugyoProgress, shugyoStepOf } from '../lib/shugyo';

describe('修行の道', () => {
  it('16段で、点数は下から上へ増える', () => {
    expect(SHUGYO_STEPS).toHaveLength(16);
    for (let i = 1; i < SHUGYO_STEPS.length; i++) expect(SHUGYO_STEPS[i].minScore).toBeGreaterThan(SHUGYO_STEPS[i - 1].minScore);
    expect(SHUGYO_STEPS[0]).toMatchObject({ name: '得度（沙弥）', minScore: 0 });
    expect(SHUGYO_STEPS[15].name).toBe('寺の長');
    expect(SHUGYO_STEPS.map((s) => s.name)).toContain('伝灯入位');
    expect(SHUGYO_STEPS.some((s) => s.name.includes('小僧都'))).toBe(false);
  });
  it('点数から段と次まで', () => {
    expect(shugyoStepOf(0).n).toBe(1);
    expect(shugyoStepOf(14).n).toBe(1);
    expect(shugyoStepOf(15).n).toBe(2);
    expect(nextShugyo(10)).toMatchObject({ need: 5 });
    expect(shugyoStepOf(3960).name).toBe('寺の長');
    expect(nextShugyo(3960)).toBeNull();
  });
  it('次の段までの進み', () => {
    expect(shugyoProgress(0)).toMatchObject({ progress: 0, need: 15 });
    expect(shugyoProgress(60).progress).toBe(50); // 伝灯入位40〜伝灯住位80 のまん中
    expect(shugyoProgress(3960)).toMatchObject({ next: null, progress: 100 });
  });
});
