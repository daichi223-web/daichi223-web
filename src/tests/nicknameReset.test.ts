// 先生がニックネームを外して匿名に戻す（2026-12-22）。教員の resetRankingNickname と、本人の板・入れ直し（api/ranking.ts）を、DB だけ偽物にして通す。
// 偽物の DB は select に書いた列だけを返し、無い列を読み書きすると本物と同じくエラーを返す＝034 を流す前と後の両方を試せる
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nicknameKey } from '../lib/rankingRules';

type Row = Record<string, any>;
const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, any>[]>, has034: true, broken: false, log: [] as string[] }));

vi.mock('../../api/_supabaseAdmin.js', () => {
  const NEW = ['nickname_reset_at', 'nickname_reset_keys'];
  const topCols = (s: string) => s.replace(/\([^)]*\)/g, '').split(',').map((c) => c.trim().replace(/!inner$/, '')).filter(Boolean);
  const from = (table: string) => {
    const where: ((r: Row) => boolean)[] = [];
    let op: 'select' | 'update' | 'insert' | 'upsert' | 'delete' = 'select';
    let cols: string[] | null = null;
    let payload: any = null;
    let range: [number, number] | null = null;
    const missing = (names: string[]) => (table === 'ranking_members' && !db.has034 ? names.find((c) => NEW.includes(c)) : undefined);
    const run = (): { data: any; error: any } => {
      db.log.push(`${op} ${table}`);
      const rows = (db.tables[table] ??= []);
      const bad = missing([...(cols ?? []), ...(op === 'select' ? [] : Object.keys(payload ?? {}))]);
      if (bad) return { data: null, error: { code: op === 'select' ? '42703' : 'PGRST204', message: `column ranking_members.${bad} does not exist` } };
      if (db.broken && op === 'select' && cols?.includes('nickname_reset_keys')) return { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
      const hit = rows.filter((r) => where.every((w) => w(r)));
      if (op === 'update') hit.forEach((r) => Object.assign(r, JSON.parse(JSON.stringify(payload))));
      if (op === 'insert' || op === 'upsert') for (const p of [payload].flat()) if (op === 'insert' || !rows.some((r) => r.user_id && r.user_id === p.user_id)) rows.push({ ...p });
      const out = (op === 'select' || op === 'update' ? hit : [payload].flat().filter(Boolean)).map((r: Row) => (cols ? Object.fromEntries(cols.map((c) => [c, r[c] ?? null])) : r));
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
          const email = { taro: 't@st.spec.ed.jp', hana: 'h@st.spec.ed.jp' }[t];
          return email === undefined ? { data: { user: null }, error: { message: 'bad token' } } : { data: { user: { id: t, email, is_anonymous: !email } }, error: null };
        },
      },
    },
  };
});
vi.mock('../../api/_pii.js', () => ({ getEncryptionKey: async () => ({}), decrypt: async (s: string) => s }));
vi.mock('../../api/_requireStaff.js', () => ({ requireStaff: vi.fn(async () => ({ actor: 't' })) }));

import handler from '../../api/ranking';
import { listRankingMembers, resetRankingNickname } from '../../api/_teacher_ranking';

async function call(fn: (req: any, res: any) => unknown, req: Row) {
  let status = 200;
  let body: any;
  const res: any = { setHeader: () => res, status: (s: number) => ((status = s), res), json: (b: unknown) => ((body = b), res) };
  await fn({ headers: {}, query: {}, ...req }, res);
  return { status, body };
}
const get = (who: string, action: string) => call(handler, { method: 'GET', headers: { authorization: `Bearer ${who}` }, query: { action } });
const act = (who: string, body: Row) => call(handler, { method: 'POST', headers: { authorization: `Bearer ${who}` }, body });
const list = () => call(listRankingMembers, { method: 'GET' });
const reset = (pid: unknown, nickname: unknown = BAD) => call(resetRankingNickname, { method: 'POST', body: { pid, nickname } });

