import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { YAMA_ART } from '../lib/shugyoArt';

it('修行の道の山の絵がある', () => {
  expect(existsSync(`public${YAMA_ART}`)).toBe(true);
});
