import { describe, it, expect } from 'vitest';
import {
  rankBoard, visibleRows, neighborsOf, findOvertakes, weeklyJimoku, jimokuText, chartLayout, stepsOf,
  toggleRival, shouldSync, bandOf, weekStartIso, BOARD_TOP, STAGE_LIST_TOP, stageWindow, classNumberLabel, type RankPerson,
} from '../lib/ranking';
import {
  checkNickname, nicknameKey, weekStartJst, scoreCapFor, hasNgWord, HISTORY_FROM_MS, anonNumbers, displayName,
} from '../lib/rankingRules';
import {
  validateUpdate, validateProgress, planProgress, planPromotions, isPostOfStage, postFor,
  defaultPostOf, historyAt, tooSoon, validateHidden,
} from '../../api/_rankingInput';
import { STAGE_MIN_SCORE } from '../lib/nobleData';

const iso = (s: string) => new Date(s).toISOString();
const person = (pid: string, o: Partial<RankPerson> = {}): RankPerson => ({
  pid, nickname: pid, stageN: 1, score: 0, post: '雑任', week: 0, total: 0, promotions: [], ...o,
});

describe('ニックネームの検査', () => {
  it('NFKC・前後の空白を除いて通す', () => {
    const r = checkNickname('　ｋｏｂｕｎ　たろう ');
    expect(r).toEqual({ ok: true, nickname: 'kobun たろう', key: 'kobunたろう' });
  });
  it('1〜12字', () => {
    expect(checkNickname('').ok).toBe(false);
    expect(checkNickname('   ').ok).toBe(false);
    expect(checkNickname('あいうえおかきくけこさし').ok).toBe(true);
    expect(checkNickname('あいうえおかきくけこさしす').ok).toBe(false);
    expect(checkNickname('😀😀😀😀😀😀😀😀😀😀😀😀').ok).toBe(true); // 絵文字も1字
  });
  it('制御文字・見えない文字は不可', () => {
    expect(checkNickname('a\u0000b').ok).toBe(false);
    expect(checkNickname('a​b').ok).toBe(false);
    expect(checkNickname('a\nb').ok).toBe(false);
  });
  it('URL・メール・SNS の ID らしいものは不可', () => {
    for (const s of ['http://x', 'www.abc', 'abc.com', 'ab@cd', '@kobun_tan', 'ｅｘａｍｐｌｅ．ｊｐ'])
      expect(checkNickname(s).ok, s).toBe(false);
    for (const s of ['みかん.', 'v1.2', 'ゆき'])
      expect(checkNickname(s).ok, s).toBe(true);
  });
  it('NG 語（カタカナ・記号を挟んでも）', () => {
    expect(hasNgWord('シネ')).toBe(true);
    expect(hasNgWord('ば・か')).toBe(true);
    expect(hasNgWord('ＦＵＣＫ')).toBe(true);
    expect(checkNickname('運営です').ok).toBe(false);
    expect(hasNgWord('かすみ')).toBe(false);
    expect(hasNgWord('はなこ')).toBe(false);
  });
  it('重複の判定は大小・全半角・空白を同一視', () => {
    expect(nicknameKey('Kobun Taro')).toBe(nicknameKey('ｋｏｂｕｎｔａｒｏ'));
    expect(nicknameKey('ABC')).toBe(nicknameKey('abc'));
    expect(nicknameKey('たろう')).not.toBe(nicknameKey('タロウ'));
  });
  it('API の入力検査', () => {
    // 参加は自動（join は無い）。ニックネームは update で入れ、null か空で消す（匿名に戻る）
    expect(validateUpdate({ nickname: 'ゆき' })).toEqual({ ok: true, value: { nickname: 'ゆき', key: 'ゆき' } });
    expect(validateUpdate({ nickname: null })).toEqual({ ok: true, value: { nickname: null, key: null } });
    expect(validateUpdate({ nickname: '  ' })).toEqual({ ok: true, value: { nickname: null, key: null } });
    expect(validateUpdate({ nickname: '匿名 3' }).ok).toBe(false);
    expect(validateUpdate({ visible: false })).toEqual({ ok: true, value: { visible: false } });
    expect(validateUpdate({ visible: 'no' }).ok).toBe(false);
    expect(validateUpdate({}).ok).toBe(false);
    expect(validateUpdate({ badge: 'ichi' })).toEqual({ ok: true, value: { badge: 'ichi' } });
    expect(validateUpdate({ badge: null })).toEqual({ ok: true, value: { badge: null } });
    expect(validateUpdate({ badge: 'kin' }).ok).toBe(false);
    expect(validateUpdate({ futatsuna: { mae: 'wokashiki', ato: 'hito' } })).toEqual({ ok: true, value: { futatsuna: { mae: 'wokashiki', ato: 'hito' } } });
    expect(validateUpdate({ futatsuna: null })).toEqual({ ok: true, value: { futatsuna: null } });
    expect(validateUpdate({ futatsuna: { mae: 'x', ato: 'hito' } }).ok).toBe(false);
    expect(validateHidden({ pid: '0b6f6d1e-1111-4222-8333-444455556666', hidden: true }).ok).toBe(true);
    expect(validateHidden({ pid: 'x', hidden: true }).ok).toBe(false);
  });
});

