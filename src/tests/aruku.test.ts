// 「清涼殿・東三条殿を歩く」（docs/aruku.md）。先生だけに返すこと・暗号化して置くこと・管理画面のほかからリンクしないこと。
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/_supabaseAdmin.js', () => ({
  supabaseAdmin: {
    from: () => ({ select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => ({ data: id === 'uw' ? { cohort: 'nishi', active: true } : null, error: null }) }) }) }),
    auth: { getUser: async (t: string) => ({ data: { user: { uw: { id: 'uw', email: 't@spec.ed.jp' }, st: { id: 'st', email: 's@st.spec.ed.jp' }, mada: { id: 'mada', email: 'm@spec.ed.jp' } }[t] ?? null }, error: null }) },
  },
}));

import { hiraku, hirakuKagi, kumiAu, sha256, tsutsumu } from '../../api/_arukuFile';
import teacher from '../../api/teacher';
import { BUN, type ArukuEntry } from '../../api/_teacher_aruku';
import { MIYAKO_IRIGUCHI, modoruSakiOf } from '../lib/aruku';
import { guideOf } from '../lib/miyako/guide';

const pair = () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { pem: publicKey.export({ format: 'pem', type: 'spki' }) as string, key: privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64') };
};
const A = pair();
const B = pair();
// 3MB の境目に、2バイト以上の字がまたがる大きさ
const HTML = Buffer.from('<!doctype html><meta charset="utf-8">' + 'あ清涼殿'.repeat(Math.ceil((BUN * 2.2) / 12)));

const dir = mkdtempSync(path.join(tmpdir(), 'aruku-'));
beforeAll(() => {
  writeFileSync(path.join(dir, 'public-key.txt'), A.pem);
  writeFileSync(path.join(dir, 'x.bin'), tsutsumu(HTML, A.pem));
  const e: ArukuEntry = { id: 'x', na: '歩く', sha256: sha256(HTML), bytes: HTML.length };
  writeFileSync(path.join(dir, 'ichiran.json'), JSON.stringify([e]));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  Object.assign(process.env, { ADMIN_VIEW_TOKEN: 'owner-token', ARUKU_DIR: dir, ARUKU_KEY: A.key });
});

async function get(headers: Record<string, string>, query: Record<string, unknown> = {}, method = 'GET') {
  const out = { status: 200, body: undefined as any, head: {} as Record<string, string> };
  const res: any = { setHeader: (k: string, v: string) => ((out.head[k.toLowerCase()] = v), res), status: (s: number) => ((out.status = s), res), json: (b: unknown) => ((out.body = b), res), send: (b: unknown) => ((out.body = b), res) };
  await teacher({ method, headers, query: { action: 'aruku', ...query } } as any, res);
  return out;
}
const OWNER = { 'x-admin-token': 'owner-token' };
const UW = { 'x-staff-token': 'uw' };

describe('先生だけに返す', () => {
  it.each([['全校の人', OWNER], ['学校の先生', UW]])('%s：一覧と、分けた全部が取れて、つなぐと元の HTML になる', async (_n, h) => {
    const r = await get(h);
    expect(r.status).toBe(200);
    expect(r.head['cache-control']).toBe('no-store');
    expect(r.body.items).toEqual([{ id: 'x', na: '歩く', v: sha256(HTML).slice(0, 16), bytes: HTML.length, parts: 3 }]);
    const parts: Buffer[] = [];
    for (let i = 0; i < 3; i++) {
      const p = await get(h, { id: 'x', part: String(i) });
      expect(p.status).toBe(200);
      expect(p.head['cache-control']).toMatch(/^private/);
      expect(p.body.length).toBeLessThanOrEqual(BUN);
      parts.push(p.body);
    }
    expect(Buffer.concat(parts).equals(HTML)).toBe(true);
  });

  it.each([['ログインなし', {}], ['ちがうトークン', { 'x-admin-token': 'x' }], ['生徒', { 'x-staff-token': 'st' }], ['招待されていない先生', { 'x-staff-token': 'mada' }], ['でたらめ', { 'x-staff-token': 'zzz' }], ['共通のログインが残る端末の生徒', { ...OWNER, 'x-staff-token': 'st' }]])('%s：一覧も中身も返さない', async (_n, h) => {
    for (const q of [{}, { id: 'x', part: '0' }]) {
      const r = await get(h as Record<string, string>, q);
      expect(r.status).toBe(401);
      expect(r.body).toEqual({ error: 'unauthorized', junbi: true });
    }
  });

  it('無い名前・無い番号は 404、GET のほかは断る', async () => {
    for (const q of [{ id: 'y' }, { id: '../x' }, { id: ['x', 'y'] }, { id: 'x', part: '3' }, { id: 'x', part: '-1' }, { id: 'x', part: '0.5' }, { id: 'x', part: 'a' }]) expect((await get(OWNER, q)).status).toBe(404);
    expect((await get(OWNER, {}, 'POST')).status).toBe(405);
  });

  it('鍵が無い・ちがうときは、中身を返さない', async () => {
    writeFileSync(path.join(dir, 'z.bin'), tsutsumu(HTML, B.pem));
    const e = JSON.parse(readFileSync(path.join(dir, 'ichiran.json'), 'utf8'));
    writeFileSync(path.join(dir, 'ichiran.json'), JSON.stringify([...e, { ...e[0], id: 'z', sha256: '0'.repeat(64) }]));
    expect((await get(OWNER, { id: 'z' })).status).toBe(503);
    writeFileSync(path.join(dir, 'ichiran.json'), JSON.stringify(e));
    for (const key of [undefined, 'x', B.key]) {
      if (key === undefined) delete process.env.ARUKU_KEY;
      else process.env.ARUKU_KEY = key;
      expect((await get({})).body.junbi).toBe(false);
    }
  });
});

