import { describe, it, expect, vi, afterEach } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CHANGE_NOTICES,
  CHANGE_NOTICE_SEEN_KEY,
  CHANGE_NOTICE_TEXT,
  hasTrace,
  markNoticeSeen,
  noticeText,
  parseSeenNotices,
  pendingNotice,
  readSeenNotices,
  startNoticeVisit,
  type ChangeNoticeEntry,
  type NoticeWritableStore,
} from '@/lib/changeNotices';
import { STORAGE_KEYS, EXPORTABLE_KEYS } from '@/lib/storageKeys';
import { ALL_TEACHER_IDS } from '@/lib/teachers';
import { TeacherGreeting } from '@/components/quiz/TeacherGreeting';
import { ChangeNotice, NOTICE_AVATAR_PX, NOTICE_OK_SPACE_PX, NOTICE_PANEL_MAX_PX } from '@/components/ChangeNotice';

const FIRST = 'dojo-entrance-2026-12';

function store(init: Record<string, string> = {}): NoticeWritableStore & { m: Map<string, string>; writes: number } {
  const m = new Map(Object.entries(init));
  const s = {
    m,
    writes: 0,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      s.writes += 1;
      m.set(k, v);
    },
  };
  return s;
}

const seenOf = (s: { m: Map<string, string> }) => JSON.parse(s.m.get(CHANGE_NOTICE_SEEN_KEY) ?? '[]') as string[];
const lastTopic = { [STORAGE_KEYS.dojoLastTopic]: JSON.stringify({ topicId: 'doushi-yodan', level: 1, at: '2026-12-01T00:00:00.000Z' }) };

describe('案内の表', () => {
  it('id は重ならず、文は1〜3つで空が無い', () => {
    const ids = CHANGE_NOTICES.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const n of CHANGE_NOTICES) {
      expect(n.lines.length).toBeGreaterThanOrEqual(1);
      expect(n.lines.length).toBeLessThanOrEqual(3);
      for (const l of n.lines) expect(l.trim()).not.toBe('');
    }
  });

  it('最初の案内はホームのあいさつに、短い1文で出す（2026-12-15 先生の指示「文法道場が変わったよぐらいでいい」）', () => {
    const n = CHANGE_NOTICES.find((x) => x.id === FIRST)!;
    expect(n.screen).toBe('home');
    expect(n.lines).toEqual(['文法道場が新しくなりました。']);
    expect(CHANGE_NOTICE_TEXT.ok).toBe('わかった');
  });

  it('先生全員に、その先生の口調の短い1文がある（文法道場のことを言う・30字以内）', () => {
    const n = CHANGE_NOTICES.find((x) => x.id === FIRST)!;
    for (const id of ALL_TEACHER_IDS) {
      const t = n.byTeacher?.[id];
      expect(t, id).toBeTruthy();
      expect(t!, id).toContain('文法道場');
      expect([...t!].length, id).toBeLessThanOrEqual(30);
      expect(noticeText(n, id)).toBe(t);
    }
    expect(noticeText(n, null)).toBe('文法道場が新しくなりました。');
  });

  it('前から使っていた印は変更の前からある道場の鍵だけ（変更と一緒に入る鍵は入れない）', () => {
    const n = CHANGE_NOTICES.find((x) => x.id === FIRST)!;
    expect(n.priorKeys).toEqual(
      expect.arrayContaining([STORAGE_KEYS.dojoLastTopic, STORAGE_KEYS.dojoStartPoint, STORAGE_KEYS.dojoLessonDone, 'kobun-dojo-cats-v1']),
    );
    for (const k of [STORAGE_KEYS.dojoRange, STORAGE_KEYS.dojoTodayDone, STORAGE_KEYS.dojoLastText]) expect(n.priorKeys).not.toContain(k);
  });

  it('見た案内の鍵は kobun.notice.seen で、バックアップの対象に入っている', () => {
    expect(CHANGE_NOTICE_SEEN_KEY).toBe('kobun.notice.seen');
    expect(STORAGE_KEYS.noticeSeen).toBe('kobun.notice.seen');
    expect(EXPORTABLE_KEYS).toContain('kobun.notice.seen');
  });
});

