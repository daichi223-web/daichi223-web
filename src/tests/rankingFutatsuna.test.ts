import { describe, it, expect } from 'vitest';
import { MAE_WORDS, ATO_WORDS, ownsMae, ownsAto, parseFutatsuna, saveFutatsuna, checkFutatsuna, futatsunaText, maeHow } from '../lib/rankingFutatsuna';
import { STAGES } from '../lib/nobleData';
import { KANSHOKU_STAGE_POSTS } from '../lib/kanshokuData';

const mae = (id: string) => MAE_WORDS.find((w) => w.id === id)!;
const ato = (id: string) => ATO_WORDS.find((w) => w.id === id)!;

describe('二つ名', () => {
  it('id は重ならず、控えの形（| で分ける）に使える', () => {
    for (const list of [MAE_WORDS, ATO_WORDS]) {
      expect(new Set(list.map((w) => w.id)).size).toBe(list.length);
      for (const w of list) expect(w.id).toMatch(/^[a-z]+$/);
    }
  });
  it('はじめの言葉は全員が前後3つずつ持つ', () => {
    expect(MAE_WORDS.filter((w) => ownsMae(w, undefined)).map((w) => w.text)).toEqual(['をかしき', 'ゆかしき', 'つれづれなる']);
    expect(ATO_WORDS.filter((w) => ownsAto(w, 1)).map((w) => w.text)).toEqual(['人', '若人', '旅人']);
  });
  it('前の言葉は称号の色以上、後ろの言葉は段以上でもらう', () => {
    const gin = [{ kind: 'ichi', tier: 2 }];
    expect(['tokimeku', 'kashikoki', 'arigataki', 'hikaru'].map((id) => ownsMae(mae(id), gin))).toEqual([true, true, true, false]);
    expect(ownsMae(mae('imamekashiki'), gin)).toBe(false);
    expect(ownsMae(mae('kumanaki'), [{ kind: 'tsuki', tier: 4 }])).toBe(true);
    expect([2, 3, 20, 21].map((n) => [ownsAto(ato('utayomi'), n), ownsAto(ato('kimi'), n)])).toEqual([[false, false], [true, false], [true, false], [true, true]]);
    expect(ATO_WORDS.every((w) => w.stageN >= 1 && w.stageN <= STAGES.length)).toBe(true);
  });
  it('名前の下に出すのは、選んだ言葉を両方持っているときだけ', () => {
    expect(futatsunaText({ mae: 'yukashiki', ato: 'tabibito' }, undefined, 1)).toBe('ゆかしき旅人');
    expect(futatsunaText({ mae: 'hikaru', ato: 'kimi' }, [{ kind: 'ichi', tier: 3 }], 21)).toBe('光る君');
    expect(futatsunaText({ mae: 'hikaru', ato: 'kimi' }, [{ kind: 'ichi', tier: 3 }], 20)).toBeNull();
    expect(futatsunaText({ mae: 'hikaru', ato: 'hito' }, [], 21)).toBeNull();
    expect(futatsunaText(null, [], 21)).toBeNull();
  });
  it('控えと入力の検査', () => {
    expect(parseFutatsuna(saveFutatsuna({ mae: 'wokashiki', ato: 'hito' }))).toEqual({ mae: 'wokashiki', ato: 'hito' });
    expect([parseFutatsuna('x|hito'), parseFutatsuna('wokashiki'), parseFutatsuna('wokashiki|hito|x'), parseFutatsuna(null)]).toEqual([null, null, null, null]);
    expect(checkFutatsuna(null)).toEqual({ ok: true, value: null });
    expect(checkFutatsuna({ mae: 'wokashiki', ato: 'hito' })).toEqual({ ok: true, value: { mae: 'wokashiki', ato: 'hito' } });
    expect([checkFutatsuna({ mae: 'wokashiki' }).ok, checkFutatsuna('wokashiki|hito').ok, checkFutatsuna({ mae: 'a|b', ato: 'hito' }).ok]).toEqual([false, false, false]);
  });
  it('後ろの言葉は、位階の官職の名と重ならない', () => {
    const posts = new Set([...STAGES.flatMap((s) => s.post.split('・')), ...Object.values(KANSHOKU_STAGE_POSTS).flatMap((l) => l.map((p) => p.name))]);
    expect(ATO_WORDS.filter((w) => posts.has(w.text))).toEqual([]);
  });
  it('もらい方の説明', () => {
    expect([maeHow(mae('wokashiki')), maeHow(mae('hikaru')), maeHow(mae('nonoshiru')), maeHow(mae('mameyakanaru'))]).toEqual(['はじめから', '金の称号「一の人」', '称号「名勝負」', '称号「百度」か「千度」']);
  });
});
