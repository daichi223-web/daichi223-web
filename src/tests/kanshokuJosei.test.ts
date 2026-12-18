import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROVINCES, defaultPostFor, displayPost, postNames, readChosenPost, writeChosenPost, CHOSEN_POST_KEY, CHOSEN_POST_JOSEI_KEY } from '../lib/kanshoku';
import { KANSHOKU_STAGE_POSTS, NYOBO } from '../lib/kanshokuData';
import { JOSEI_KOUHI_DISPLAY, JOSEI_NOTES, JOSEI_POSTS, JOSEI_SOURCES, JOSEI_STAGES } from '../lib/kanshokuJoseiData';
import { JOSEI_KEITO, isKouhi, joseiCell, joseiOptions, joseiPostAt, joseiPostNames } from '../lib/kanshokuJosei';
import { STAGES, portraitForStage } from '../lib/nobleData';
import { myJoseiArt, stageFace } from '../lib/stageFace';
import { SUGATA_KEY, readSugata, readSugataChoice, writeSugata } from '../lib/sugata';

const ALL_JOSEI = Object.keys(JOSEI_POSTS);

describe('宮仕えの道の表', () => {
  it('21段すべてに、既定の職・候補・解説・装束がそろう', () => {
    expect(JOSEI_STAGES.map((s) => s.n)).toEqual(STAGES.map((s) => s.n));
    for (const s of JOSEI_STAGES) {
      expect(s.posts.map((p) => p.name), `${s.n}`).toContain(s.defaultPost);
      for (const o of joseiOptions(s.n)) {
        expect(JOSEI_POSTS[o.name]?.text.length, `${s.n} ${o.name}`).toBeGreaterThan(10);
        expect(o.marks.length, `${s.n} ${o.name}`).toBeGreaterThan(0);
        expect(JOSEI_POSTS[o.name].sources.every((id) => JOSEI_SOURCES[id])).toBe(true);
      }
      expect(Object.values(s.display).every(Boolean)).toBe(true);
    }
  });

  it('后妃は五位の段から。更衣8〜13・女御12〜19・中宮20〜21', () => {
    const at = (name: string) => JOSEI_STAGES.filter((s) => s.kouhi.some((o) => o.name === name)).map((s) => s.n);
    expect(at('更衣')).toEqual([8, 9, 10, 11, 12, 13]);
    expect(at('女御')).toEqual([12, 13, 14, 15, 16, 17, 18, 19]);
    expect(at('中宮')).toEqual([20, 21]);
    expect(Object.keys(JOSEI_KOUHI_DISPLAY).sort()).toEqual(['更衣', '女御', '中宮'].sort());
  });

  // サーバーは名前だけで姿を見分けるので、1つでも重なると姿を取り違える
  it('殿上の道で名乗れる官職と、名前が1つも重ならない', () => {
    const male = new Set([
      ...STAGES.flatMap((s) => [...postNames(s.n), ...s.post.split('・')]),
      ...Object.values(KANSHOKU_STAGE_POSTS).flatMap((ps) => ps.map((p) => p.name)),
      ...Object.values(PROVINCES).flat().flatMap((p) => [`${p}守`, `${p}介`]),
    ]);
    expect(ALL_JOSEI.filter((p) => male.has(p))).toEqual([]);
    // 位階表の「女房の呼び名」の尚侍・典侍・掌侍だけは同じ名。殿上の道で名乗る候補ではなく解説の項目なので、重なってよい
    expect(NYOBO.posts.map((p) => p.name).filter((p) => ALL_JOSEI.includes(p)).sort()).toEqual(['典侍', '尚侍', '掌侍'].sort());
  });

  it('読みは表示してよいものだけ。論文の読みには典拠が付く。確認用の言い方は画面用のデータに無い', () => {
    for (const [name, p] of Object.entries(JOSEI_POSTS)) {
      if (p.kana !== undefined) expect(p.kana, name).toMatch(/^[ぁ-んー]+$/);
      else expect(p.kanaSource, name).toBeUndefined();
    }
    expect(JOSEI_POSTS.典兵.kanaSource).toContain('専修史学');
    expect(JOSEI_POSTS.尚侍.kanaSource).toBeUndefined();
    const raw = readFileSync(new URL('../lib/kanshokuJoseiData.ts', import.meta.url), 'utf8').split('\n').slice(3).join('\n');
    expect(raw).not.toMatch(/kana_sanko|mark_note|未照合の読み|先生の決定|research\//);
  });

  it('解説は AI 作成・教員未確認の印を持つ', () => {
    for (const p of Object.values(JOSEI_POSTS)) expect(p).toMatchObject({ ai: true, teacherChecked: false });
  });

  it('位階表の列に、すべての職が1度ずつ入る。注がある', () => {
    for (const s of JOSEI_STAGES) {
      expect(JOSEI_KEITO.flatMap((k) => joseiCell(s.n, k.id)).sort(), `${s.n}`).toEqual([...joseiPostNames(s.n)].sort());
    }
    const listed = JOSEI_KEITO.flatMap((k) => k.posts);
    expect([...listed].sort()).toEqual([...ALL_JOSEI].sort());
    expect(JOSEI_NOTES.some((n) => n.text.includes('ゲームの都合'))).toBe(true);
    expect(JOSEI_NOTES.some((n) => n.text.includes('飛んで上がる'))).toBe(true);
    // 絵についての注（小袿の絵・装束の Lv）は1つずつ
    expect(JOSEI_NOTES.filter((n) => n.needsArt)).toHaveLength(2);
    expect(JOSEI_NOTES.filter((n) => n.text.includes('Lv'))).toHaveLength(1);
  });
});

describe('后妃を選んだ人の、次の段の既定', () => {
  it('選ばなければその段の既定の職', () => {
    for (const s of JOSEI_STAGES) expect(joseiPostAt(s.n)).toBe(s.defaultPost);
  });
  it('同じ后妃が選べればそのまま、選べなければその段の后妃の先頭', () => {
    const c = { 8: '更衣' };
    expect([7, 8, 11, 12, 13, 14, 19, 20, 21].map((n) => joseiPostAt(n, c))).toEqual(['女蔵人', '更衣', '更衣', '更衣', '更衣', '女御', '女御', '中宮', '中宮']);
  });
  it('女官に選び直した段から上は、女官の既定に戻る', () => {
    expect([8, 12, 13, 16].map((n) => joseiPostAt(n, { 8: '更衣', 12: '典侍' }))).toEqual(['更衣', '典侍', '典侍', '尚侍']);
  });
  it('その段に無い名前は使わない', () => {
    expect(joseiPostAt(8, { 8: '中宮' })).toBe('掌侍');
    expect(joseiPostAt(8, { 8: '少納言' })).toBe('掌侍');
  });
});

describe('姿の設定と、選んだ官職の控え', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    });
    vi.stubGlobal('window', { dispatchEvent: () => true });
    vi.stubGlobal('CustomEvent', class { constructor(public type: string) {} });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('選ぶまでは殿上の道。壊れた値も殿上の道', () => {
    expect(readSugataChoice()).toBeNull();
    expect(readSugata()).toBe('tenjo');
    store.set(SUGATA_KEY, 'x');
    expect(readSugata()).toBe('tenjo');
    writeSugata('miyazukae');
    expect(store.get(SUGATA_KEY)).toBe('miyazukae');
    expect(readSugata()).toBe('miyazukae');
  });

  it('控えは姿ごとに別。今までの控えのキーと値は変わらない', () => {
    const before = JSON.stringify({ 9: '播磨守' });
    store.set(CHOSEN_POST_KEY, before);
    writeSugata('miyazukae');
    expect(displayPost(STAGES[8])).toBe('掌侍');
    expect(readChosenPost(9)).toBeNull();
    writeChosenPost(9, '更衣');
    expect(displayPost(STAGES[8])).toBe('更衣');
    expect(defaultPostFor(STAGES[8])).toBe('掌侍');
    expect(displayPost(STAGES[13])).toBe('女御');
    expect(defaultPostFor(STAGES[13])).toBe('女御');
    expect(store.get(CHOSEN_POST_KEY)).toBe(before);
    expect(JSON.parse(store.get(CHOSEN_POST_JOSEI_KEY)!)).toEqual({ 9: '更衣' });
    writeSugata('tenjo');
    expect(displayPost(STAGES[8])).toBe('播磨守');
  });

  it('区分・装束・肖像の説明が姿で替わる。后妃は后妃の装い。殿上の道は今までどおり', () => {
    const s = STAGES[7];
    expect(stageFace(s)).toMatchObject({ era: '殿上人', post: '上国守', display: s.display, portraitLabel: portraitForStage(8).label });
    writeSugata('miyazukae');
    expect(stageFace(s)).toMatchObject({ era: '内命婦', post: '掌侍', portraitLabel: '従五位下 ・ 掌侍', partLabel: { robe: '唐衣' } });
    expect(stageFace(s).display.robe).toBe('無紋の唐衣');
    writeChosenPost(8, '更衣');
    expect(stageFace(s).display).toMatchObject({ robe: '小袿（無紋）', train: 'なし' });
    expect(stageFace(s).portraitNote).not.toContain('なし');
    expect(isKouhi(stageFace(STAGES[20]).post)).toBe(true);
  });

  it('自分の肖像と丸い顔の絵の名前は、姿と、名乗っている職で替わる', () => {
    expect(myJoseiArt(8)).toBeNull();
    writeSugata('miyazukae');
    expect(myJoseiArt(8)).toBe('08');
    writeChosenPost(8, '更衣');
    expect([8, 13, 14, 21].map(myJoseiArt)).toEqual(['koui', 'koui', 'nyogo', 'chugu']);
    expect(myJoseiArt(1)).toBe('01');
    expect(myJoseiArt(0)).toBe('01');
    writeSugata('tenjo');
    expect(myJoseiArt(8)).toBeNull();
  });
});
