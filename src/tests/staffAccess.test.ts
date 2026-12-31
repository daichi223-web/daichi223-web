// 管理画面の権限（docs/staff-access-design.md）。全校の人・学校の先生・権限の無い人で、教員 API の全操作を通しで呼ぶ。
// DB と本人確認だけを偽物にし、ハンドラと束ね口は本物を使う。
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, any>;
const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, any>[]>, writes: [] as string[], reads: [] as string[], rpc: [] as { name: string; args: any }[], broken: false }));

vi.mock('../../api/_supabaseAdmin.js', () => {
  const from = (table: string) => {
    const where: ((r: Row) => boolean)[] = [];
    let op = 'select';
    let payload: any = null;
    let single = false;
    const run = () => {
      if (db.broken && table === 'staff_access') return { data: null, error: { message: 'relation "staff_access" does not exist' } };
      (op === 'select' ? db.reads : db.writes).push(`${op} ${table}`);
      const rows = (db.tables[table] ??= []);
      const hit = rows.filter((r) => where.every((w) => w(r)));
      if (op === 'update') hit.forEach((r) => Object.assign(r, payload));
      if (op === 'delete') db.tables[table] = rows.filter((r) => !hit.includes(r));
      if (op === 'insert' || op === 'upsert') rows.push(...[payload].flat());
      const out = structuredClone(op === 'insert' || op === 'upsert' ? [payload].flat() : hit);
      return { data: single ? out[0] ?? null : out, error: null, count: out.length };
    };
    const q: any = new Proxy({} as Row, {
      get: (_t, k: string) => {
        if (k === 'then') return (ok: any, ng: any) => Promise.resolve().then(run).then(ok, ng);
        return (a: any, b: any) => {
          if (['update', 'insert', 'upsert', 'delete'].includes(k)) [op, payload] = [k, a];
          if (k === 'eq') where.push((r) => r[a] === b);
          if (k === 'neq') where.push((r) => r[a] !== b);
          if (k === 'is') where.push((r) => (r[a] ?? null) === b);
          if (k === 'gt') where.push((r) => r[a] > b);
          if (k === 'in') where.push((r) => b.includes(r[a]));
          if (k === 'maybeSingle' || k === 'single') single = true;
          return q;
        };
      },
    });
    return q;
  };
  const emails: Record<string, string | null> = {
    'uw-teacher': 'nishi.t@spec.ed.jp', 'ku-teacher': 'ku.t@spec.ed.jp', 'boss': 'boss@spec.ed.jp', 'stopped': 'old.t@spec.ed.jp', 'no-right': 'other.t@spec.ed.jp', 'uw-1': 's@st.spec.ed.jp', 'anon': null,
  };
  return {
    supabaseAdmin: {
      from,
      rpc: async (name: string, args: any) => {
        db.rpc.push({ name, args });
        const people = (args?.p_users ?? ['ku-1', 'uw-1']).map((uid: string) => ({ uid }));
        const data: Row = { usage_by_area: { people }, usage_ranges: { vocab: people, grammar: people, text: people }, usage_stumbles: { words: [], drills: [], topics: [] }, usage_stumble_users: people, usage_writing_answers: { items: [], wrongs: [{ id: '1-1', answer: 'a', user: 'x', n: 2 }] }, accept_staff_invite: 'nishi' };
        return { data: data[name] ?? [], error: null };
      },
      auth: {
        getUser: async (t: string) => (t in emails ? { data: { user: { id: t, email: emails[t] ?? '', is_anonymous: !emails[t] } }, error: null } : { data: { user: null }, error: { message: 'bad' } }),
        admin: { getUserById: async (id: string) => ({ data: { user: { email: emails[id] } }, error: null }) },
      },
    },
  };
});
vi.mock('../../api/_pii.js', async (orig) => ({ ...(await orig<object>()), getEncryptionKey: async () => ({}), decrypt: async (s: string) => s }));

import teacher, { ACTIONS, SCHOOL_ACTIONS } from '../../api/teacher';
import texts from '../../api/textPublications';
import { maskEmail } from '../../api/_teacher_staff';

