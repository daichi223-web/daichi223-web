import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STAGES, rankFullName } from '../lib/nobleData';
import { joseiOptions } from '../lib/kanshokuJosei';
import type { TeacherId } from '../lib/teachers';
import { PROMOTION_KEYS, TEACHER_PROMOTIONS, pickPromotion } from '../lib/teacherPromotions';
import { JOSEI_PROMOTIONS } from '../lib/teacherPromotionsJoseiData';
import { furiganaParts, kouhiIntroOf, markKouhiSaid, pickKouhiIntro, pickPromotionJosei } from '../lib/teacherPromotionsJosei';

const IDS = Object.keys(TEACHER_PROMOTIONS) as TeacherId[];
// 男性の官人だけに合う言葉（清少納言の「納言」は除く）
const OTOKO = /殿上|昇殿|公卿|上達部|袍|殿方|参議|大臣|(?<!清少)納言|地下/;

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('宮仕えの道の昇進のお祝い', () => {
  it('男性版と同じ先生に台詞がある。后妃になったときは1文、ほかは2文以上', () => {
    expect(Object.keys(JOSEI_PROMOTIONS).sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      const t = JOSEI_PROMOTIONS[id]!;
      for (const k of ['koui', 'judai', 'nyogo', 'chugu'] as const) expect(t[k], `${id}.${k}`).toHaveLength(1);
      for (const k of ['tenjoFirst', 'tenjo', 'kugyoFirst', 'kugyo'] as const) expect(t[k], `${id}.${k}`).toHaveLength(3);
      expect(t.kouhi, id).toHaveLength(2);
    }
  });

  it('どの段のどの職でも、変数が残らず、男性だけの言葉が出ない', () => {
    for (const id of IDS) for (const s of STAGES.slice(1)) for (const o of joseiOptions(s.n)) for (let v = 0; v < 12; v++) {
      const line = pickPromotionJosei({ teacher: id, n: s.n, rank: s.rank, post: o.name, seed: `visit${v}` });
      expect(line, `${id} ${s.n} ${o.name}`).toBeTruthy();
      expect(line!, `${id} ${s.n} ${o.name}`).not.toMatch(/[{}]/);
      expect(line!, `${id} ${s.n} ${o.name}`).not.toMatch(OTOKO);
    }
  });

  it('位が上がったとき、女官には女官の、后妃には后妃の文。中宮に「后妃のまま」の文は出ない', () => {
    const kouhi = (n: number, post: string) => {
      const s = STAGES[n - 1];
      const all = JOSEI_PROMOTIONS.sei!.kouhi.map((x) => x.replace('{位}', rankFullName(s.rank)).replace('{職}', post));
      return all.includes(pickPromotionJosei({ teacher: 'sei', n, rank: s.rank, post, seed: 'a' })!);
    };
    expect(kouhi(9, '更衣')).toBe(true);
    expect(kouhi(9, '掌侍')).toBe(false);
    expect(kouhi(21, '中宮')).toBe(false);
    expect(kouhiIntroOf('中宮', '女御', ['女御'])).toBe('chugu');
  });

  it('后妃になったときの場面：更衣・入内・女御・中宮。1度祝った后妃は祝わない', () => {
    expect(kouhiIntroOf('掌侍', null)).toBeNull();
    expect(kouhiIntroOf('更衣', '女蔵人')).toBe('koui');
    expect(kouhiIntroOf('女御', '典侍')).toBe('judai');
    expect(kouhiIntroOf('女御', '更衣')).toBe('nyogo');
    markKouhiSaid('更衣');
    markKouhiSaid('更衣');
    expect(kouhiIntroOf('更衣', null)).toBeNull();
    expect(kouhiIntroOf('女御', '典侍')).toBe('nyogo');
    expect(kouhiIntroOf('中宮', '尚侍')).toBe('chugu');
  });

  it('台詞の無い先生は null。男性版の文は変わらない', () => {
    expect(pickKouhiIntro('kaguya', 'koui')).toBeNull();
    expect(pickPromotionJosei({ teacher: 'kaguya', n: 8, rank: '従五下', post: '掌侍' })).toBeNull();
    for (const k of PROMOTION_KEYS) expect(TEACHER_PROMOTIONS.sei![k]).toHaveLength(3);
    expect(pickPromotion({ teacher: 'sei', n: 8, rank: '従五下' })).toBeTruthy();
  });

  it('ふりがな：つなげると元の文に戻り、難しい言葉に付く', () => {
    for (const id of IDS) for (const xs of Object.values(JOSEI_PROMOTIONS[id]!)) for (const x of xs) expect(furiganaParts(x).map((p) => p.text).join('')).toBe(x);
    expect(furiganaParts('内命婦ね。').slice(0, 1)).toEqual([{ text: '内命婦', kana: 'ないみょうぶ' }]);
    expect(furiganaParts('地摺の裳。').filter((p) => p.kana)).toEqual([{ text: '地摺', kana: 'じずり' }, { text: '裳', kana: 'も' }]);
  });
});
