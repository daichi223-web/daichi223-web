// 共用の端末で人が替わるとき（ログイン・ログアウト・登録）に、前の人の「みんなの頑張り」・出家の印・修行の記録を引き継がないこと
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '../lib/storageKeys';
import { linkEmailPassword, loadShukke, signInWithPassword, signOutToAnonymous } from '../lib/auth';

const mem = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
  },
  window: { dispatchEvent: () => true, location: { origin: 'http://x' } },
});

const net = vi.hoisted(() => ({ log: [] as string[], summary: null as unknown, gyoWhenSent: null as string | null }));
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      signInWithPassword: async () => (net.log.push('login'), { error: null }),
      updateUser: async () => ({ error: null }),
      refreshSession: async () => ({}),
      signOut: async () => void net.log.push('logout'),
    },
  },
}));
vi.mock('../lib/anonAuth', () => ({ ensureAnonSession: async () => null, resetAnonSessionCache: () => undefined }));
vi.mock('../lib/profile', () => ({ clearProfileCache: () => undefined }));
vi.mock('../lib/schools', () => ({ DOMAIN_HINT: '', emailDomainOk: () => true }));
vi.mock('../lib/ranking', () => ({
  fetchHomeSummary: async () => {
    net.log.push('summary');
    localStorage.setItem('kobun.ranking.homeSummary', JSON.stringify({ at: 1, summary: net.summary })); // 本物も読んだものを覚える
    return net.summary;
  },
  maybeSyncShugyo: async () => {
    net.gyoWhenSent = localStorage.getItem('kobun.shugyo.gyo');
    net.log.push('shugyo');
  },
}));

/** 前の人（先生か、出家していた生徒）が残していくもの */
const KEYS = ['rankingBoardCache', 'rankingHomeSummary', 'rankingIneligible', 'rankingShukke', 'rankingShugyoSent', 'shugyoGyo'] as const;
const left = () => KEYS.filter((k) => mem.has(STORAGE_KEYS[k]));
const monk = { kind: 'student', shukke: true, shugyo: { rev: 5, cur: 'dokkyo', prog: 3, goal: 15, ok: 0, day: '', dayN: 0, done: { ango: 1, ryugi: 0, dokkyo: 0, shakyo: 0, mae: 2 } } };

beforeEach(() => {
  mem.clear();
  for (const k of KEYS) mem.set(STORAGE_KEYS[k], k === 'rankingShukke' ? '1' : '"前の人"');
  Object.assign(net, { log: [], summary: null, gyoWhenSent: null });
});

describe('人が替わるとき', () => {
  it('ログイン：前の人の分を消し、出家している人なら、ホームを開く前に印と修行の続きがそろう', async () => {
    net.summary = monk;
    expect(await signInWithPassword('a@example.com', 'secret1')).toEqual({ ok: true });
    await vi.dynamicImportSettled();
    expect(mem.get(STORAGE_KEYS.rankingShukke)).toBe('1');
    expect(JSON.parse(mem.get(STORAGE_KEYS.shugyoGyo)!)).toMatchObject({ rev: 5, cur: { k: 'dokkyo' }, cnt: { dokkyo: 3 } });
    expect(mem.has(STORAGE_KEYS.rankingIneligible)).toBe(false);
  });
  it('ログイン：出家していない人には、印も修行の記録も残らない', async () => {
    net.summary = { ...monk, shukke: false, shugyo: null };
    await signInWithPassword('a@example.com', 'secret1');
    await vi.dynamicImportSettled();
    expect(left()).toEqual(['rankingHomeSummary']); // この人の分として読んだもの
  });
  it('組・番号の登録がまだの人：「出せない」とは覚えない（登録したあとすぐ読み直せる）', async () => {
    await loadShukke();
    expect(mem.has(STORAGE_KEYS.rankingHomeSummary)).toBe(false);
  });
  it('登録：前の人の分を消す', async () => {
    await linkEmailPassword('a@example.com', 'secret1');
    expect(left()).toEqual([]);
  });
  it('ログアウト：出家している人の進みを控えてから消す。出家していなければ送らない', async () => {
    await signOutToAnonymous();
    expect(net.log).toEqual(['shugyo', 'logout']);
    expect(net.gyoWhenSent).toBe('"前の人"');
    expect(left()).toEqual([]);
    net.log = [];
    await signOutToAnonymous();
    expect(net.log).toEqual(['logout']);
  });
});