describe('一度だけ出る', () => {
  it('前から使っていた端末には出し、見たことにしたら次からは出ない', () => {
    const s = store(lastTopic);
    const d = pendingNotice('home', s);
    expect(d.notice?.id).toBe(FIRST);
    expect(d.silent).toEqual([]);
    markNoticeSeen(FIRST, s);
    expect(seenOf(s)).toEqual([FIRST]);
    expect(pendingNotice('home', s)).toEqual({ notice: null, silent: [] });
  });

  it.each([
    [STORAGE_KEYS.dojoStartPoint, JSON.stringify({ stage: 2, topicId: 'jodoshi-keri', at: '2026-11-20T00:00:00.000Z' })],
    [STORAGE_KEYS.dojoLessonDone, JSON.stringify(['doushi-katsuyo'])],
    ['kobun-dojo-cats-v1', JSON.stringify({ 用言: true, 助動詞: true })],
  ])('%s だけが残っていても前から使っていたことにする', (key, value) => {
    expect(pendingNotice('home', store({ [key]: value })).notice?.id).toBe(FIRST);
  });

  it('ほかの画面の案内は出さない（画面で分ける）', () => {
    const table: ChangeNoticeEntry[] = [{ id: 'x', screen: 'other' as never, lines: ['a'], priorKeys: [STORAGE_KEYS.dojoLastTopic] }];
    expect(pendingNotice('home', store(lastTopic), table)).toEqual({ notice: null, silent: [] });
  });
});

describe('初めて使う生徒', () => {
  it('印が無ければ出さず、見たことにする（あとで道場を使っても出ない）', () => {
    const s = store();
    const d = pendingNotice('home', s);
    expect(d).toEqual({ notice: null, silent: [FIRST] });
    const v = startNoticeVisit('home', s);
    expect(v.notice).toBeNull();
    v.commitSilent();
    v.commitSilent();
    expect(seenOf(s)).toEqual([FIRST]);
    expect(s.writes).toBe(1);
    // その後に単元ページを使って印が付いても、もう出ない
    s.m.set(STORAGE_KEYS.dojoLastTopic, lastTopic[STORAGE_KEYS.dojoLastTopic]);
    expect(pendingNotice('home', s).notice).toBeNull();
  });

  it('変更と一緒に入る鍵（範囲・今日の文法・教材で絞る）だけでは前から使っていたことにしない', () => {
    const s = store({
      [STORAGE_KEYS.dojoRange]: JSON.stringify({ kind: 'all' }),
      [STORAGE_KEYS.dojoTodayDone]: JSON.stringify({ date: '2026-12-15', n: 8, promoted: 0 }),
      [STORAGE_KEYS.dojoLastText]: 'b621d6ca53',
    });
    expect(pendingNotice('home', s)).toEqual({ notice: null, silent: [FIRST] });
  });

  it('空の配列・空の箱・null は印にしない', () => {
    expect(hasTrace(null)).toBe(false);
    expect(hasTrace(undefined)).toBe(false);
    for (const v of ['', ' ', '[]', '{}', 'null', '""']) expect(hasTrace(v)).toBe(false);
    expect(hasTrace('["doushi-katsuyo"]')).toBe(true);
    expect(pendingNotice('home', store({ [STORAGE_KEYS.dojoLessonDone]: '[]' })).notice).toBeNull();
  });
});

describe('閉じたあと・答えたあとに出ない', () => {
  it('「わかった」で閉じたら見たことになり、次に開いても出ない', () => {
    const s = store(lastTopic);
    const v = startNoticeVisit('home', s);
    v.commitSilent();
    expect(v.notice?.id).toBe(FIRST);
    expect(v.close()).toBe(true);
    expect(seenOf(s)).toEqual([FIRST]);
    expect(startNoticeVisit('home', s).notice).toBeNull();
  });

  it('閉じずに答え始めたとき（1問ごとに呼ばれる）も見たことになり、書くのは1回だけ', () => {
    const s = store(lastTopic);
    const v = startNoticeVisit('home', s);
    v.commitSilent();
    expect(v.close()).toBe(true); // 1問目に答えた
    expect(v.close()).toBe(false); // 2問目・「わかった」を後から押した
    expect(v.close()).toBe(false);
    expect(s.writes).toBe(1);
    expect(startNoticeVisit('home', s).notice).toBeNull();
  });

  it('閉じず・答えずに画面を離れたら、次に開いたときにもう一度出る', () => {
    const s = store(lastTopic);
    startNoticeVisit('home', s).commitSilent();
    expect(startNoticeVisit('home', s).notice?.id).toBe(FIRST);
  });

  it('出す案内が無い回の close は何もしない', () => {
    const s = store();
    const v = startNoticeVisit('home', s);
    expect(v.close()).toBe(false);
    expect(s.m.has(CHANGE_NOTICE_SEEN_KEY)).toBe(false);
  });
});

