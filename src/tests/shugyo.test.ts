import { describe, expect, it } from 'vitest';
import { countAnswer, emptyGyo, startGyo, type GyoKind, type GyoState } from '../lib/gyo';
import { SHUGYO_STEPS, gyoNowOf, nextShugyo, savedDone, shugyoProgress, shugyoStepOf } from '../lib/shugyo';

/** 修行を n 回やり遂げた記録 */
const doneN = (n: number): GyoState => ({ ...emptyGyo(), done: Array.from({ length: n }, () => ({ k: 'ango' as const, at: '' })) });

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
  it('ホームの小さい欄：点数が足りないあいだは、点数の進み', () => {
    expect(shugyoProgress(0, doneN(0))).toMatchObject({ pct: 0, need: 15, gyoText: null });
    expect(shugyoProgress(60, doneN(15)).pct).toBe(50); // 伝灯入位40〜伝灯住位80 のまん中
    expect(shugyoProgress(3960, doneN(15))).toMatchObject({ next: null, pct: 100 });
  });
  it('ホームの小さい欄：点数が足りて修行だけが残れば、修行の進み', () => {
    expect(shugyoProgress(3960, doneN(0))).toMatchObject({ need: 0, pct: 0, gyoText: '修行がまだ' });
    expect(shugyoProgress(3960, doneN(0)).next?.n).toBe(2);
    let s = startGyo(doneN(0), 'shakyo');
    for (let i = 0; i < 6; i++) s = countAnswer(s, { targetType: 'word', format: 'meaning-writing', correct: true }, new Date(2026, 11, 17));
    expect(shugyoProgress(3960, s)).toMatchObject({ pct: 60, gyoText: '写経 6/10' });
  });
  it('教員の表：段は、サーバーの点数とやり遂げた数から。いまの修行は、生徒の画面と同じ決まり', () => {
    const saved = (mae: number, cur: GyoKind | null = null) => ({ rev: 1, cur, done: { mae, ango: 1 } });
    const table = (score: number, g: ReturnType<typeof saved> | null) => [shugyoStepOf(score, savedDone(g)).n, gyoNowOf(score, g)];
    expect(table(700, null)).toEqual([9, 'unsent']); // 控えがまだ無い＝点数の段
    expect(table(700, saved(3))).toEqual([5, 'none']);
    expect(table(700, saved(3, 'shakyo'))).toEqual([5, 'shakyo']);
    expect(table(700, saved(8))).toEqual([9, 'wait']); // 次の段の修行は済んだ。点数だけが足りない
    expect(table(700, saved(8, 'shakyo'))).toEqual([9, 'wait']); // 生徒の画面も「修行 やり遂げた」
    expect(table(3960, saved(14))).toEqual([16, 'top']);
  });
});