const P_TARO = '00000000-0000-4000-8000-000000000001';
const P_HANA = '00000000-0000-4000-8000-000000000002';
const taro = () => db.tables.ranking_members.find((r) => r.user_id === 'taro')!;
const BAD = 'わるいなまえ';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const member = (id: string, pid: string, o: Row = {}) => ({
    user_id: id, pid, nickname: null, nickname_key: null, visible: true, hidden_by_teacher: false, school: 'KU', grade: 1,
    entry_year: 2026, rank_score: 100, stage_n: 3, post: null, progress_at: '2026-12-17T00:00:00Z', created_at: `2026-12-09T00:00:0${pid.slice(-1)}Z`, updated_at: '2026-12-17T00:00:00Z',
    shugyo: null, shugyo_at: null, nickname_reset_at: null, nickname_reset_keys: null, ...o,
  });
  const profile = (id: string, o: Row) => ({ id, cohort: 'KU', profile_enc: JSON.stringify(o) });
  db.has034 = true;
  db.broken = false;
  db.log.length = 0;
  db.tables = {
    ranking_members: [member('taro', P_TARO, { nickname: BAD, nickname_key: nicknameKey(BAD) }), member('hana', P_HANA, { nickname: 'はな', nickname_key: nicknameKey('はな') })],
    profiles: [profile('taro', { grade: 1, class: 2, number: 5 }), profile('hana', { grade: 1, class: 2, number: 6 })],
  };
});

