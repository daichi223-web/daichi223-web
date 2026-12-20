import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GYO_KINDS } from '../lib/gyo';
import { SHUGYO_STEPS } from '../lib/shugyo';
import { gyoArt, soArt, soArtNo, yamaArt } from '../lib/shugyoArt';

describe('修行の道の絵', () => {
  it('段が上がっても、前の姿に戻らない（1から5まで全部使う）', () => {
    const nos = SHUGYO_STEPS.map((s) => soArtNo(s.n));
    expect(nos).toEqual([...nos].sort((a, b) => a - b));
    expect(new Set(nos)).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(nos[15]).toBe(5);
  });
  it('使う絵が全部ある', () => {
    const all = [...SHUGYO_STEPS.map((s) => soArt(s.n)), ...GYO_KINDS.map(gyoArt), ...(['dawn', 'day', 'dusk', 'night'] as const).map(yamaArt)];
    for (const f of new Set(all)) expect(existsSync(`public${f}`), f).toBe(true);
  });
});
