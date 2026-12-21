// 宿題の API（api/_teacher_homework.ts）。DB・本人確認・名簿を偽物にし、集計の返事を生徒の行へ組み直すところを確かめる。
// 権限（学校の先生は自校だけ）は src/tests/staffAccess.test.ts。
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, any>;
const db = vi.hoisted(() => ({ homeworks: [] as Row[], rpc: [] as { name: string; args: any }[], rpcData: null as any, writes: [] as Row[] }));

vi.mock('../../api/_supabaseAdmin.js', () => {
  const from = (table: string) => {
    const where: ((r: Row) => boolean)[] = [];
    let op = 'select';
    let payload: any = null;
    let single = false;
    const run = () => {
      const rows = table === 'homeworks' ? db.homeworks : [];
      const hit = rows.filter((r) => where.every((w) => w(r)));
      if (op !== 'select') db.writes.push({ op, payload });
      if (op === 'update') hit.forEach((r) => Object.assign(r, payload));
      if (op === 'insert') rows.push({ id: '99999999-9999-4999-8999-999999999999', ...payload });
      const out = structuredClone(op === 'insert' ? [rows.at(-1)] : hit);
      return { data: single ? out[0] ?? null : out, error: null };
    };
    const q: any = new Proxy({} as Row, {
      get: (_t, k: string) => {
        if (k === 'then') return (ok: any, ng: any) => Promise.resolve().then(run).then(ok, ng);
        return (a: any, b: any) => {
          if (k === 'update' || k === 'insert') [op, payload] = [k, a];
          if (k === 'eq') where.push((r) => r[a] === b);
          if (k === 'maybeSingle') single = true;
          return q;
        };
      },
    });
    return q;
  };
  return {
    supabaseAdmin: {
      from,
      rpc: async (name: string, args: any) => {
        db.rpc.push({ name, args });
        return { data: db.rpcData, error: null };
      },
    },
  };
});
vi.mock('../../api/_staffAccess.js', () => ({ requireScope: async () => ({ actor: 'owner', cohort: null, school: null }) }));
vi.mock('../../api/_usageIdentity.js', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  // 作り物の名簿（KU＝浦和高校、UW＝浦和西）。学年の無い人は先生
  const people: [string, Row][] = [
    ['s-1', { school: 'KU', grade: 1, cls: 1, num: 2 }],
    ['s-2', { school: 'KU', grade: 1, cls: 1, num: 1 }],
    ['s-3', { school: 'KU', grade: 1, cls: 2, num: 1 }],
    ['s-4', { school: 'KU', grade: 2, cls: 1, num: 1 }],
    ['t-1', { school: 'KU' }],
    // 学年を入れている先生（role が teacher）。学年があっても生徒として数えない
    ['t-2', { school: 'KU', grade: 1, cls: 1, num: 3 }],
    ['u-1', { school: 'UW', grade: 1, cls: 1, num: 1 }],
  ];
  return {
    ...real,
    loadIdentities: async () => ({ profileIds: people.map(([id]) => id), identity: new Map(people), teachers: new Set(['t-1', 't-2']), piiDecrypted: true, decryptFailed: 0, schools: ['KU', 'UW'] }),
  };
});

import { homeworkProgress, setHomework } from '../../api/_teacher_homework';
import { HOMEWORK_WORD_FORMATS } from '../lib/homeworkRules';

async function call(fn: (req: any, res: any) => unknown, req: Row) {
  let status = 200;
  let body: any;
  const res: any = { setHeader: () => res, status: (s: number) => ((status = s), res), json: (b: unknown) => ((body = b), res) };
  await fn({ headers: {}, query: {}, method: 'GET', ...req }, res);
  return { status, body, text: JSON.stringify(body ?? null) };
}
const HW = '11111111-1111-4111-8111-111111111111';

beforeEach(() => {
  db.homeworks = [
    { id: HW, cohort: 'default', title: '冬休み', grade: 1, word_from: 101, word_to: 103, topics: ['t1', 't2'], start_date: '2026-12-21', due_date: '2026-12-25', note: null, active: true, updated_at: 'a' },
  ];
  db.rpc = [];
  db.writes = [];
  db.rpcData = {
    words: [{ uid: 's-1', answered: 3, correct: 2, wrong2: 1, last: '2026-12-22T01:04:00+00:00' }],
    grammar: [
      { uid: 's-1', topic: 't1', answered: 3, correct: 2, last: '2026-12-25T14:59:00+00:00' },
      { uid: 's-1', topic: 't2', answered: 1, correct: 0, last: '2026-12-22T00:00:00+00:00' },
      { uid: 's-2', topic: 't1', answered: 3, correct: 3, last: '2026-12-23T01:02:00+00:00' },
    ],
    topicTotals: { t1: 3, t2: 3 },
  };
});