describe('週の始まり（月曜0時 JST）', () => {
  it('JST の月曜0時に区切る', () => {
    // 2026-12-09（水）12:00 JST
    expect(weekStartJst(Date.parse('2026-12-09T03:00:00Z'))).toBe(Date.parse('2026-12-06T15:00:00Z'));
    // 月曜 0:00 JST ちょうどはその週
    expect(weekStartJst(Date.parse('2026-12-06T15:00:00Z'))).toBe(Date.parse('2026-12-06T15:00:00Z'));
    // 月曜 8:59 JST（UTC では日曜）
    expect(weekStartJst(Date.parse('2026-12-06T23:59:00Z'))).toBe(Date.parse('2026-12-06T15:00:00Z'));
    // 日曜 23:59 JST は前の週
    expect(weekStartJst(Date.parse('2026-12-06T14:59:00Z'))).toBe(Date.parse('2026-11-29T15:00:00Z'));
    expect(weekStartIso(Date.parse('2026-12-09T03:00:00Z'))).toBe('2026-12-06T15:00:00.000Z');
  });
});

describe('進みの受け取り（サーバー）', () => {
  const now = Date.parse('2026-12-09T03:00:00Z');
  it('点数の上限 = min(3960, 12 × 正解した qid の数)', () => {
    expect(scoreCapFor(0)).toBe(0);
    expect(scoreCapFor(10)).toBe(120);
    expect(scoreCapFor(400)).toBe(3960);
  });
  it('上限で切り詰め、最高値を保ち、段は点数から出し直す', () => {
    const p = planProgress({ score: 100, stageN: 4, post: '下国守' }, { score: 9999, post: null }, 600);
    expect(p.score).toBe(600);
    expect(p.capped).toBe(true);
    expect(p.stageN).toBe(9); // 520 ≤ 600 < 660
    const keep = planProgress({ score: 700, stageN: 10, post: '少弁' }, { score: 300, post: '少弁' }, 3960);
    expect(keep.score).toBe(700);
    expect(keep.stageN).toBe(10);
    expect(keep.post).toBe('少弁');
    expect(planProgress({ score: 0, stageN: 1, post: null }, { score: STAGE_MIN_SCORE[7], post: '少納言' }, 3960)).toMatchObject({ stageN: 8, post: '少納言' });
  });
  it('官職はその段で名乗れるものだけ。外れたら既定', () => {
    expect(isPostOfStage(8, '上国守')).toBe(true);
    expect(isPostOfStage(8, '播磨守')).toBe(true); // 受領の形（守は上国が第8階）
    expect(isPostOfStage(8, '播磨介')).toBe(false); // 第8階に介は無い
    expect(isPostOfStage(5, '播磨介')).toBe(true);
    expect(isPostOfStage(8, '太政大臣')).toBe(false);
    expect(postFor(8, 'ばか')).toBe('上国守');
    expect(defaultPostOf(21)).toBe('太政大臣');
  });
  it('入力の検査：点数は 0〜3960 の整数に、記録の時刻は 2025-04-01〜今だけ', () => {
    const v = validateProgress({ score: 123.9, post: '少録', history: [{ n: 2, at: '2026-05-01T00:00:00Z' }, { n: 0 }, { n: 3, at: '2024-01-01T00:00:00Z' }] }, now);
    expect(v.ok && v.value.score).toBe(123);
    expect(v.ok && v.value.history).toEqual([
      { n: 2, post: null, atMs: Date.parse('2026-05-01T00:00:00Z') },
      { n: 3, post: null, atMs: null },
    ]);
    expect(validateProgress({ score: 'x' }, now).ok).toBe(false);
    expect(validateProgress({ score: 99999 }, now).ok && (validateProgress({ score: 99999 }, now) as { value: { score: number } }).value.score).toBe(3960);
    expect(historyAt(HISTORY_FROM_MS - 1, now)).toBeNull();
    expect(historyAt(now + 3600e3, now)).toBeNull();
  });
  it('まだ記録の無い段だけを作り、下の段が上の段より後にならない', () => {
    const existing = new Map([[1, Date.parse('2026-04-10T00:00:00Z')]]);
    const rows = planPromotions(existing, 4, '下国守', [
      { n: 2, post: '少録', atMs: Date.parse('2026-05-01T00:00:00Z') },
      { n: 4, post: null, atMs: Date.parse('2026-06-01T00:00:00Z') },
    ], now);
    expect(rows.map((r) => r.stage_n)).toEqual([2, 3, 4]);
    expect(rows[0]).toEqual({ stage_n: 2, post: '少録', at: '2026-05-01T00:00:00.000Z' });
    // 3 は記録が無い → 上の段（4）の時刻
    expect(rows[1]).toEqual({ stage_n: 3, post: '大允', at: '2026-06-01T00:00:00.000Z' });
    expect(rows[2]).toEqual({ stage_n: 4, post: '下国守', at: '2026-06-01T00:00:00.000Z' });
    // 記録が無ければ今
    expect(planPromotions(new Map(), 1, '雑任', null, now)).toEqual([{ stage_n: 1, post: '雑任', at: new Date(now).toISOString() }]);
  });
  it('送りすぎ対策（20秒）', () => {
    expect(tooSoon(new Date(now - 5000).toISOString(), now)).toBe(true);
    expect(tooSoon(new Date(now - 25000).toISOString(), now)).toBe(false);
    expect(tooSoon(null, now)).toBe(false);
  });
});