async function call(fn: (req: any, res: any) => unknown, req: Row) {
  let status = 200;
  let body: any;
  const res: any = { setHeader: () => res, status: (s: number) => ((status = s), res), json: (b: unknown) => ((body = b), res), send: (b: unknown) => ((body = b), res), end: () => res };
  await fn({ headers: {}, query: {}, method: 'GET', ...req }, res);
  return { status, body, text: JSON.stringify(body ?? null) };
}
const OWNER = { 'x-admin-token': 'owner-token' };
const as = (who: string) => ({ 'x-staff-token': who });
const UW = as('uw-teacher');
const KU = as('ku-teacher');
const BOSS = { 'x-owner-token': 'boss' };
const get = (headers: Row, action: string, query: Row = {}) => call(teacher, { headers, query: { action, ...query } });
const post = (headers: Row, action: string, body: Row = {}) => call(teacher, { method: 'POST', headers, query: {}, body: { action, ...body } });
const denied = (s: number) => s === 401 || s === 403;

const OUTSIDERS: [string, Row][] = [
  ['ログインなし', {}],
  ['共通のトークンが違う', { 'x-admin-token': 'wrong' }],
  ['でたらめなトークン', as('forged')],
  ['空のトークン', as('')],
  ['匿名', as('anon')],
  ['生徒', as('uw-1')],
  ['招待されていない先生', as('no-right')],
  ['止められた先生', as('stopped')],
  ['管理者でない先生が x-owner-token', { 'x-owner-token': 'no-right' }],
  ['学校の先生が x-owner-token', { 'x-owner-token': 'uw-teacher' }],
  ['管理者の表にあっても、生徒・匿名', { 'x-owner-token': 'uw-1' }],
  ['匿名の x-owner-token', { 'x-owner-token': 'anon' }],
  ['空の x-owner-token と共通のログイン', { 'x-owner-token': '', 'x-admin-token': 'owner-token' }],
  ['先生のトークンを Authorization に入れた', { authorization: 'Bearer uw-teacher' }],
];
/** 誰でも呼べるもの（お試しのログインと、自分の権限の問い合わせ） */
const PUBLIC = ['guestLogin', 'guestCheck', 'staffMe'];
const PROTECTED = ACTIONS.filter((a) => !PUBLIC.includes(a) && a !== 'acceptStaffInvite');
const KU_HW = '11111111-1111-4111-8111-111111111111';
const UW_HW = '22222222-2222-4222-8222-222222222222';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  process.env.ADMIN_VIEW_TOKEN = 'owner-token';
  process.env.CRON_SECRET = 'cron';
  Object.assign(db, { writes: [], reads: [], rpc: [], broken: false });
  const member = (id: string, school: string) => ({ user_id: id, pid: `00000000-0000-4000-8000-${school === 'KU' ? '000000000001' : '000000000002'}`, nickname: `${id}の名`, nickname_key: `${id}の名`, visible: true, hidden_by_teacher: false, school, grade: 1, rank_score: 0, stage_n: 1, post: null, created_at: 'a', updated_at: 'a' });
  db.tables = {
    profiles: [
      { id: 'ku-1', cohort: 'default', profile_enc: '{"grade":1,"class":7,"number":41}' },
      { id: 'uw-1', cohort: 'nishi', profile_enc: '{"grade":2,"class":3,"number":12}' },
    ],
    staff_access: [
      { user_id: 'uw-teacher', sid: '00000000-0000-4000-8000-0000000000a1', cohort: 'nishi', active: true, created_at: 'a' },
      { user_id: 'stopped', sid: '00000000-0000-4000-8000-0000000000a2', cohort: 'nishi', active: false, created_at: 'b' },
      { user_id: 'ku-teacher', sid: '00000000-0000-4000-8000-0000000000a3', cohort: 'default', active: true, created_at: 'c' },
    ],
    staff_owners: [{ user_id: 'boss' }, { user_id: 'uw-1' }, { user_id: 'anon' }],
    staff_invites: [],
    ranking_members: [member('ku-1', 'KU'), member('uw-1', 'UW')],
    quiz_ranges: [{ cohort: 'default', label: 'KUの範囲', active: true }, { cohort: 'nishi', label: 'UWの範囲', active: true }],
    text_publications: [{ slug: 'a', cohort: 'default', published: true }, { slug: 'b', cohort: 'nishi', published: true }, { slug: 'c', cohort: '2A-2026', published: true }],
    overrides: [{ qid: '1-1', answer_norm: 'a', label: 'OK', active: true }],
    homeworks: [
      { id: KU_HW, cohort: 'default', title: 'KUの宿題', grade: 1, word_from: 101, word_to: 150, topics: [], start_date: '2026-12-21', due_date: '2026-12-25', note: null, active: true, updated_at: 'a' },
      { id: UW_HW, cohort: 'nishi', title: 'UWの宿題', grade: null, word_from: null, word_to: null, topics: ['jodoshi-ki'], start_date: '2026-12-21', due_date: '2026-12-25', note: null, active: true, updated_at: 'a' },
    ],
  };
});

