// 修行の進みの API（api/ranking.ts の shugyo・board・summary と、教員の一覧 api/_teacher_ranking.ts）を、DB だけ偽物にして通しで動かす。
// 偽物の DB は select に書いた列だけを返し、無い列を読み書きすると本物と同じくエラーを返す（投げない）＝031 を流す前と後の両方を試せる
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
          const email = { monk: 'm@example.com', mate: 'f@example.com', sensei: 's@spec.ed.jp', guest: null }[t];
          return email === undefined ? { data: { user: null }, error: { message: 'bad token' } } : { data: { user: { id: t, email, is_anonymous: !email } }, error: null };
        },
      },
    },
  };
});
vi.mock('../../api/_pii.js', () => ({ getEncryptionKey: async () => ({}), decrypt: async (s: string) => s }));
vi.mock('../../api/_requireStaff.js', () => ({ requireStaff: vi.fn(async () => ({ actor: 't' })) }));

import handler from '../../api/ranking';
import { listRankingMembers } from '../../api/_teacher_ranking';

async function call(fn: (req: any, res: any) => unknown, req: Row) {
  let status = 200;
  let body: any;
  const res: any = { setHeader: () => res, status: (s: number) => ((status = s), res), json: (b: unknown) => ((body = b), res) };
  await fn({ headers: {}, query: {}, ...req }, res);
  return { status, body };
}
const get = (who: string, action: string) => call(handler, { method: 'GET', headers: { authorization: `Bearer ${who}` }, query: { action } });
const act = (who: string, body: Row) => call(handler, { method: 'POST', headers: { authorization: `Bearer ${who}` }, body });
const post = (who: string, shugyo: unknown) => act(who, { action: 'shugyo', shugyo });
const list = () => call(listRankingMembers, { method: 'GET' });

const done = (o: Row = {}) => ({ ango: 0, ryugi: 0, dokkyo: 0, shakyo: 0, mae: 0, ...o });
/** 端末が送る進み（gyo.ts の reportOf の形） */
const report = (o: Row = {}) => ({ rev: 20, cur: 'shakyo', prog: 6, goal: 10, ok: 0, day: '2026-12-17', dayN: 8, done: done({ ango: 1 }), ...o });
const monk = () => db.tables.ranking_members.find((r) => r.user_id === 'monk')!;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const member = (id: string, o: Row = {}) => ({
    user_id: id, pid: `p-${id}`, nickname: null, nickname_key: null, visible: true, hidden_by_teacher: false, school: 'KU', grade: 1,
    entry_year: 2026, rank_score: 100, stage_n: 3, post: null, progress_at: '2026-12-17T00:00:00Z', created_at: '2026-12-09T00:00:00Z', updated_at: '2026-12-17T00:00:00Z', ...o,
  });
  const profile = (id: string, o: Row) => ({ id, cohort: 'KU', profile_enc: JSON.stringify(o) });
  db.hasShugyo = true;
  db.broken = false;
  db.log.length = 0;
  db.tables = {
    ranking_members: [member('monk', { visible: false, shugyo: { rev: 0, cur: null, done: done() } }), member('mate')],
    profiles: [profile('monk', { grade: 1, class: 2, number: 5 }), profile('mate', { grade: 1, class: 2, number: 6 }), profile('sensei', { role: 'teacher' })],
  };
});