describe('ボードの並べ替え', () => {
  const people = [
    person('a', { week: 10, total: 50, stageN: 5, score: 150 }),
    person('b', { week: 30, total: 40, stageN: 8, score: 400 }),
    person('c', { week: 10, total: 90, stageN: 8, score: 450 }),
    person('d', { week: 5, total: 90, stageN: 2, score: 20 }),
  ];
  it('同じ値は同じ順位（1, 2, 2, 4）', () => {
    expect(rankBoard(people, 'week').map((r) => [r.person.pid, r.rank])).toEqual([['b', 1], ['a', 2], ['c', 2], ['d', 4]]);
    expect(rankBoard(people, 'total').map((r) => [r.person.pid, r.rank])).toEqual([['c', 1], ['d', 1], ['a', 3], ['b', 4]]);
  });
  it('出世争いは位、同じ位は点数', () => {
    expect(rankBoard(people, 'stage').map((r) => r.person.pid)).toEqual(['c', 'b', 'a', 'd']);
  });
  it('上位30人＋離れていれば自分', () => {
    const many = Array.from({ length: 60 }, (_, i) => person(`p${String(i).padStart(2, '0')}`, { total: 100 - i }));
    const rows = rankBoard(many, 'total');
    // 既定は上位50人（BOARD_TOP）＋入っていなければ自分
    expect(visibleRows(rows, 'p55')).toMatchObject({ me: { rank: 56 } });
    expect(visibleRows(rows, 'p55').top).toHaveLength(BOARD_TOP);
    expect(visibleRows(rows, 'p03').me).toBeNull();
    // 出世争いの名簿は30人（STAGE_LIST_TOP）
    expect(visibleRows(rows, 'p35', STAGE_LIST_TOP)).toMatchObject({ me: { rank: 36 } });
    expect(visibleRows(rows, 'p35', STAGE_LIST_TOP).top).toHaveLength(STAGE_LIST_TOP);
  });
  it('すぐ上・すぐ下', () => {
    const rows = rankBoard(people, 'stage');
    expect(neighborsOf(rows, 'b')).toMatchObject({ above: { pid: 'c' }, below: { pid: 'a' } });
    expect(neighborsOf(rows, 'c')).toMatchObject({ above: null, below: { pid: 'b' } });
  });
  it('好敵手は2人まで', () => {
    let r = toggleRival([], 'a');
    r = toggleRival(r.rivals, 'b');
    expect(r.rivals).toEqual(['a', 'b']);
    const full = toggleRival(r.rivals, 'c');
    expect(full).toEqual({ rivals: ['a', 'b'], full: true });
    expect(toggleRival(r.rivals, 'a').rivals).toEqual(['b']);
  });
});

