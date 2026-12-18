import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { JOSEI_PORTRAITS_READY, joseiArtKey, joseiPortraitSrc, portraitForStage } from '../lib/nobleData';
import { JOSEI_KOUHI_DISPLAY } from '../lib/kanshokuJoseiData';
import { JOSEI_PORTRAIT_FACES, STAGE_COUNT, faceFor, faceThumbSrc } from '../lib/portraitFaces';
import { PORTRAIT_TONES } from '../lib/portraitTone';

const ROOT = resolve(__dirname, '../..');
const KEYS = [...Array.from({ length: STAGE_COUNT }, (_, i) => joseiArtKey(i + 1)), ...Object.keys(JOSEI_KOUHI_DISPLAY).map((p) => joseiArtKey(8, p))];

describe('宮仕えの道の肖像（21段と后妃3つ）', () => {
  it('24枚ぶんの原画・縮小版・丸い顔・顔の位置がそろう', () => {
    expect(JOSEI_PORTRAITS_READY).toBe(true);
    expect(new Set(KEYS).size).toBe(24);
    expect(Object.keys(JOSEI_PORTRAIT_FACES).sort()).toEqual([...KEYS].sort());
    for (const key of KEYS) {
      const w1200 = joseiPortraitSrc(key, 1200);
      const files = [`public${w1200}`, `public${joseiPortraitSrc(key, 480)}`, `public${faceThumbSrc('yuru', 1, key)}`, `assets-src${w1200.replace('-w1200', '')}`];
      for (const f of files) {
        expect(existsSync(resolve(ROOT, f)), f).toBe(true);
        expect(readFileSync(resolve(ROOT, f)).toString('ascii', 8, 12), f).toBe('WEBP');
      }
      expect(statSync(resolve(ROOT, files[2])).size, files[2]).toBeLessThan(20 * 1024);
      const face = JOSEI_PORTRAIT_FACES[key];
      for (const v of [face.cx, face.cy, face.d]) expect(v > 0 && v < 100, key).toBe(true);
    }
  });

  it('どの画風でも女性のゆるりの絵。后妃を名乗る段では、その后妃の絵', () => {
    for (const tone of PORTRAIT_TONES) {
      expect(portraitForStage(8, tone, 'miyazukae', '掌侍')).toMatchObject({
        src: '/portraits/josei-yuru-stage-08-w1200.webp', thumb: '/portraits/josei-yuru-stage-08-w480.webp', fromN: 8, toN: 8,
      });
      expect(portraitForStage(8, tone, 'miyazukae', '更衣').src).toBe('/portraits/josei-yuru-koui-w1200.webp');
      expect(portraitForStage(16, tone, 'miyazukae', '女御').thumb).toBe('/portraits/josei-yuru-nyogo-w480.webp');
      expect(portraitForStage(21, tone, 'miyazukae', '中宮').src).toBe('/portraits/josei-yuru-chugu-w1200.webp');
      expect(faceThumbSrc(tone, 8, 'koui')).toBe('/portraits/face/josei-koui.webp');
      expect(faceFor(tone, 8, '08')).toBe(JOSEI_PORTRAIT_FACES['08']);
    }
    expect(faceThumbSrc('yuru', 22, '01')).toBeNull();
  });

  it('殿上の道の絵は変わらない', () => {
    const prefix = { sharp: '', yuru: 'yuru-', pop: 'pop-', miyabi: 'miyabi-' } as const;
    for (const tone of PORTRAIT_TONES) {
      for (let n = 1; n <= STAGE_COUNT; n++) {
        const nn = String(n).padStart(2, '0');
        for (const p of [portraitForStage(n, tone), portraitForStage(n, tone, 'tenjo', '更衣')]) {
          expect(p.src).toBe(`/portraits/${prefix[tone]}stage-${nn}-w1200.webp`);
          expect(p.thumb).toBe(`/portraits/${prefix[tone]}stage-${nn}-w480.webp`);
        }
        expect(faceThumbSrc(tone, n, null)).toBe(`/portraits/face/${tone}-${nn}.webp`);
      }
    }
  });
});