describe('権限の無い人', () => {
  it.each(OUTSIDERS)('%s：守られた操作は GET も POST も全部断られ、何も書かれない', async (_n, headers) => {
    for (const a of PROTECTED) {
      for (const r of [await get(headers, a), await post(headers, a, { confirm: 'DELETE_ALL_DATA' })]) {
        // POST だけの操作は、GET では権限を見る前に 405 を返す。断った返事の番号が 500 のものもある（文は同じ）
        expect(denied(r.status) || r.status === 405 || r.body.error === 'PERMISSION_DENIED', `${a} → ${r.status}`).toBe(true);
        expect(r.text).not.toMatch(/ku-1|uw-1|範囲|"rows"|"users"/);
      }
    }
    for (const r of [await call(texts, { headers }), await call(texts, { method: 'POST', headers, body: { slug: 'a', published: false } })]) expect(denied(r.status)).toBe(true);
    expect(db.writes).toEqual([]);
    expect(db.rpc).toEqual([]);
  });

  it('権限の問い合わせは、無ければ null', async () => {
    for (const [, h] of OUTSIDERS) expect((await get(h, 'staffMe')).body).toEqual({ cohort: null, owner: false });
  });

  it('権限の表が読めないときは通さない', async () => {
    db.broken = true;
    expect((await get(UW, 'usageAreas')).status).toBe(500);
    expect(db.rpc).toEqual([]);
  });

  it('表に知らない学校が入っていても通さない', async () => {
    for (const cohort of ['toString', 'KU', '2A-2026']) {
      db.tables.staff_access[0].cohort = cohort;
      expect((await get(UW, 'usageAreas')).status).toBe(403);
    }
  });
});