describe('昇進の線・追い越し・今週の除目', () => {
  const now = Date.parse('2026-12-09T03:00:00Z');
  const a = person('a', { nickname: 'あや', stageN: 4, promotions: [[1, iso('2026-04-10'), '雑任'], [2, iso('2026-05-01'), '少録'], [3, iso('2026-06-01'), '大允'], [4, iso('2026-12-08'), '下国守']] });
  const b = person('b', { nickname: 'ぶん', stageN: 3, promotions: [[1, iso('2026-04-05'), '雑任'], [2, iso('2026-04-20'), '少録'], [3, iso('2026-07-01'), '大允']] });
  it('時刻が戻らない階段', () => {
    const p = person('x', { promotions: [[2, iso('2026-06-01'), '少録'], [1, iso('2026-07-01'), '雑任']] });
    expect(stepsOf(p, now).map((s) => s.t)).toEqual([Date.parse('2026-07-01'), Date.parse('2026-07-01')]);
    expect(stepsOf(person('y', { stageN: 3, post: '大允' }), now)).toEqual([{ n: 3, t: now, post: '大允' }]);
  });
  it('追い越しを見つける（同じ段なら先に着いた方が上）', () => {
    const o = findOvertakes([a, b], now);
    // a は 5/1 に第2階（b は 4/20 から第2階）→ 6/1 に第3階で b を追い越す。b は 7/1 に第3階で並ぶだけ。a は 12/8 に第4階（もう前にいる）
    expect(o.map((x) => [x.byName, x.overName, new Date(x.at).toISOString().slice(0, 10)])).toEqual([['あや', 'ぶん', '2026-06-01']]);
  });
  it('今週の除目（1人1行・今週いちばん上がった段）', () => {
    const c = person('c', { nickname: 'ちか', stageN: 9, promotions: [[7, iso('2026-12-01'), '大外記'], [8, iso('2026-12-07T01:00:00Z'), '少納言'], [9, iso('2026-12-08T01:00:00Z'), '衛門佐']] });
    const items = weeklyJimoku([a, b, c], '2026-12-06T15:00:00.000Z');
    expect(items.map((i) => [i.nickname, i.stageN])).toEqual([['ちか', 9], ['あや', 4]]);
    expect(jimokuText({ nickname: 'ちか', stageN: 8, post: '少納言' })).toBe('ちか、従五位下に叙す（少納言）');
  });
  it('図の座標：上が高い位・行の範囲・帯の色', () => {
    const L = chartLayout([{ person: a, role: 'me' }, { person: b, role: 'above' }], { nowMs: now });
    expect(L.rows[0].n).toBeGreaterThan(L.rows[L.rows.length - 1].n);
    expect(L.rows.length).toBe(5); // 1段目〜いちばん上の人（4段目）の1つ上。下が尽きても上へは足さない
    expect(L.rows.every((r, i) => i === 0 || r.y > L.rows[i - 1].y)).toBe(true);
    const me = L.lines.find((l) => l.role === 'me')!;
    expect(me.points.map((p) => p.n)).toEqual([1, 2, 3, 4]);
    expect(me.d.startsWith('M')).toBe(true);
    expect(me.end.x).toBeCloseTo(L.nowX);
    expect(L.marks).toHaveLength(1);
    // 角の官職：自分の線は全部（線の終わりの名前と重なる角は左上へ）。選んでいない人の線には出さない
    expect(L.labels.filter((l) => l.role === 'me').map((l) => l.text)).toEqual(['少録', '大允', '下国守']);
    expect(L.labels.length).toBeLessThanOrEqual(5);
    expect(L.width).toBeGreaterThan(200);
    expect(L.ticks.length).toBeGreaterThan(3); // 月の目盛り
    expect([bandOf(1), bandOf(7), bandOf(8), bandOf(11), bandOf(12), bandOf(21)]).toEqual(['hanada', 'hanada', 'hi', 'hi', 'kuro', 'kuro']);
  });
  it('図：縦はいちばん上の人の1つ上まで・タップで選んだ人の官職を出す', () => {
    const top = Math.max(a.stageN, b.stageN);
    const L = chartLayout([{ person: a, role: 'me' }, { person: b, role: 'top' }], { nowMs: now });
    expect(L.rows[0].n).toBe(top + 1);
    expect(L.labels.some((l) => l.pid === b.pid)).toBe(false);
    const F = chartLayout([{ person: a, role: 'me' }, { person: b, role: 'top' }], { nowMs: now, focusPid: b.pid });
    expect(F.labels.some((l) => l.pid === b.pid)).toBe(true);
  });
});