describe('homeworkProgress', () => {
  it('宿題の学校・学年の生徒を、未着手の人も含めて 組・番号順に返す。生徒の ID は返さない', async () => {
    const r = await call(homeworkProgress, { query: { id: HW } });
    expect(r.status).toBe(200);
    expect(db.rpc).toHaveLength(1);
    expect(db.rpc[0]).toEqual({
      name: 'homework_progress',
      args: { p_from: '2026-12-20T15:00:00.000Z', p_to: '2026-12-25T15:00:00.000Z', p_users: ['s-1', 's-2', 's-3'], p_word_from: 101, p_word_to: 103, p_topics: ['t1', 't2'], p_word_formats: HOMEWORK_WORD_FORMATS },
    });
    expect(r.body.students).toEqual([
      { school: 'KU', grade: 1, cls: 1, num: 1, wordAnswered: 0, wordCorrect: 0, wordWrong2: 0, topics: { t1: { answered: 3, correct: 3 } }, last: '2026-12-23T01:02:00+00:00' },
      // last は単語と文法のうち遅いほう
      { school: 'KU', grade: 1, cls: 1, num: 2, wordAnswered: 3, wordCorrect: 2, wordWrong2: 1, topics: { t1: { answered: 3, correct: 2 }, t2: { answered: 1, correct: 0 } }, last: '2026-12-25T14:59:00+00:00' },
      { school: 'KU', grade: 1, cls: 2, num: 1, wordAnswered: 0, wordCorrect: 0, wordWrong2: 0, topics: {}, last: null },
    ]);
    expect(r.body).toMatchObject({ filter: { grade: 1, cls: null, late: false }, grades: [1, 2], classes: [1, 2], topicTotals: { t1: 3, t2: 3 }, piiDecrypted: true });
    expect(r.text).not.toMatch(/s-\d|t-1|u-1|"uid"/);
  });

  it('学年・組の絞り込みと、締切のあとを含める', async () => {
    await call(homeworkProgress, { query: { id: HW, grade: '2' } });
    expect(db.rpc.at(-1)!.args.p_users).toEqual(['s-4']);
    await call(homeworkProgress, { query: { id: HW, cls: '2' } });
    expect(db.rpc.at(-1)!.args.p_users).toEqual(['s-3']);
    await call(homeworkProgress, { query: { id: HW, late: '1' } });
    expect(db.rpc.at(-1)!.args.p_to).toBeNull();
    // 学年を問わない宿題は、学年のある人全員（先生は入らない）
    db.homeworks[0].grade = null;
    const r = await call(homeworkProgress, { query: { id: HW } });
    expect(db.rpc.at(-1)!.args.p_users).toEqual(['s-1', 's-2', 's-3', 's-4']);
    expect(r.body.students).toHaveLength(4);
  });

  it('集計の返事が空でも落ちない。id が無い・形が違う・見つからない', async () => {
    db.rpcData = null;
    const r = await call(homeworkProgress, { query: { id: HW } });
    expect(r.status).toBe(200);
    expect(r.body.students.every((s: Row) => s.wordAnswered === 0 && s.last === null)).toBe(true);
    expect((await call(homeworkProgress, { query: {} })).status).toBe(400);
    expect((await call(homeworkProgress, { query: { id: 'abc' } })).status).toBe(400);
    expect((await call(homeworkProgress, { query: { id: '22222222-2222-4222-8222-222222222222' } })).status).toBe(404);
    expect((await call(homeworkProgress, { method: 'POST', query: { id: HW } })).status).toBe(405);
  });
});

describe('setHomework', () => {
  const post = (body: Row) => call(setHomework, { method: 'POST', body });
  const base = { title: ' 宿題 ', wordFrom: '101', wordTo: 150, topics: ['jodoshi-ki', 'jodoshi-ki'], startDate: '2026-12-21', dueDate: '2026-12-25', grade: '' };

  it('作るときは入力を整えて保存する', async () => {
    const r = await post(base);
    expect(r.status).toBe(200);
    expect(db.writes[0].payload).toMatchObject({ cohort: 'default', title: '宿題', grade: null, word_from: 101, word_to: 150, topics: ['jodoshi-ki'], active: true, created_by: 'owner' });
    expect(r.body.row).toMatchObject({ title: '宿題', wordFrom: 101, topics: ['jodoshi-ki'] });
  });

  it('入力が悪いものは 400 で書かない', async () => {
    for (const bad of [
      { ...base, topics: ['A B'] },
      { ...base, topics: 'jodoshi-ki' as any, wordFrom: null, wordTo: null },
      { ...base, wordFrom: 'x' },
      { ...base, title: '' },
      { ...base, dueDate: '2026-12-20' },
      { ...base, id: 'not-uuid' },
    ]) {
      expect((await post(bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect(db.writes).toEqual([]);
    expect((await call(setHomework, { method: 'GET', body: base })).status).toBe(405);
  });

  it('取り下げは active だけを変える', async () => {
    const r = await post({ id: HW, active: false });
    expect(r.status).toBe(200);
    expect(db.writes).toEqual([{ op: 'update', payload: expect.objectContaining({ active: false, updated_by: 'owner' }) }]);
    expect(Object.keys(db.writes[0].payload).sort()).toEqual(['active', 'updated_at', 'updated_by']);
    expect(db.homeworks[0]).toMatchObject({ active: false, title: '冬休み', word_from: 101 });
  });
});
