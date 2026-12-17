import { describe, expect, it } from 'vitest';
import { KYOTO_STAGES } from '../lib/kyoto';
import { SITES } from '../lib/miyako/world';
import { TERAS, headTitle, nextTeraText, teraTierOf, terasFor } from '../lib/miyako/tera';
import { SHUGYO_STEPS } from '../lib/shugyo';

const builtAfter = (id: string) => KYOTO_STAGES.findIndex((s) => s.id === id) + 1;

describe('出家した人が住む寺', () => {
  it('寺はどれも地図の名所にあり、建つ段階がある', () => {
    for (const t of TERAS) {
      expect(SITES.some((s) => s.cap === t.capital && s.name === t.name && s.id === t.stage)).toBe(true);
      expect(builtAfter(t.stage)).toBeGreaterThan(0);
    }
  });
  it('平安京の中の寺は東寺・西寺だけ（ほかは京の外の寺）', () => {
    expect(terasFor('平安京', builtAfter('toji')).map((t) => t.name)).toEqual(['東寺', '西寺']);
    expect(terasFor('平安京', builtAfter('toji') - 1)).toEqual([]);
    expect(terasFor('平城京', builtAfter('daibutsu')).map((t) => t.name)).toEqual(['東大寺', '興福寺']);
  });
  it('寺の長の呼び名は寺ごと。分からない寺は「〇〇の長」', () => {
    const by = (n: string) => TERAS.find((t) => t.name === n)!;
    expect(headTitle(by('東大寺'))).toBe('東大寺別当');
    expect(headTitle(by('東寺'))).toBe('東寺長者');
    expect(headTitle(by('宇治の平等院'))).toBe('平等院執印');
    expect(headTitle(by('法勝寺（白河）'))).toBe('法勝寺の長');
    expect(headTitle(by('唐招提寺'))).toBe('唐招提寺の長');
  });
  it('寺での立場は修行の段で決まり、16段目で寺の長', () => {
    expect(SHUGYO_STEPS[6].group).toBe('寺の役');
    expect(teraTierOf(1)).toBe(0);
    expect(teraTierOf(7)).toBe(1);
    expect(teraTierOf(8)).toBe(2);
    expect(teraTierOf(15)).toBe(2);
    expect(teraTierOf(SHUGYO_STEPS.length)).toBe(3);
    expect(SHUGYO_STEPS[teraTierOf(16) === 3 ? 15 : 0].name).toBe('寺の長');
    expect(nextTeraText(16)).toBeNull();
  });
  it('大きな寺（国の大寺・御願寺）は、自分の坊を僧綱（権律師）から', () => {
    expect(TERAS.filter((t) => t.big).map((t) => t.name)).toEqual(['東大寺', '興福寺', '東寺', '西寺', '法勝寺（白河）']);
    expect(SHUGYO_STEPS[10].name).toBe('権律師（法橋）');
    expect(teraTierOf(8, true)).toBe(1);
    expect(teraTierOf(10, true)).toBe(1);
    expect(teraTierOf(11, true)).toBe(2);
    expect(teraTierOf(16, true)).toBe(3);
    expect(nextTeraText(9, true)).toContain('権律師');
    expect(nextTeraText(9, false)).toContain('寺の長');
  });
});