describe('進みを送るかどうか（端末）', () => {
  const now = 1_000_000_000_000;
  const st = { at: now - 60e3, stageN: 5, score: 150, post: '上国介', historySent: true };
  it('はじめて・段が変わった → すぐ。変わらなければ送らない。点数だけなら5分に1回', () => {
    expect(shouldSync(null, { score: 0, stageN: 1, post: '雑任' }, now)).toBe(true);
    expect(shouldSync({ ...st, historySent: false }, { score: 150, stageN: 5, post: '上国介' }, now)).toBe(true);
    expect(shouldSync(st, { score: 210, stageN: 6, post: '中国守' }, now)).toBe(true);
    expect(shouldSync(st, { score: 150, stageN: 5, post: '上国介' }, now + 3600e3)).toBe(false);
    expect(shouldSync(st, { score: 160, stageN: 5, post: '上国介' }, now)).toBe(false);
    expect(shouldSync(st, { score: 160, stageN: 5, post: '上国介' }, now + 5 * 60e3)).toBe(true);
    // 読み込み途中の低い点数は送らない
    expect(shouldSync(st, { score: 0, stageN: 1, post: '雑任' }, now + 3600e3)).toBe(false);
  });
});

describe('匿名の表示（基本全員参加）', () => {
  it('参加した順に 1, 2, 3…（同じ時刻なら pid の順）', () => {
    const m = anonNumbers([
      { pid: 'c', createdAt: '2026-12-09T03:00:00Z' },
      { pid: 'b', createdAt: '2026-12-09T01:00:00Z' },
      { pid: 'a', createdAt: '2026-12-09T03:00:00Z' },
    ]);
    expect([m.get('b'), m.get('a'), m.get('c')]).toEqual([1, 2, 3]);
  });
  it('ニックネームがあればそれ、無ければ「匿名 N」', () => {
    expect(displayName('ゆき', 4)).toBe('ゆき');
    expect(displayName(null, 4)).toBe('匿名 4');
    expect(displayName('', 2)).toBe('匿名 2');
  });
  it('「匿名」はニックネームに使えない', () => {
    expect(checkNickname('匿名 1').ok).toBe(false);
    expect(checkNickname('とくめい').ok).toBe(true);
  });
});