describe('先生がニックネームを外して匿名に戻す', () => {
  it('外すと匿名になり、一覧には残る。本人の板に「外された」の印、ほかの生徒には匿名の名前で出る', async () => {
    expect((await reset(P_TARO)).status).toBe(200);
    expect(taro()).toMatchObject({ nickname: null, nickname_key: null, nickname_reset_keys: [nicknameKey(BAD)], hidden_by_teacher: false, visible: true });
    expect(taro().nickname_reset_at).toMatch(/^20\d\d-/);

    const mine = (await get('taro', 'board')).body;
    expect(mine.me).toMatchObject({ named: false, nicknameReset: true, hiddenByTeacher: false });
    expect(mine.me.nickname).toMatch(/^匿名/);

    const others = (await get('hana', 'board')).body;
    const seen = others.people.find((p: Row) => p.pid === P_TARO);
    expect(seen.nickname).toMatch(/^匿名/);
    expect(JSON.stringify(others)).not.toContain(BAD);
    expect(JSON.stringify(others)).not.toContain('nickname_reset');
    expect(others.me.nicknameReset).toBe(false);

    const row = (await list()).body.rows.find((r: Row) => r.pid === P_TARO);
    expect(row.nickname).toBeNull();
    expect(row.nicknameResetAt).toBe(taro().nickname_reset_at);
  });

  it('本人は同じ名前（大小・全半角・空白ちがいを含む）を入れ直せない。ほかの名前は入り、印が消える', async () => {
    await reset(P_TARO);
    const same = await act('taro', { action: 'update', nickname: BAD });
    expect(same.status).toBe(409);
    expect(same.body.error).toContain('先生が外しました');
    expect((await act('taro', { action: 'update', nickname: ` ${BAD} ` })).status).toBe(409);
    expect(taro().nickname).toBeNull();

    expect((await act('taro', { action: 'update', nickname: 'たろう' })).status).toBe(200);
    expect(taro()).toMatchObject({ nickname: 'たろう', nickname_reset_at: null, nickname_reset_keys: [nicknameKey(BAD)] });
    expect((await get('taro', 'board')).body.me).toMatchObject({ named: true, nicknameReset: false });
    expect((await list()).body.rows.find((r: Row) => r.pid === P_TARO).nicknameResetAt).toBeNull();
    // 入れ直したあとも、外された名前には戻せない
    expect((await act('taro', { action: 'update', nickname: BAD })).status).toBe(409);
    expect(taro().nickname).toBe('たろう');
  });

  it('外されていない人の名前の変更は今までどおり（印の列に触れない）', async () => {
    expect((await act('hana', { action: 'update', nickname: 'はなこ' })).status).toBe(200);
    const hana = db.tables.ranking_members.find((r) => r.user_id === 'hana')!;
    expect(hana).toMatchObject({ nickname: 'はなこ', nickname_reset_at: null, nickname_reset_keys: null });
  });

  it('先生が確かめた名前のときだけ外す。本人がもう変えていたら外さない（もう外れている人も同じ）', async () => {
    // 先生の一覧が古く、本人は別の名前に変えている
    expect((await act('taro', { action: 'update', nickname: 'たろう' })).status).toBe(200);
    const stale = await reset(P_TARO, BAD);
    expect(stale.status).toBe(409);
    expect(stale.body.error).toContain('変えています');
    expect(taro()).toMatchObject({ nickname: 'たろう', nickname_reset_at: null, nickname_reset_keys: null });
    // いまの名前を確かめてからなら外せる。もう外れている人をもう一度外しても変わらない
    expect((await reset(P_TARO, 'たろう')).status).toBe(200);
    const at = taro().nickname_reset_at;
    expect((await reset(P_TARO, 'たろう')).status).toBe(409);
    expect(taro().nickname_reset_at).toBe(at);
  });

  it('pid・名前がおかしい、いない人は断る', async () => {
    expect((await reset('x')).status).toBe(400);
    expect((await reset(undefined)).status).toBe(400);
    expect((await reset(P_HANA, '')).status).toBe(400);
    expect((await reset(P_HANA, undefined as unknown as string)).status).toBe(409); // 既定の BAD ＝ いまの名前とちがう
    expect((await call(resetRankingNickname, { method: 'POST', body: { pid: P_HANA } })).status).toBe(400);
    expect((await reset('00000000-0000-4000-8000-00000000000f')).status).toBe(404);
    expect((await call(resetRankingNickname, { method: 'GET', body: { pid: P_HANA, nickname: 'はな' } })).status).toBe(405);
    expect(db.tables.ranking_members.find((r) => r.user_id === 'hana')!.nickname).toBe('はな');
  });

  it('かな・カナ・記号・長音のちがいでは入れ直せない。字を足した名前は通る', async () => {
    await reset(P_TARO);
    for (const v of ['ワルイナマエ', 'ﾜﾙｲﾅﾏｴ', 'わるいなまえ。', 'わるい・なまえ', 'わるいなまえー', 'わるいなまえ!', 'ＷＡＲＵ']) {
      const r = await act('taro', { action: 'update', nickname: v });
      if (v === 'ＷＡＲＵ') expect(r.status).toBe(200);
      else expect([v, r.status]).toEqual([v, 409]);
    }
    expect((await act('taro', { action: 'update', nickname: 'わるいなまえ2' })).status).toBe(200);
  });

  it('外された名前は、2つ目を外されたあとも入れ直せない', async () => {
    await reset(P_TARO);
    expect((await act('taro', { action: 'update', nickname: 'べつのなまえ' })).status).toBe(200);
    expect((await reset(P_TARO, 'べつのなまえ')).status).toBe(200);
    expect(taro().nickname_reset_keys).toEqual([nicknameKey(BAD), nicknameKey('べつのなまえ')]);
    expect((await act('taro', { action: 'update', nickname: BAD })).status).toBe(409);
    expect((await act('taro', { action: 'update', nickname: 'べつのなまえ' })).status).toBe(409);
    // 同じ名前をもう一度外されても、控えは増えない
    expect((await act('taro', { action: 'update', nickname: 'みっつめ' })).status).toBe(200);
    taro().nickname_reset_keys = [nicknameKey('みっつめ'), nicknameKey(BAD)];
    expect((await reset(P_TARO, 'みっつめ')).status).toBe(200);
    expect(taro().nickname_reset_keys).toEqual([nicknameKey(BAD), nicknameKey('みっつめ')]);
  });

  it('控えを読めないときは、名前を入れさせない（外された名前を通さない）。板は出す', async () => {
    await reset(P_TARO);
    db.broken = true;
    expect((await act('taro', { action: 'update', nickname: BAD })).status).toBe(500);
    expect((await act('taro', { action: 'update', nickname: 'たろう' })).status).toBe(500);
    expect(taro().nickname).toBeNull();
    const b = await get('taro', 'board');
    expect(b.status).toBe(200);
    expect(b.body.me.nicknameReset).toBe(false);
  });

  it('列（034）がまだ無くても、板・一覧・名前の変更は今までどおり動く。外す操作だけ失敗し、名前は残る', async () => {
    db.has034 = false;
    const b = await get('taro', 'board');
    expect(b.status).toBe(200);
    expect(b.body.me.nicknameReset).toBe(false);
    expect((await list()).body.rows).toHaveLength(2);
    expect((await act('hana', { action: 'update', nickname: 'はなこ' })).status).toBe(200);
    const r = await reset(P_TARO);
    expect(r.status).toBe(500);
    expect(r.body.error).toContain('準備');
    expect(taro().nickname).toBe(BAD);
    // 匿名の人の板も出る（印の問い合わせが失敗しても）
    expect((await act('hana', { action: 'update', nickname: null })).status).toBe(200);
    expect((await get('hana', 'board')).body.me).toMatchObject({ named: false, nicknameReset: false });
  });
});