describe('表に足した次の案内', () => {
  const second: ChangeNoticeEntry = { id: 'next-change', screen: 'home', lines: ['次の変更の一文。'], priorKeys: [] };
  const table = [...CHANGE_NOTICES, second];

  it('最初の案内のあとから使い始めた生徒（最初は見たことにした）にも、次の案内は出る', () => {
    const s = store();
    startNoticeVisit('home', s, CHANGE_NOTICES).commitSilent();
    expect(seenOf(s)).toEqual([FIRST]);
    const v = startNoticeVisit('home', s, table);
    expect(v.notice?.id).toBe('next-change');
    v.close();
    expect(seenOf(s)).toEqual([FIRST, 'next-change']);
    expect(startNoticeVisit('home', s, table).notice).toBeNull();
  });

  it('前の案内をまだ見ていない前からの生徒には、前の案内から1件ずつ出す（後ろの案内を見たことにしない）', () => {
    const s = store(lastTopic);
    const v1 = startNoticeVisit('home', s, table);
    expect(v1.notice?.id).toBe(FIRST);
    v1.commitSilent();
    expect(s.m.has(CHANGE_NOTICE_SEEN_KEY)).toBe(false);
    v1.close();
    const v2 = startNoticeVisit('home', s, table);
    expect(v2.notice?.id).toBe('next-change');
  });

  it('両方の変更のあとに初めて使う生徒には、どちらも出さずに見たことにする', () => {
    const s = store();
    const v = startNoticeVisit('home', s, table);
    expect(v.notice).toBeNull();
    v.commitSilent();
    expect(seenOf(s)).toEqual([FIRST, 'next-change']);
  });
});

describe('壊れた値でも落ちない', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('見た案内の値が壊れていたら空として読み、書くときに正しい配列にする', () => {
    for (const raw of ['{broken', '"x"', '{"a":1}', '42']) {
      expect(parseSeenNotices(raw)).toEqual([]);
      const s = store({ ...lastTopic, [CHANGE_NOTICE_SEEN_KEY]: raw });
      expect(pendingNotice('home', s).notice?.id).toBe(FIRST);
      markNoticeSeen(FIRST, s);
      expect(seenOf(s)).toEqual([FIRST]);
    }
    expect(parseSeenNotices(JSON.stringify([1, null, '', FIRST, FIRST, 'x']))).toEqual([FIRST, 'x']);
  });

  it('印の鍵の中身が壊れていても落ちない（書かれたことはあるので印にする）', () => {
    const s = store({ [STORAGE_KEYS.dojoLastTopic]: '{oops' });
    expect(pendingNotice('home', s).notice?.id).toBe(FIRST);
  });

  it('端末が読めないときは出さず、書けないときも落ちない', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(pendingNotice('home', broken)).toEqual({ notice: null, silent: [] });
    expect(pendingNotice('home', null)).toEqual({ notice: null, silent: [] });
    expect(readSeenNotices(broken)).toEqual([]);
    expect(() => markNoticeSeen(FIRST, broken)).not.toThrow();
    const v = startNoticeVisit('home', broken);
    expect(v.notice).toBeNull();
    expect(() => v.commitSilent()).not.toThrow();
    // 読めるが書けない端末：出すが、閉じても落ちない
    const readOnly = { getItem: store(lastTopic).getItem, setItem: broken.setItem };
    const w = startNoticeVisit('home', readOnly);
    expect(w.notice?.id).toBe(FIRST);
    expect(() => w.close()).not.toThrow();
  });

  it('localStorage が無い環境（既定の端末）でも落ちない', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(startNoticeVisit('home').notice).toBeNull();
    expect(() => markNoticeSeen(FIRST)).not.toThrow();
  });
});

