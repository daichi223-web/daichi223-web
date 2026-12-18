import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultPostOf, isPostOfStage, planProgress, planPromotions, planReposts, postFor, validateProgress } from '../../api/_rankingInput';
import { STAGES, STAGE_MIN_SCORE } from '../lib/nobleData';
import { JOSEI_STAGES } from '../lib/kanshokuJoseiData';
import { joseiPostNames } from '../lib/kanshokuJosei';
import { postNames } from '../lib/kanshoku';
import { readSyncState, shouldSync, syncRankingProgress } from '../lib/ranking';

vi.mock('../lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } },
}));

const now = Date.parse('2026-12-18T03:00:00Z');
const at = (n: number) => STAGE_MIN_SCORE[n - 1];

describe('サーバー：官職の名の判定', () => {
  it('宮仕えの道の職と后妃は、その段のものだけ通す', () => {
    for (const s of JOSEI_STAGES) for (const name of joseiPostNames(s.n)) {
      expect(isPostOfStage(s.n, name), `${s.n} ${name}`).toBe(true);
      expect(postFor(s.n, name)).toBe(name);
    }
    expect(isPostOfStage(7, '更衣')).toBe(false);
    expect(isPostOfStage(8, '女御')).toBe(false);
    expect(isPostOfStage(19, '中宮')).toBe(false);
    expect(isPostOfStage(0, '女孺')).toBe(false);
    expect(isPostOfStage(22, '尚侍')).toBe(false);
  });
  it('殿上の道の官職の判定は変わらない（名乗れる名はすべて通り、既定も同じ）', () => {
    for (const s of STAGES) {
      for (const name of postNames(s.n)) expect(isPostOfStage(s.n, name), `${s.n} ${name}`).toBe(true);
      expect(postFor(s.n, 'ばか')).toBe(s.post.split('・')[0]);
    }
    expect(isPostOfStage(8, '播磨介')).toBe(false);
  });
  it('姿は決めた2つだけ受け取る', () => {
    const of = (sugata: unknown) => { const v = validateProgress({ score: 1, sugata }, now); return v.ok && v.value.sugata; };
    expect([of('miyazukae'), of('tenjo'), of('x'), of(undefined)]).toEqual(['miyazukae', 'tenjo', null, null]);
  });
});

describe('サーバー：姿を替えたとき・選んでいない端末', () => {
  const cap = 3960;
  it('選んだ姿の名を保つ', () => {
    expect(planProgress({ score: at(8), stageN: 8, post: '少納言' }, { score: at(8), post: '更衣', sugata: 'miyazukae' }, cap)).toMatchObject({ stageN: 8, post: '更衣' });
    expect(planProgress({ score: at(8), stageN: 8, post: '更衣' }, { score: at(8), post: '少納言', sugata: 'tenjo' }, cap)).toMatchObject({ post: '少納言' });
  });
  it('姿を選んでいない端末・古い画面が男性の既定を送っても、控えの女性の名を消さない', () => {
    expect(planProgress({ score: at(8), stageN: 8, post: '更衣' }, { score: at(8), post: '上国守', sugata: null }, cap)).toMatchObject({ post: '更衣', sugata: 'miyazukae' });
    expect(planProgress({ score: at(8), stageN: 8, post: '掌侍' }, { score: at(12), post: '近衛中将' }, cap)).toMatchObject({ stageN: 12, post: '典侍' });
    expect(planProgress({ score: at(13), stageN: 13, post: '更衣' }, { score: at(14), post: '七省卿' }, cap)).toMatchObject({ stageN: 14, post: '女御' });
  });
  it('前の段の行は、もう一方の姿の名だけを直す。いまの段と、すでに合っている行には触らない', () => {
    const done = [{ stage_n: 1, post: '雑任' }, { stage_n: 2, post: null }, { stage_n: 8, post: '命婦' }, { stage_n: 9, post: '播磨守' }, { stage_n: 10, post: '少弁' }];
    const history = [{ n: 1, post: '女孺', atMs: null }, { n: 9, post: '更衣', atMs: null }];
    expect(Object.fromEntries(planReposts(done, 10, 'miyazukae', history))).toEqual({ 女孺: [1], 典書: [2], 更衣: [9] });
    expect(Object.fromEntries(planReposts(done, 10, 'tenjo', [{ n: 8, post: '侍従', atMs: null }]))).toEqual({ 侍従: [8] });
    expect(planReposts([{ stage_n: 2, post: '典書' }], 3, 'tenjo', []).get(defaultPostOf(2))).toEqual([2]);
  });
  it('新しく作る段の行も、その姿の名になる。時刻の決まりは同じ', () => {
    const history = [{ n: 1, post: '雑任', atMs: Date.parse('2026-05-01T00:00:00Z') }];
    const josei = planPromotions(new Map(), 3, '掌蔵', history, now, 'miyazukae');
    const tenjo = planPromotions(new Map(), 3, '大允', history, now);
    expect(josei.map((r) => r.post)).toEqual(['女孺', '典書', '掌蔵']);
    expect(tenjo.map((r) => r.post)).toEqual(['雑任', '少録', '大允']);
    expect(josei.map((r) => r.at)).toEqual(tenjo.map((r) => r.at));
  });
});