describe('修行の進みの API', () => {
  it('送った進みが控えられ、本人の板と集計、教員の一覧に同じものが出る', async () => {
    const sent = await post('monk', report());
    expect(sent).toEqual({ status: 200, body: { ok: true, shugyo: report() } });
    expect((await get('monk', 'board')).body.me.shugyo).toEqual(report());
    expect((await get('monk', 'summary')).body).toMatchObject({ shukke: true, shugyo: report() });
    const row = (await list()).body.rows.find((r: Row) => r.pid === 'p-monk');
    expect(row).toMatchObject({ visible: false, cls: 2, num: 5, shugyo: report() });
    expect(row.shugyoAt).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it('ほかの生徒には、出家した人の進みも、組・番号も、user_id も届かない', async () => {
    await post('monk', report());
    for (const action of ['board', 'summary']) {
      const { status, body } = await get('mate', action);
      expect(status).toBe(200);
      const text = JSON.stringify(body);
      expect(text).not.toMatch(/shakyo|ango|p-monk|"cls"|"num"|user_id|@/);
    }
    expect((await get('mate', 'board')).body.people.map((p: Row) => p.pid)).toEqual(['p-mate']);
  });

  it('出家していない人には、前の控えがあっても返さない（還俗した人の画面は位階のまま）', async () => {
    await post('monk', report());
    monk().visible = true;
    expect((await get('monk', 'board')).body.me.shugyo).toBeNull();
    expect((await get('monk', 'summary')).body).toMatchObject({ shukke: false, shugyo: null });
    monk().visible = false;
    expect((await get('monk', 'board')).body.me.shugyo).toEqual(report());
  });

  it('2台の端末：やり遂げた数は種類ごとに大きい方、いまの修行は番号の大きい方が残る', async () => {
    await post('monk', report({ rev: 30, done: done({ ango: 2 }) }));
    const late = await post('monk', report({ rev: 12, cur: null, prog: 0, goal: 0, done: done({ ryugi: 1 }) }));
    expect(late.body.shugyo).toEqual(report({ rev: 30, done: done({ ango: 2, ryugi: 1 }) }));
    expect(monk().shugyo).toEqual(late.body.shugyo);
    const newer = await post('monk', report({ rev: 31, cur: null, prog: 0, goal: 0, done: done({ ango: 2, ryugi: 1, shakyo: 1 }) }));
    expect(newer.body.shugyo).toMatchObject({ rev: 31, cur: null, done: done({ ango: 2, ryugi: 1, shakyo: 1 }) });
  });

  it('前から出家していた人：点数で上がっていた段の分を、はじめて開いたときに1度だけ認める', async () => {
    delete monk().shugyo;
    monk().rank_score = 700; // 点数だけなら9段目
    for (const action of ['summary', 'board']) {
      const { body } = await get('monk', action);
      expect((action === 'board' ? body.me : body).shugyo).toMatchObject({ rev: 0, cur: null, done: done({ mae: 8 }) });
    }
    monk().rank_score = 3960; // あとから点数が増えても、端末が多く言っても、増えない
    expect((await post('monk', report({ done: done({ mae: 15 }) }))).body.shugyo.done).toEqual(done({ mae: 8 }));
    expect((await get('monk', 'board')).body.me.shugyo.done).toEqual(done({ mae: 8 }));
  });

  it('新しく出家した人：点数があっても1段目から。還俗してまた出家したら、前の続きから', async () => {
    const mate = db.tables.ranking_members.find((r) => r.user_id === 'mate')!;
    mate.rank_score = 700;
    const visible = (v: boolean) => act('mate', { action: 'update', visible: v });
    expect((await visible(false)).status).toBe(200);
    expect((await get('mate', 'board')).body.me).toMatchObject({ visible: false, shugyo: { rev: 0, cur: null, done: done() } });
    await post('mate', report());
    await visible(true);
    await visible(false);
    expect((await get('mate', 'board')).body.me.shugyo).toEqual(report());
  });

  it('控えが一時的に読めないときは、「無い」と取り違えて作り直さない', async () => {
    await post('monk', report());
    const before = JSON.stringify(monk());
    db.broken = true;
    expect((await post('monk', report({ rev: 40, done: done() }))).status).toBe(500);
    expect((await get('monk', 'summary')).status).toBe(500);
    expect((await get('monk', 'board')).status).toBe(500);
    expect((await get('mate', 'board')).status).toBe(200); // 出家していない人には関係しない
    expect(JSON.stringify(monk())).toBe(before);
  });

  it('おかしな値は受け取らず、控えも変わらない', async () => {
    await post('monk', report());
    const before = JSON.stringify(monk());
    for (const bad of [null, 'x', [], {}, report({ rev: -1 }), report({ rev: 1.5 }), report({ rev: '3' }), report({ rev: 1e9 }), report({ cur: '<b>' }), report({ cur: ['ango'] }), report({ cur: undefined })])
      expect((await post('monk', bad)).status, JSON.stringify(bad)).toBe(400);
    expect(JSON.stringify(monk())).toBe(before);
  });

  it('余分な鍵と、形の違う値は捨てる。控えが壊れていても受け取れる', async () => {
    monk().shugyo = 'こわれた控え';
    const r = await post('monk', { ...report({ day: '<b>今日</b>', dayN: -4 }), memo: '本文', done: { ...done({ ango: 1, mae: -3, ryugi: 1e9 }), x: 5 } });
    expect(r).toEqual({ status: 200, body: { ok: true, shugyo: report({ day: '', dayN: 0 }) } });
  });

  it('先生・お試し・ログインしていない人は送れない', async () => {
    expect((await post('sensei', report())).status).toBe(403);
    expect((await post('guest', report())).status).toBe(403);
    expect((await post('nobody', report())).status).toBe(401);
    expect(db.tables.ranking_members).toHaveLength(2);
  });

  it('列（031）がまだ無くても、板・集計・教員の一覧は出る。送るのだけ失敗し、中身を返事に出さない', async () => {
    db.hasShugyo = false;
    for (const r of db.tables.ranking_members) delete r.shugyo;
    expect(await get('monk', 'board')).toMatchObject({ status: 200, body: { status: 'joined', me: { visible: false, shugyo: { done: done({ mae: 3 }) } } } });
    expect(await get('monk', 'summary')).toMatchObject({ status: 200, body: { shukke: true } });
    expect((await act('mate', { action: 'update', visible: false })).status).toBe(200); // 出家もできる
    const l = await list();
    expect(l.status).toBe(200);
    expect(l.body.rows.map((r: Row) => r.shugyo)).toEqual([null, null]);
    expect(await post('monk', report())).toEqual({ status: 500, body: { error: 'server error' } });
  });

  it('出家していない人の集計では、修行の問い合わせを足さない', async () => {
    await get('mate', 'summary');
    const mate = db.log.filter((x) => x === 'select ranking_members').length;
    db.log.length = 0;
    await get('monk', 'summary');
    expect(db.log.filter((x) => x === 'select ranking_members').length).toBe(mate + 1);
  });
});