describe('出世争いの窓（自分の上20人・下10人、その外は人数だけ）', () => {
  const many = Array.from({ length: 60 }, (_, i) => person(`p${String(i).padStart(2, '0')}`, { stageN: 1, score: 1000 - i }));
  const rows = rankBoard(many, 'stage');
  it('真ん中の人', () => {
    const w = stageWindow(rows, 'p30');
    expect(w.rows).toHaveLength(31);
    expect(w.rows[0].person.pid).toBe('p10');
    expect(w.rows[30].person.pid).toBe('p40');
    expect([w.hiddenAbove, w.hiddenBelow]).toEqual([10, 19]);
  });
  it('上の方・下の方の人', () => {
    expect(stageWindow(rows, 'p03')).toMatchObject({ hiddenAbove: 0, hiddenBelow: 46 });
    expect(stageWindow(rows, 'p59')).toMatchObject({ hiddenAbove: 39, hiddenBelow: 0 });
  });
  it('自分がいない（先生）なら上から31人', () => {
    expect(stageWindow(rows, null)).toMatchObject({ hiddenAbove: 0, hiddenBelow: 29 });
  });
});

describe('今月と記録', () => {
  it('月の始まり（JST）と前の月', async () => {
    const { monthStartJst, prevMonthStartJst, jstDateKey, jstDateMs } = await import('../lib/rankingRules');
    // 2026-12-01 08:59 JST（UTC 11/30 23:59）は12月
    const t = Date.UTC(2026, 10, 30, 23, 59);
    expect(jstDateKey(monthStartJst(t))).toBe('2026-12-01');
    expect(jstDateKey(monthStartJst(Date.UTC(2026, 10, 30, 14, 59)))).toBe('2026-11-30'.slice(0, 8) + '01');
    expect(jstDateKey(prevMonthStartJst(jstDateMs('2026-01-01')))).toBe('2025-12-01');
    expect(jstDateMs('2026-12-01')).toBe(monthStartJst(t));
  });
  it('記録の順位は同じ数で同じ順位・10位まで・0問は入れない', async () => {
    const { recordPlaces } = await import('../lib/rankingRules');
    const rows = [50, 40, 40, 30, 0, 20, 19, 18, 17, 16, 15, 15, 14].map((n, i) => ({ id: `u${i}`, n }));
    const top = recordPlaces(rows);
    expect(top.map((r) => r.place)).toEqual([1, 2, 2, 4, 5, 6, 7, 8, 9, 10, 10]);
    expect(top.some((r) => r.n === 0)).toBe(false);
  });
  it('今月のタブは month で並ぶ（無ければ 0）', async () => {
    const { countOf } = await import('../lib/ranking');
    const a = { ...person('a', {}), month: 5 };
    const b = person('b', {});
    expect(countOf(a, 'month')).toBe(5);
    expect(countOf(b, 'month')).toBe(0);
    expect(rankBoard([b, a], 'month')[0].person.pid).toBe('a');
  });
});

describe('ニックネームを決める前の確かめ', () => {
  it('全部にチェックが付いたときだけ決められる', async () => {
    const { NICKNAME_PLEDGES, allPledged } = await import('../lib/nicknamePledge');
    expect(NICKNAME_PLEDGES.length).toBeGreaterThanOrEqual(5);
    expect(new Set(NICKNAME_PLEDGES.map((p) => p.id)).size).toBe(NICKNAME_PLEDGES.length);
    expect(allPledged(new Set())).toBe(false);
    const ids = NICKNAME_PLEDGES.map((p) => p.id);
    expect(allPledged(new Set(ids.slice(1)))).toBe(false);
    expect(allPledged(new Set(ids))).toBe(true);
  });
});

describe('先生の画面の組・番号', () => {
  it('組・番号があれば「1組12番」、無ければ空（生徒の返事には無い）', () => {
    expect(classNumberLabel({ cls: 1, num: 12 })).toBe('1組12番');
    expect(classNumberLabel({ cls: 3, num: null })).toBe('3組');
    expect(classNumberLabel({})).toBe('');
  });
});