describe('浦和西の先生', () => {
  it('開いている操作は、決めた14だけ', () => {
    expect([...SCHOOL_ACTIONS].sort()).toEqual(['acceptStaffInvite', 'aruku', 'getQuizRange', 'homeworkProgress', 'listHomeworks', 'listRankingMembers', 'resetRankingNickname', 'setHomework', 'setQuizRange', 'setRankingHidden', 'staffMe', 'usageAreas', 'usageStumbles', 'usageWritingAnswers']);
  });

  it('ほかの操作は、同じ端末に共通のログインが残っていても全部断られる', async () => {
    const headers = { ...UW, ...OWNER, authorization: 'Bearer cron', cookie: 'admin_session=owner-token; admin_csrf=x', 'x-csrf-token': 'x' };
    for (const a of ACTIONS.filter((x) => !SCHOOL_ACTIONS.has(x))) {
      for (const r of [await get(headers, a), await post(headers, a, { confirm: 'DELETE_ALL_DATA' })]) expect(r.status, a).toBe(403);
    }
    expect(db.writes).toEqual([]);
    expect(db.reads).toEqual([]);
    // 開いている操作も、全校には広がらない
    expect((await get(headers, 'usageAreas')).text).not.toMatch(/ku-1|KU/);
  });

  it.each([['指定なし', {}], ['浦和高校を指定', { school: 'KU' }], ['不正な学校を指定', { school: 'x;' }], ['浦和高校の組を指定', { grade: '1', cls: '7' }]])('利用状況・誤答は自校の生徒だけで集計する（%s）', async (_n, q) => {
    const rs = [await get(UW, 'usageAreas', q), await get(UW, 'usageStumbles', q), await get(UW, 'usageStumbles', { ...q, type: 'word', id: '1-1' }), await get(UW, 'usageStumbles', { ...q, export: 'words', kind: 'choice' }), await get(UW, 'usageWritingAnswers', q)];
    for (const r of rs) {
      expect(r.status).toBe(200);
      expect(r.text.replace('"school":"KU"', '')).not.toMatch(/ku-1|KU|"num":41/);
    }
    expect(db.rpc.length).toBe(8);
    const want = Object.keys(q).length && !String((q as Row).school).includes(';') ? [] : ['uw-1'];
    for (const { args } of db.rpc) expect(args.p_users).toEqual(want);
  });

  it('全校共通の正解の辞書は、記述の誤答に出さない', async () => {
    expect((await get(UW, 'usageWritingAnswers')).body.wrongs[0].override).toBeNull();
    expect((await get(OWNER, 'usageWritingAnswers')).body.wrongs[0].override).toBe('OK');
  });

  it('みんなの頑張りは自校の一覧だけ。ほかの学校の生徒は非表示にできない', async () => {
    const r = await get(UW, 'listRankingMembers');
    expect(r.body.rows.map((x: Row) => [x.school, x.cls, x.num])).toEqual([['UW', 3, 12]]);
    const [ku, uw] = db.tables.ranking_members;
    expect((await post(UW, 'setRankingHidden', { pid: ku.pid, hidden: true })).status).toBe(404);
    expect(ku.hidden_by_teacher).toBe(false);
    expect((await post(UW, 'setRankingHidden', { pid: uw.pid, hidden: true })).status).toBe(200);
    expect(uw.hidden_by_teacher).toBe(true);
  });

  it('ニックネームを外せるのも自校の生徒だけ', async () => {
    const [ku, uw] = db.tables.ranking_members;
    expect((await post(UW, 'resetRankingNickname', { pid: ku.pid, nickname: ku.nickname })).status).toBe(404);
    expect(ku.nickname).toBe('ku-1の名');
    expect((await post(UW, 'resetRankingNickname', { pid: uw.pid, nickname: uw.nickname })).status).toBe(200);
    expect(uw.nickname).toBeNull();
    expect(typeof uw.nickname_reset_at).toBe('string');
    expect((await post(OWNER, 'resetRankingNickname', { pid: ku.pid, nickname: ku.nickname })).status).toBe(200);
    expect(ku.nickname).toBeNull();
  });

  it('小テスト範囲は自校だけ', async () => {
    expect((await get(UW, 'getQuizRange')).body.row.label).toBe('UWの範囲');
    expect((await get(UW, 'getQuizRange', { cohort: 'nishi' })).body.row.label).toBe('UWの範囲');
    for (const cohort of ['default', '', ' nishi', '2A-2026']) {
      expect((await get(UW, 'getQuizRange', { cohort })).status).toBe(401);
      expect((await post(UW, 'setQuizRange', { cohort, from: 1, to: 10 })).status).toBe(401);
      expect((await post(UW, 'setQuizRange', { cohort, active: false })).status).toBe(401);
    }
    expect(db.writes).toEqual([]);
    const ok = await post(UW, 'setQuizRange', { from: 1, to: 10 });
    expect(ok.body.row).toMatchObject({ cohort: 'nishi', range_from: 1, updated_by: 'staff:uw-teach' });
  });

  it('宿題の一覧は自校の分だけ。ほかの学校を指定したら断る', async () => {
    const r = await get(UW, 'listHomeworks');
    expect(r.status).toBe(200);
    expect(r.body.cohort).toBe('nishi');
    expect(r.body.rows.map((x: Row) => [x.cohort, x.id])).toEqual([['nishi', UW_HW]]);
    expect((await get(UW, 'listHomeworks', { cohort: 'nishi' })).body.rows).toHaveLength(1);
    for (const cohort of ['default', '', ' nishi']) expect((await get(UW, 'listHomeworks', { cohort })).status).toBe(401);
    const make = { title: '宿題', wordFrom: 1, wordTo: 10, startDate: '2026-12-21', dueDate: '2026-12-25' };
    expect((await post(UW, 'setHomework', { ...make, cohort: 'default' })).status).toBe(401);
    expect(db.writes).toEqual([]);
    const ok = await post(UW, 'setHomework', make);
    expect(ok.status).toBe(200);
    expect(db.tables.homeworks.at(-1)).toMatchObject({ cohort: 'nishi', title: '宿題', created_by: 'staff:uw-teach', active: true });
  });

  it('ほかの学校の宿題の id では、進み具合も変更も取り下げも 404 で、何も書かれない', async () => {
    const before = structuredClone(db.tables.homeworks);
    expect((await get(UW, 'homeworkProgress', { id: KU_HW })).status).toBe(404);
    expect((await post(UW, 'setHomework', { id: KU_HW, title: '書き換え', wordFrom: 1, wordTo: 10, startDate: '2026-12-21', dueDate: '2026-12-25' })).status).toBe(404);
    expect((await post(UW, 'setHomework', { id: KU_HW, active: false })).status).toBe(404);
    expect((await post(UW, 'setHomework', { id: KU_HW, active: true })).status).toBe(404);
    expect(db.writes).toEqual([]);
    expect(db.rpc).toEqual([]);
    expect(db.tables.homeworks).toEqual(before);
    // 自校の宿題は取り下げられる。学校を移すことはできない
    expect((await post(UW, 'setHomework', { id: UW_HW, active: false })).status).toBe(200);
    expect(db.tables.homeworks[1]).toMatchObject({ active: false, updated_by: 'staff:uw-teach' });
    expect((await post(UW, 'setHomework', { id: UW_HW, cohort: 'default', title: 'x', topics: ['jodoshi-ki'], startDate: '2026-12-21', dueDate: '2026-12-25' })).status).toBe(401);
    expect(db.tables.homeworks[0]).toEqual(before[0]);
  });

  it('宿題の進み具合は自校の生徒だけで数え、生徒の ID は返さない', async () => {
    const r = await get(UW, 'homeworkProgress', { id: UW_HW });
    expect(r.status).toBe(200);
    expect(db.rpc).toHaveLength(1);
    const { name, args } = db.rpc[0];
    expect(name).toBe('homework_progress');
    expect(args).toMatchObject({ p_users: ['uw-1'], p_from: '2026-12-20T15:00:00.000Z', p_to: '2026-12-25T15:00:00.000Z', p_word_from: null, p_word_to: null, p_topics: ['jodoshi-ki'] });
    // モックは [] を返す（集計の形でない）が、未着手の行として出す
    expect(r.body.students).toEqual([{ school: 'UW', grade: 2, cls: 3, num: 12, wordAnswered: 0, wordCorrect: 0, wordWrong2: 0, topics: {}, last: null }]);
    expect(r.body.topicTotals).toEqual({});
    expect(r.text).not.toMatch(/ku-1|uw-1|"KU"|"num":41|@/);
    // 締切のあとも含める・浦和高校の組を指定
    await get(UW, 'homeworkProgress', { id: UW_HW, late: '1' });
    expect(db.rpc.at(-1)!.args.p_to).toBeNull();
    await get(UW, 'homeworkProgress', { id: UW_HW, grade: '1', cls: '7' });
    expect(db.rpc.at(-1)!.args.p_users).toEqual([]);
    expect(db.writes).toEqual([]);
  });

  it('教材は、自校と共通だけが見え、変えられるのは自校だけ', async () => {
    const t = (o: Row) => call(texts, { headers: UW, ...o });
    expect((await t({})).body.rows.map((r: Row) => r.cohort)).toEqual(['default', 'nishi']);
    expect((await t({ query: { cohort: 'default' } })).body.rows).toHaveLength(1);
    expect((await t({ query: { cohort: '2A-2026' } })).status).toBe(403);
    for (const cohort of ['default', '2A-2026', ' default ']) expect((await t({ method: 'POST', body: { slug: 'a', published: false, cohort } })).status).toBe(403);
    expect(db.writes).toEqual([]);
    expect((await t({ method: 'POST', body: { slug: 'd', published: true } })).status).toBe(200);
    expect(db.tables.text_publications.at(-1)).toMatchObject({ slug: 'd', cohort: 'nishi', updated_by: 'staff:uw-teach' });
  });
});

