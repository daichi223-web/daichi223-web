/**
 * 先生の画面の組・番号は、招待した先生（自分の学校だけ）と、同じ端末で教員画面にログインしている人にだけ返す。
 * DB だけを偽物にして、api/ranking の板を通しで読む
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, any>;
const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, any>[]>, hasShugyo: true, broken: false, log: [] as string[] }));

vi.mock('../../api/_supabaseAdmin.js', () => {
  const NEW = ['shugyo', 'shugyo_at'];
  const topCols = (s: string) => s.replace(/\([^)]*\)/g, '').split(',').map((c) => c.trim().replace(/!inner$/, '')).filter(Boolean);
  const from = (table: string) => {
    const where: ((r: Row) => boolean)[] = [];
    let op: 'select' | 'update' | 'insert' | 'upsert' | 'delete' = 'select';
    let cols: string[] | null = null;
    let payload: any = null;
    let range: [number, number] | null = null;
    const missing = (names: string[]) => (table === 'ranking_members' && !db.hasShugyo ? names.find((c) => NEW.includes(c)) : undefined);
    const run = (): { data: any; error: any } => {
      db.log.push(`${op} ${table}`);
      const rows = (db.tables[table] ??= []);
      const bad = missing([...(cols ?? []), ...(op === 'select' ? [] : Object.keys(payload ?? {}))]);
      if (bad) return { data: null, error: { code: op === 'select' ? '42703' : 'PGRST204', message: `column ranking_members.${bad} does not exist` } };
      if (db.broken && op === 'select' && cols?.join() === 'shugyo') return { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
      const hit = rows.filter((r) => where.every((w) => w(r)));
      if (op === 'update') hit.forEach((r) => Object.assign(r, JSON.parse(JSON.stringify(payload))));
      if (op === 'insert' || op === 'upsert') for (const p of [payload].flat()) if (op === 'insert' || !rows.some((r) => r.user_id && r.user_id === p.user_id)) rows.push({ ...p });
      const out = (op === 'select' ? hit : [payload].flat().filter(Boolean)).map((r: Row) => (cols ? Object.fromEntries(cols.map((c) => [c, r[c] ?? null])) : r));
      return { data: JSON.parse(JSON.stringify(range ? out.slice(range[0], range[1] + 1) : out)), error: null };
    };
    const q: any = {
      select: (c: string) => ((cols = topCols(c)), q),
      update: (p: Row) => ((op = 'update'), (payload = p), q),
      insert: (p: Row) => ((op = 'insert'), (payload = p), q),
      upsert: (p: Row) => ((op = 'upsert'), (payload = p), q),
      delete: () => ((op = 'delete'), q),
      eq: (c: string, v: unknown) => (c.includes('.') || where.push((r) => r[c] === v), q),
      neq: (c: string, v: unknown) => (where.push((r) => r[c] !== v), q),
      is: (c: string, v: null) => (where.push((r) => (r[c] ?? null) === v), q),
      in: (c: string, v: unknown[]) => (where.push((r) => v.includes(r[c])), q),
      not: (c: string) => (where.push((r) => r[c] != null), q),
      match: () => q,
      order: () => q,
      limit: () => q,
      range: (a: number, b: number) => ((range = [a, b]), q),
      maybeSingle: async () => {
        const r = run();
        return r.error ? r : { data: r.data[0] ?? null, error: null };
      },
      then: (ok: (v: unknown) => unknown, ng: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, ng),
    };
    return q;
  };
  return {
    supabaseAdmin: {
      from,
      rpc: async (name: string) => ({ data: name === 'ranking_score_cap' ? 3960 : [], error: null }),
      auth: {
        getUser: async (t: string) => {
          const email = { 'uw-teacher': 'a@spec.ed.jp', stopped: 'b@spec.ed.jp', 'ku-teacher': 'c@spec.ed.jp', self: 'd@example.com' }[t];
          return email === undefined ? { data: { user: null }, error: { message: 'bad token' } } : { data: { user: { id: t, email, is_anonymous: !email } }, error: null };
        },
      },
    },
  };
});
vi.mock('../../api/_pii.js', () => ({ getEncryptionKey: async () => ({}), decrypt: async (s: string) => s }));
vi.stubEnv('ADMIN_VIEW_TOKEN', 'owner-token');

import handler from '../../api/ranking';
import { logoutAdmin } from '@/lib/adminSession';
import { readBoardCache } from '@/lib/ranking';
import { STORAGE_KEYS } from '@/lib/storageKeys';

const profile = (id: string, cohort: string, o: Row) => ({ id, cohort, profile_enc: JSON.stringify(o) });
const member = (user_id: string, school: string) => ({
  user_id, pid: `p-${user_id}`, school, grade: 1, entry_year: 2026, nickname: null, nickname_key: null, stage: 1, score: 0, post: null, kasane: null, sugata: null,
  visible: true, hidden_by_teacher: false, kuro: false, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z',
});
async function board(who: string, headers: Row = {}) {
  let body: any;
  const res: any = { setHeader: () => res, status: () => res, json: (b: unknown) => ((body = b), res) };
  await handler({ method: 'GET', headers: { authorization: `Bearer ${who}`, ...headers }, query: { action: 'board', grade: '1' } } as any, res);
  return body;
}
const numbers = async (who: string, headers?: Row) => (await board(who, headers)).people.map((p: Row) => [p.cls, p.num]);

beforeEach(() => {
  db.tables = {
    profiles: [
      profile('st-ku', 'default', { grade: 1, class: 3, number: 12, role: 'student' }),
      profile('st-uw', 'nishi', { grade: 1, class: 5, number: 7, role: 'student' }),
      profile('uw-teacher', 'nishi', { role: 'teacher' }),
      profile('stopped', 'nishi', { role: 'teacher' }),
      profile('ku-teacher', 'default', { role: 'teacher' }),
      profile('self', 'default', { role: 'teacher' }),
    ],
    ranking_members: [member('st-ku', 'KU'), member('st-uw', 'UW')],
    staff_access: [
      { user_id: 'uw-teacher', cohort: 'nishi', active: true },
      { user_id: 'stopped', cohort: 'nishi', active: false },
    ],
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('先生の画面の組・番号', () => {
  it('招待した先生は、自分の学校の生徒の組・番号が見える', async () => {
    expect(await numbers('uw-teacher')).toEqual([[5, 7]]);
  });
  it('招待の無い先生・止めた先生・プロフィールに先生と書いただけの人には、板だけを返す', async () => {
    for (const who of ['ku-teacher', 'self', 'stopped']) expect(await numbers(who), who).toEqual([[null, null]]);
  });
  it('同じ端末で教員画面にログインしていれば見える。Cookie の値が違えば見えない。ヘッダーの鍵では見えない', async () => {
    expect(await numbers('ku-teacher', { cookie: 'a=1; admin_session=owner-token' })).toEqual([[3, 12]]);
    expect(await numbers('ku-teacher', { cookie: 'admin_session=other' })).toEqual([[null, null]]);
    expect(await numbers('ku-teacher', { 'x-admin-token': 'owner-token' })).toEqual([[null, null]]);
  });
  it('全校の管理者のアカウントなら、共通のログインが無くても見える', async () => {
    db.tables.staff_owners = [{ user_id: 'ku-teacher' }];
    expect(await numbers('ku-teacher')).toEqual([[3, 12]]);
  });
  it('端末に残った前の控え（先生の板）は使わずに消す。生徒の板はそのまま使う', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    const put = (o: Row) => store.set(STORAGE_KEYS.rankingBoardCache, JSON.stringify({ at: Date.now(), grade: null, ...o }));
    put({ board: { status: 'viewer', people: [{ cls: 1, num: 2 }] } });
    expect(readBoardCache()).toBeNull();
    expect(store.size).toBe(0);
    put({ v: 2, board: { status: 'viewer', people: [] } });
    expect(readBoardCache()?.status).toBe('viewer');
    put({ board: { status: 'joined', people: [] } });
    expect(readBoardCache()?.status).toBe('joined');
  });
  it('教員画面からログアウトすると、組・番号の入った控えも端末から消える', async () => {
    const store = new Map<string, string>([['ADMIN_VIEW_TOKEN', 'x'], [STORAGE_KEYS.rankingBoardCache, '{}']]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, removeItem: (k: string) => store.delete(k) });
    vi.stubGlobal('fetch', async () => ({ ok: true }));
    await logoutAdmin();
    expect([...store.keys()]).toEqual([]);
  });
});