describe('暗号化して置く', () => {
  it('包んでひらくと同じ。1字でも変わる・鍵がちがうと、ひらけない', () => {
    const f = tsutsumu(HTML, A.pem);
    expect(hiraku(f, hirakuKagi(A.key)).equals(HTML)).toBe(true);
    expect(() => hiraku(f, hirakuKagi(B.key))).toThrow();
    const g = Buffer.from(f);
    g[g.length - 5] ^= 1;
    expect(() => hiraku(g, hirakuKagi(A.key))).toThrow();
    expect(kumiAu(hirakuKagi(A.key), A.pem)).toBe(true);
    expect(kumiAu(hirakuKagi(A.key), B.pem)).toBe(false);
  });

  const root = path.resolve(__dirname, '../..');
  it('リポジトリに置いてあるのは、暗号化したものと一覧と公開鍵だけ', () => {
    const list: ArukuEntry[] = JSON.parse(readFileSync(path.join(root, 'aruku/ichiran.json'), 'utf8'));
    expect(list.map((e) => e.id)).toEqual(['seiryoden', 'higashisanjo']);
    expect(readdirSync(path.join(root, 'aruku')).sort()).toEqual([...list.map((e) => `${e.id}.bin`), 'ichiran.json', 'public-key.txt'].sort());
    for (const e of list) {
      const b = readFileSync(path.join(root, `aruku/${e.id}.bin`));
      expect(b.length).toBeGreaterThan(500_000);
      expect(b.readUInt16BE(0)).toBe(384);
      expect(b.includes('html')).toBe(false);
    }
    expect(readFileSync(path.join(root, 'aruku/public-key.txt'), 'utf8')).toMatch(/^-----BEGIN PUBLIC KEY-----/);
  });

  it('都の地図からの入口は、先生のログインがあるときだけ出す。地図から来たときは、地図へ戻る', () => {
    const k = readFileSync(path.join(root, 'src/pages/KyotoPage.tsx'), 'utf8');
    expect(k.match(/MIYAKO_IRIGUCHI/g)).toHaveLength(2);
    expect(k).toContain('const aruku = capital === "平安京" && hasAdminSession() ? MIYAKO_IRIGUCHI[name] : undefined;');
    for (const s of Object.values(MIYAKO_IRIGUCHI)) {
      expect(s).toMatch(/^\/teacher\/aruku\/(seiryoden|higashisanjo)\?kara=miyako/);
      expect(modoruSakiOf(s!.slice(s!.indexOf('?')))).toBe('/kyoto');
    }
    for (const n of Object.keys(MIYAKO_IRIGUCHI)) expect(guideOf('平安京', n)).toBeTruthy();
    for (const q of ['', '?kara=x', '?kara=https://example.com']) expect(modoruSakiOf(q)).toBe('/teacher/aruku');
  });

  it('リンクは管理画面にだけ置く（ほかは、経路と、その画面の中と、先生だけに出す都の地図の入口だけ）', () => {
    const hit: string[] = [];
    const miru = (d: string) => {
      for (const n of readdirSync(d)) {
        const f = path.join(d, n);
        if (statSync(f).isDirectory()) miru(f);
        else if (/\.(tsx?|html)$/.test(n) && readFileSync(f, 'utf8').includes('teacher/aruku')) hit.push(path.relative(root, f).replace(/\\/g, '/'));
      }
    };
    miru(path.join(root, 'src'));
    expect(hit.sort()).toEqual(['src/lib/aruku.ts', 'src/main.tsx', 'src/pages/ArukuPage.tsx', 'src/pages/Teacher.tsx', 'src/tests/aruku.test.ts']);
  });
});
