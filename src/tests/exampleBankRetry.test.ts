/** 用例の読み込み：「無い」と覚えるのはファイルが無いときだけ */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadExampleBank } from '@/lib/exampleBank';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadExampleBank', () => {
  it('通信に失敗しても、次に開いたときに取り直す', async () => {
    const f = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(json({ lemma: 'あはれ', examples: [{ jp: '例' }] }));
    vi.stubGlobal('fetch', f);
    expect(await loadExampleBank('あはれ')).toBeNull();
    expect((await loadExampleBank('あはれ'))?.examples).toHaveLength(1);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('ファイルが無い語は、覚えて取りに行かない', async () => {
    const f = vi.fn().mockResolvedValue(new Response('', { status: 404 }));
    vi.stubGlobal('fetch', f);
    expect(await loadExampleBank('無い語')).toBeNull();
    expect(await loadExampleBank('無い語')).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });
});