describe('浦和高校の先生（2026-12-31）', () => {
  it('全校の人だけの操作は、全部断られる', async () => {
    for (const a of ACTIONS.filter((x) => !SCHOOL_ACTIONS.has(x))) {
      for (const r of [await get({ ...KU, ...OWNER }, a), await post({ ...KU, ...OWNER }, a, { confirm: 'DELETE_ALL_DATA' })]) expect(r.status, a).toBe(403);
    }
    expect(db.writes).toEqual([]);
  });

  it('利用状況・みんなの頑張り・宿題・小テスト範囲は浦和高校の分だけ', async () => {
    for (const q of [{}, { school: 'UW' }]) expect((await get(KU, 'usageAreas', q)).text.replace('"school":"UW"', '')).not.toMatch(/uw-1|UW/);
    for (const { args } of db.rpc) expect(args.p_users).not.toContain('uw-1');
    expect(db.rpc[0].args.p_users).toEqual(['ku-1']);
    expect((await get(KU, 'listRankingMembers')).body.rows.map((x: Row) => x.school)).toEqual(['KU']);
    expect((await post(KU, 'setRankingHidden', { pid: db.tables.ranking_members[1].pid, hidden: true })).status).toBe(404);
    expect((await get(KU, 'listHomeworks')).body.rows.map((x: Row) => x.id)).toEqual([KU_HW]);
    expect((await get(KU, 'homeworkProgress', { id: UW_HW })).status).toBe(404);
    expect((await get(KU, 'getQuizRange')).body.row.label).toBe('KUの範囲');
    for (const a of ['getQuizRange', 'listHomeworks']) expect((await get(KU, a, { cohort: 'nishi' })).status).toBe(401);
    expect((await post(KU, 'setQuizRange', { cohort: 'nishi', from: 1, to: 10 })).status).toBe(401);
    expect((await post(KU, 'setQuizRange', { from: 1, to: 10 })).body.row).toMatchObject({ cohort: 'default', updated_by: 'staff:ku-teach' });
  });

  it('教材公開は見るだけ（公開が全校に出るため）。ほかの学校の分は見えない', async () => {
    const t = (o: Row) => call(texts, { headers: KU, ...o });
    expect((await t({})).body.rows.map((r: Row) => r.cohort)).toEqual(['default']);
    expect((await t({ query: { cohort: 'nishi' } })).status).toBe(403);
    for (const cohort of [undefined, 'default', 'nishi']) expect((await t({ method: 'POST', body: { slug: 'a', published: false, cohort } })).status).toBe(403);
    expect(db.writes).toEqual([]);
  });

  it('招待を作れる', async () => {
    expect((await get(OWNER, 'listStaff')).body.schools).toEqual(['default', 'nishi']);
    expect((await post(OWNER, 'createStaffInvite', { cohort: 'default' })).status).toBe(200);
    expect(db.tables.staff_invites[0].cohort).toBe('default');
  });
});