describe('表示の部品（サーバー描画で中身だけ確かめる）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const notice = CHANGE_NOTICES[0];

  it('先生の名前と絵・3文・「わかった」を出す', () => {
    vi.stubGlobal('localStorage', store({ 'kobun.chat.teacher': 'murasaki' }));
    const html = renderToStaticMarkup(createElement(ChangeNotice, { notice, onDismiss: () => {}, voice: true }));
    expect(html).toContain(notice.byTeacher!.murasaki!);
    expect(html).not.toContain(notice.lines[0] + '<');
    expect(html).toContain('わかった');
    expect(html).toContain('紫式部');
    expect(html).toContain('/teachers/murasaki-');
    expect(html).toContain('fixed');
  });

  it('先生の声を切ったときは、絵と名前の無い同じ枠で出す', () => {
    vi.stubGlobal('localStorage', store({ 'kobun.chat.teacher': 'murasaki' }));
    const html = renderToStaticMarkup(createElement(ChangeNotice, { notice, onDismiss: () => {}, voice: false }));
    expect(html).toContain(notice.lines.join(''));
    expect(html).toContain('わかった');
    expect(html).not.toContain('紫式部');
    expect(html).not.toContain('/teachers/');
    expect(html).toContain('data-testid="change-notice"');
  });

  it('案内が無ければ何も出さない', () => {
    expect(renderToStaticMarkup(createElement(ChangeNotice, { notice: null, onDismiss: () => {} }))).toBe('');
  });

  it('高さを抑える指定（V6 の指摘：枠 150px 以下・不透明・小さい絵・3文を詰める・「わかった」は吹き出しの右下）', () => {
    expect(NOTICE_PANEL_MAX_PX).toBe(150);
    expect(NOTICE_AVATAR_PX).toBe(28);
    vi.stubGlobal('localStorage', store());
    const html = renderToStaticMarkup(createElement(ChangeNotice, { notice, onDismiss: () => {}, voice: true }));
    // 枠：高さの上限と不透明の地（透かす color-mix を使わない）
    const panel = html.match(/<div role="status"[^>]*>/)?.[0] ?? '';
    expect(panel).toContain('max-height:150px');
    expect(panel).toContain('background:var(--rw-paper)');
    expect(panel).toContain('overflow-y-auto');
    expect(html).not.toContain('color-mix');
    // 先生の絵は 28px（答え合わせの 36px ではない）
    expect(html).toContain('width:28px');
    expect(html).not.toContain('width:36px');
    // 3文は1つの吹き出しに続けて入れる（1文ごとの行や吹き出しにしない）
    expect(html).toContain(noticeText(notice, 'sei'));
    expect(html).not.toContain('class="block"');
    // 「わかった」は吹き出しの中の右下に小さく、最後の行にその分の幅を空ける
    expect(html).toMatch(/<button[^>]*class="absolute right-1\.5 bottom-1 [^"]*py-0 leading-5[^"]*text-\[12px\][^"]*"[^>]*>わかった<\/button>/);
    expect(html).toContain(`width:${NOTICE_OK_SPACE_PX}px`);
    expect(html).toContain('leading-snug');
  });
});

describe('ホームの先生のあいさつで言う（2026-12-15 先生の指示「ホームの挨拶のところ。最初の一回だけ」）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const n = CHANGE_NOTICES[0];

  it('前から道場を使っていた端末には、季節のあいさつの代わりにその先生の1文を言う', () => {
    vi.stubGlobal('localStorage', store({ ...lastTopic, 'kobun.chat.teacher': 'murasaki' }));
    const html = renderToStaticMarkup(createElement(TeacherGreeting, {}));
    expect(html).toContain(n.byTeacher!.murasaki!);
  });

  it('見たあと・初めて使う端末には言わない（いつものあいさつ）', () => {
    vi.stubGlobal('localStorage', store({ ...lastTopic, 'kobun.chat.teacher': 'murasaki', [CHANGE_NOTICE_SEEN_KEY]: JSON.stringify([n.id]) }));
    expect(renderToStaticMarkup(createElement(TeacherGreeting, {}))).not.toContain('文法道場');
    vi.stubGlobal('localStorage', store({ 'kobun.chat.teacher': 'murasaki' }));
    expect(renderToStaticMarkup(createElement(TeacherGreeting, {}))).not.toContain('文法道場');
  });

  it('昇進のお祝いがあるときはお祝いを先にする（案内は次に回す）', () => {
    vi.stubGlobal('localStorage', store({ ...lastTopic, 'kobun.chat.teacher': 'murasaki' }));
    const html = renderToStaticMarkup(createElement(TeacherGreeting, { promotion: { n: 5, rank: '従五下' } }));
    expect(html).not.toContain(n.byTeacher!.murasaki!);
    expect(html).toContain('昇進');
  });

  it('一度言ったら見たことにする（close）', () => {
    const s = store(lastTopic);
    const v = startNoticeVisit('home', s);
    expect(v.notice?.id).toBe(n.id);
    expect(v.close()).toBe(true);
    expect(startNoticeVisit('home', s).notice).toBeNull();
  });
});
