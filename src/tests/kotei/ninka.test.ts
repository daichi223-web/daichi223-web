// 教員の操作（/api/teacher の action）が、本人確認なしでは1つも通らないことを見張る。
// 操作を足すときに確認を書き忘れると、ここで落ちる。通信はしない（接続先を空にして呼ぶ）。
import { beforeAll, describe, expect, it, vi } from 'vitest';

type Call = { status: number; body: unknown };

/** 断られたか。本人確認なしで呼ばれる3つは、渡してよい返事だけを通す */
function denied(action: string, { status, body }: Call): boolean {
  if ([401, 403, 405].includes(status)) return true;
  if (action === 'guestLogin' || action === 'guestCheck') return !/"(token|ok)":(true|"[^"]+")/.test(JSON.stringify(body));
  if (status === 500) return (body as { error?: string } | null)?.error === 'PERMISSION_DENIED'; // 断っているが番号が 500 のもの（overrideAnswer・upsertOverride）
  if (action === 'staffMe') return JSON.stringify(body) === '{"cohort":null,"owner":false}'; // 「先生でも管理者でもない」という返事
  return false;
}
let handler: (req: unknown, res: unknown) => Promise<unknown>;
let ACTIONS: string[];

async function call(method: string, action: string, headers: Record<string, string> = {}): Promise<Call> {
  const out: Call = { status: 200, body: null };
  const res = {
    status(n: number) { out.status = n; return res; },
    json(b: unknown) { out.body = b; return res; },
    send(b: unknown) { out.body = b; return res; },
    end() { return res; },
    setHeader() { return res; },
  };
  await handler({ method, query: { action }, headers, body: { action }, socket: { remoteAddress: '127.0.0.1' } }, res);
  return out;
}

beforeAll(async () => {
  for (const k of ['ADMIN_VIEW_TOKEN', 'CRON_SECRET', 'TEACHER_PASSWORD']) vi.stubEnv(k, `kotei-${k}-0000000000000000`);
  vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:9');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'dummy-key-for-test');
  // 外へは出さず、どの問い合わせにも「認められない」と返す
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('{"message":"invalid"}', { status: 401, headers: { 'content-type': 'application/json' } })));
  vi.spyOn(console, 'error').mockImplementation(() => {}); // 通信を止めたことの知らせは出さない
  const m = await import('../../../api/teacher');
  handler = m.default as typeof handler;
  ACTIONS = m.ACTIONS;
});

describe('教員の操作は、本人確認なしでは通らない', () => {
  it('操作の数', () => expect(ACTIONS.length).toBe(31));
  it.each(['GET', 'POST'])('%s で、確認の材料が無いとき', async (method) => {
    const passed: string[] = [];
    for (const a of ACTIONS) {
      const r = await call(method, a);
      if (!denied(a, r)) passed.push(`${a} ${r.status} ${JSON.stringify(r.body)?.slice(0, 80)}`);
    }
    expect(passed).toEqual([]);
  });
  it('違う鍵を渡したとき', async () => {
    const passed: string[] = [];
    const keys: Record<string, string>[] = [
      { 'x-admin-token': 'chigau' },
      { authorization: 'Bearer chigau' },
      { 'x-staff-token': 'chigau' },
      { 'x-owner-token': 'chigau' },
      { cookie: 'admin_session=chigau; admin_csrf=x', 'x-csrf-token': 'x' },
    ];
    for (const a of ACTIONS) for (const h of keys) {
      const r = await call('POST', a, h);
      if (!denied(a, r)) passed.push(`${a} ${Object.keys(h)[0]} ${r.status} ${JSON.stringify(r.body)?.slice(0, 80)}`);
    }
    expect(passed).toEqual([]);
  });
});