describe('全校の管理者のアカウント（2026-12-31）', () => {
  it('共通のログインが無くても、どの操作も断られない', async () => {
    delete process.env.ADMIN_VIEW_TOKEN;
    for (const a of PROTECTED) for (const r of [await get(BOSS, a), await post(BOSS, a)]) expect(denied(r.status) || r.body?.error === 'PERMISSION_DENIED', `${a} → ${r.status}`).toBe(false);
    expect((await get(BOSS, 'usageAreas')).body.schools).toEqual(['KU', 'UW']);
    expect((await call(texts, { headers: BOSS })).body.rows).toHaveLength(3);
    expect((await call(texts, { method: 'POST', headers: BOSS, body: { slug: 'z', published: true } })).status).toBe(200);
    expect(db.tables.text_publications.at(-1)).toMatchObject({ slug: 'z', cohort: 'default', updated_by: 'owner:boss' });
  });

  it('自分が管理者だと分かる。学校の先生として呼ぶと、広いほうへは倒れない', async () => {
    expect((await get(as('boss'), 'staffMe')).body).toEqual({ cohort: null, owner: true });
    expect((await get({ ...as('boss'), ...BOSS }, 'listStaff')).status).toBe(403);
    expect((await get({ ...UW, ...BOSS }, 'usageAreas')).body.schools).toEqual(['UW']);
  });

  it('表から消すと、次の呼び出しから使えない', async () => {
    db.tables.staff_owners = [];
    expect((await get(BOSS, 'listStaff')).status).toBe(403);
    expect((await get(as('boss'), 'staffMe')).body.owner).toBe(false);
  });
});