describe('端末：進みを送る', () => {
  it('姿を選び直したらすぐ送る。前の形の控え（姿なし）のままなら送らない', () => {
    const st = { at: now, stageN: 8, score: 400, post: '上国守', historySent: true };
    expect(shouldSync(st, { score: 400, stageN: 8, post: '上国守', sugata: null }, now)).toBe(false);
    expect(shouldSync(st, { score: 400, stageN: 8, post: '掌侍', sugata: 'miyazukae' }, now)).toBe(true);
    expect(shouldSync({ ...st, sugata: 'miyazukae', post: '掌侍' }, { score: 400, stageN: 8, post: '掌侍', sugata: 'miyazukae' }, now)).toBe(false);
  });

  describe('送信とサーバーの返事', () => {
    let store: Map<string, string>;
    let sent: Record<string, unknown>[];
    let reply: Record<string, unknown>;
    beforeEach(() => {
      store = new Map();
      sent = [];
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, String(v)),
        removeItem: (k: string) => void store.delete(k),
      });
      vi.stubGlobal('window', { dispatchEvent: () => true });
      vi.stubGlobal('CustomEvent', class { constructor(public type: string) {} });
      vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
        sent.push(JSON.parse(init.body));
        return { ok: true, status: 200, json: async () => reply };
      });
    });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('姿を選んでいない端末は、サーバーの官職が宮仕えの道の名なら、宮仕えの道とその職を引き継ぐ', async () => {
      reply = { ok: true, stageN: 12, post: '女御' };
      expect(await syncRankingProgress(at(12))).toBe('sent');
      expect(sent[0]).toMatchObject({ sugata: null, post: '近衛中将' });
      expect(store.get('kobun.noble.sugata')).toBe('miyazukae');
      expect(JSON.parse(store.get('kobun.noble.chosenPostJosei')!)).toEqual({ 12: '女御' });
      expect(store.has('kobun.noble.chosenPost')).toBe(false);
      expect(readSyncState()).toMatchObject({ sugata: 'miyazukae', post: '女御' });
      // 引き継いだあとは、変わりが無ければ送らない
      expect(await syncRankingProgress(at(12))).toBe('skip');
    });

    it('サーバーが殿上の道の名・返事に官職が無い（古いサーバー）ときは、姿を変えない', async () => {
      reply = { ok: true, stageN: 8, post: '少納言' };
      await syncRankingProgress(at(8));
      reply = { ok: true };
      await syncRankingProgress(at(9));
      expect(sent).toHaveLength(2);
      expect(store.has('kobun.noble.sugata')).toBe(false);
    });

    it('自分で選んだ姿は、サーバーの名で変えない。選び直したときは昇進の記録も新しい姿の名で送る', async () => {
      store.set('kobun.noble.history', JSON.stringify([{ n: 1, timestamp: now }, { n: 8, timestamp: now }]));
      store.set('kobun.ranking.sync', JSON.stringify({ at: Date.now(), stageN: 8, score: at(8), post: '上国守', historySent: true }));
      store.set('kobun.noble.sugata', 'miyazukae');
      reply = { ok: true, stageN: 8, post: '掌侍' };
      expect(await syncRankingProgress(at(8))).toBe('sent');
      expect(sent[0]).toMatchObject({ sugata: 'miyazukae', post: '掌侍', history: [{ n: 1, post: '女孺' }, { n: 8, post: '掌侍' }] });
      store.set('kobun.noble.sugata', 'tenjo');
      await syncRankingProgress(at(8));
      expect(sent[1]).toMatchObject({ sugata: 'tenjo', post: '上国守' });
      expect(store.get('kobun.noble.sugata')).toBe('tenjo');
    });
  });
});