describe('全校の人（今までどおり）', () => {
  it('どの操作も断られない', async () => {
    for (const a of PROTECTED) for (const r of [await get(OWNER, a), await post(OWNER, a)]) expect(denied(r.status) || r.body?.error === 'PERMISSION_DENIED', `${a} → ${r.status}`).toBe(false);
    expect(denied((await call(texts, { headers: OWNER })).status)).toBe(false);
  });

  it('全校の分が見え、学校を選べる', async () => {
    expect((await get(OWNER, 'usageAreas')).body.schools).toEqual(['KU', 'UW']);
    await get(OWNER, 'usageAreas', { school: 'UW' });
    expect(db.rpc[0].args.p_users).toEqual(['ku-1', 'uw-1']);
    expect(db.rpc.at(-1)!.args.p_users).toEqual(['uw-1']);
    expect((await get(OWNER, 'listRankingMembers')).body.rows).toHaveLength(2);
    expect((await get(OWNER, 'getQuizRange')).body.row.label).toBe('KUの範囲');
    expect((await call(texts, { headers: OWNER })).body.rows).toHaveLength(3);
  });

  it('宿題は学校を選べ、進み具合はその宿題の学校・学年の生徒だけ', async () => {
    expect((await get(OWNER, 'listHomeworks')).body.rows.map((x: Row) => x.id)).toEqual([KU_HW]);
    expect((await get(OWNER, 'listHomeworks', { cohort: 'nishi' })).body.rows.map((x: Row) => x.id)).toEqual([UW_HW]);
    const r = await get(OWNER, 'homeworkProgress', { id: KU_HW });
    expect(r.status).toBe(200);
    expect(db.rpc[0].args).toMatchObject({ p_users: ['ku-1'], p_word_from: 101, p_word_to: 150, p_topics: [] });
    expect(r.body.students.map((s: Row) => [s.school, s.grade, s.cls, s.num])).toEqual([['KU', 1, 7, 41]]);
  });

  it('定時の集計（CRON_SECRET）は今までどおり通る', async () => {
    expect(denied((await get({ authorization: 'Bearer cron' }, 'aggregateCandidates')).status)).toBe(false);
  });
});

describe('招待と停止', () => {
  it('作った招待はハッシュだけを残し、期限は7日。知らない学校は作れない', async () => {
    for (const cohort of ['x', 'constructor', undefined]) expect((await post(OWNER, 'createStaffInvite', { cohort })).status).toBe(400);
    const r = await post(OWNER, 'createStaffInvite', { cohort: 'nishi' });
    expect(r.body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const row = db.tables.staff_invites[0];
    expect(JSON.stringify(row)).not.toContain(r.body.token);
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(Math.round((Date.parse(r.body.expiresAt) - Date.now()) / 864e5)).toBe(7);
    // 受け取る側が送るハッシュは、残したものと同じ
    expect((await post(as('no-right'), 'acceptStaffInvite', { token: r.body.token })).body).toEqual({ ok: true, cohort: 'nishi' });
    expect(db.rpc.at(-1)).toEqual({ name: 'accept_staff_invite', args: { p_hash: row.token_hash, p_user: 'no-right' } });
  });

  it('招待は、先生のアカウントでなければ使えない。形の違うものは DB に聞かない', async () => {
    const token = 'A'.repeat(43);
    for (const h of [{}, OWNER, as('anon'), as('uw-1'), as('forged')]) expect((await post(h, 'acceptStaffInvite', { token })).status).toBe(403);
    for (const bad of ['', 'short', { a: 1 }, undefined]) expect((await post(as('no-right'), 'acceptStaffInvite', { token: bad })).status).toBe(410);
    expect(db.rpc).toEqual([]);
  });

  it('止めると、次の呼び出しから使えない', async () => {
    const { staff } = (await get(OWNER, 'listStaff')).body;
    expect(staff[0]).toMatchObject({ email: 'nis***@spec.ed.jp', active: true });
    expect(JSON.stringify(staff)).not.toContain('uw-teacher');
    expect((await get(UW, 'staffMe')).body).toEqual({ cohort: 'nishi', owner: false });
    expect((await post(OWNER, 'setStaffActive', { id: staff[0].id, active: false })).status).toBe(200);
    expect((await get(UW, 'staffMe')).body).toEqual({ cohort: null, owner: false });
    expect((await get(UW, 'usageAreas')).status).toBe(403);
  });

  it('メールは一部だけを見せる', () => {
    expect(maskEmail('abcdef@spec.ed.jp')).toBe('abc***@spec.ed.jp');
    expect(maskEmail('ab@spec.ed.jp')).toBe('a***@spec.ed.jp');
    expect(maskEmail('')).toBe('');
  });
});
