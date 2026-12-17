import { beforeEach, describe, expect, it } from 'vitest';
import {
  GYO_KINDS, adoptSaved, countAnswer, doneCounts, emptyGyo, gyoProgress, gyoView, mergeSaved, noteGyoAnswer, readGyo, reportOf, savedKey, startGyo, writeGyo,
  type GyoSaved, type GyoState,
} from '../lib/gyo';
import { SHUGYO_STEPS, beginShugyo, nextShugyo, readGyoFor, shugyoStepOf, writeShukke } from '../lib/shugyo';
import { mergeShugyo, startShugyo, validateShugyo } from '../../api/_rankingInput';

// テストは node で動くので、localStorage と window の代わりを置く
const mem = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
  },
  window: { dispatchEvent: () => true },
});

const day = (d: number, h = 12) => new Date(2026, 11, d, h);
const answer = (s: GyoState, n: number, a: Parameters<typeof countAnswer>[1], at = day(17)) => {
  for (let i = 0; i < n; i++) s = countAnswer(s, a, at);
  return s;
};
const word = (correct: boolean) => ({ targetType: 'word', format: 'meaning-choice', correct });

describe('修行（自分で選んでやり遂げる）', () => {
  it('段は点数で届く段と、やり遂げた修行の数＋1の低い方', () => {
    const top = SHUGYO_STEPS[15].minScore;
    expect(shugyoStepOf(top).n).toBe(16);
    expect(shugyoStepOf(top, 0).n).toBe(1);
    expect(shugyoStepOf(top, 5).n).toBe(6);
    expect(shugyoStepOf(0, 9).n).toBe(1);
    expect(nextShugyo(top, 5)).toMatchObject({ need: 0, needGyo: true });
  });
  it('安居：1日10問以上の日を5日でやり遂げる', () => {
    let s = startGyo(emptyGyo(), 'ango');
    for (let d = 1; d <= 4; d++) s = answer(s, 12, word(false), day(d));
    expect(gyoProgress(s)).toBe(4);
    s = answer(s, 9, word(true), day(5));
    expect(s.cur?.k).toBe('ango');
    s = answer(s, 1, word(true), day(5));
    expect(s.cur).toBeNull();
    expect(doneCounts(s).ango).toBe(1);
  });
  it('安居：数えるのは選んだあとの答えだけ（その日にもう答えた分は入れず、選んでから10問で1日）', () => {
    for (const before of [9, 10, 25]) {
      let s = startGyo(answer(emptyGyo(), before, word(true)), 'ango');
      s = answer(s, 9, word(true));
      expect(gyoProgress(s), `選ぶ前に${before}問`).toBe(0);
      s = answer(s, 1, word(true));
      expect(gyoProgress(s)).toBe(1);
      expect(gyoProgress(answer(s, 30, word(true)))).toBe(1); // 同じ日は1日ぶんだけ
    }
  });
  it('安居：選び直すと、その日の途中の問題数も0から。やり遂げた日に続けて選んでも、選んでから10問で1日', () => {
    let s = answer(startGyo(emptyGyo(), 'ango'), 6, word(true));
    s = answer(startGyo(startGyo(s, 'shakyo'), 'ango'), 4, word(true));
    expect(gyoProgress(s)).toBe(0);
    for (let d = 17; d <= 21; d++) s = answer(s, 10, word(true), day(d));
    expect(doneCounts(s).ango).toBe(1);
    s = answer(startGyo(s, 'ango'), 10, word(true), day(21));
    expect(gyoProgress(s)).toBe(1);
  });
  it('竪義：挑んでから10問で8問以上なら及第、7問なら落第して次の10問で受け直し', () => {
    let s = startGyo(emptyGyo(), 'ryugi');
    s = answer(s, 7, word(true));
    s = answer(s, 3, word(false));
    expect(s.lastExam).toMatchObject({ ok: 7, pass: false });
    expect(s.cur?.k).toBe('ryugi');
    s = answer(s, 8, word(true));
    s = answer(s, 2, word(false));
    expect(s.cur).toBeNull();
    expect(doneCounts(s).ryugi).toBe(1);
  });
  it('読経は読解テストの正解、写経は記述の正解だけを数える（もう一度の問題は数えない）', () => {
    let s = startGyo(emptyGyo(), 'dokkyo');
    s = answer(s, 14, { targetType: 'readq', correct: true });
    s = answer(s, 5, { targetType: 'readq', correct: false });
    s = answer(s, 5, word(true));
    expect(gyoProgress(s)).toBe(14);
    s = answer(s, 1, { targetType: 'readq', correct: true });
    expect(doneCounts(s).dokkyo).toBe(1);
    s = startGyo(s, 'shakyo');
    s = answer(s, 9, { targetType: 'word', format: 'meaning-writing', correct: true });
    s = answer(s, 3, { targetType: 'word', format: 'meaning-writing', correct: true, retry: true });
    s = answer(s, 3, { targetType: 'word', format: 'meaning-choice', correct: true });
    expect(gyoProgress(s)).toBe(9);
  });
  it('挑んでいる修行に関係のない答えでは、何も変わらない（番号も増えない）', () => {
    const writing = { targetType: 'word', format: 'meaning-writing', correct: true };
    const reading = { targetType: 'readq', correct: true };
    const same = (s: GyoState, ...as: Parameters<typeof countAnswer>[1][]) => as.forEach((a) => expect(countAnswer(s, a, day(17)), JSON.stringify(a)).toBe(s));
    same(emptyGyo(), word(true), word(false), writing, reading);
    same(startGyo(emptyGyo(), 'shakyo'), word(true), reading, { ...writing, correct: false }, { ...writing, retry: true }, { ...writing, correct: undefined });
    same(startGyo(emptyGyo(), 'dokkyo'), word(true), writing, { ...reading, correct: false }, { ...reading, retry: true });
    same(startGyo(emptyGyo(), 'ryugi'), { ...word(true), retry: true }, { ...word(true), correct: undefined });
    // 安居は、その日の10問が済んだら次の日まで動かない
    same(answer(startGyo(emptyGyo(), 'ango'), 10, word(false)), word(true), writing, reading);
  });
  it('竪義の10問にも、もう一度の問題は数えない', () => {
    let s = answer(startGyo(emptyGyo(), 'ryugi'), 4, word(true));
    s = answer(s, 5, { ...word(true), retry: true });
    expect(gyoView(s)?.n).toBe(4);
  });
  it('替えると、前の修行の進みは捨てる（戻しても0から）', () => {
    let s = answer(startGyo(emptyGyo(), 'dokkyo'), 9, { targetType: 'readq', correct: true });
    s = startGyo(startGyo(s, 'ryugi'), 'dokkyo');
    expect(gyoProgress(s)).toBe(0);
    expect(doneCounts(answer(s, 14, { targetType: 'readq', correct: true })).dokkyo).toBe(0);
  });
  it('点数より先に修行をためない（修行が要るのは、段がやり遂げた数に追いついたときだけ）', () => {
    expect(nextShugyo(0, 1)).toMatchObject({ need: SHUGYO_STEPS[1].minScore, needGyo: false });
    expect(nextShugyo(SHUGYO_STEPS[1].minScore, 1)?.needGyo).toBe(true);
  });
  it('画面に出す進み：竪義は受けている問題の数、ほかはやり遂げるまでの数', () => {
    expect(gyoView(emptyGyo())).toBeNull();
    let s = answer(startGyo(emptyGyo(), 'ryugi'), 6, word(true));
    expect(gyoView(s)).toEqual({ n: 6, goal: 10, unit: '問' });
    expect(reportOf(s)).toMatchObject({ cur: 'ryugi', prog: 6, goal: 10, ok: 6 });
    s = answer(startGyo(emptyGyo(), 'ango'), 10, word(true));
    expect(gyoView(s)).toEqual({ n: 1, goal: 5, unit: '日' });
  });
  it('サーバーに送る中身は、番号・種類・数と（安居だけ）答えた日だけで、検査を通っても変わらない', () => {
    let s = startGyo(emptyGyo(), 'shakyo');
    s = answer(s, 3, { targetType: 'word', format: 'meaning-writing', correct: true });
    const r = reportOf(s);
    expect(r).toEqual({ rev: 4, cur: 'shakyo', prog: 3, goal: 10, ok: 0, day: '', dayN: 0, done: { ango: 0, ryugi: 0, dokkyo: 0, shakyo: 0, mae: 0 } });
    expect(validateShugyo({ shugyo: r })).toEqual({ ok: true, value: r });
    const a = reportOf(answer(startGyo(s, 'ango'), 13, word(true)));
    expect(a).toEqual({ rev: 6, cur: 'ango', prog: 1, goal: 5, ok: 0, day: '2026-12-17', dayN: 10, done: r.done });
    expect(validateShugyo({ shugyo: a })).toEqual({ ok: true, value: a });
    expect(validateShugyo({ shugyo: { ...r, cur: 'x' } }).ok).toBe(false);
    expect(validateShugyo({ shugyo: { ...r, rev: -1 } }).ok).toBe(false);
    expect(validateShugyo({ shugyo: {} }).ok).toBe(false);
  });
});

describe('端末を2台使う（端末の mergeSaved・サーバーの mergeShugyo）', () => {
  const writing = { targetType: 'word', format: 'meaning-writing', correct: true };
  const reading = { targetType: 'readq', correct: true };
  /** 送って、返事を合わせる（ranking.ts の sendShugyo と同じ順） */
  const sync = (db: GyoSaved, s: GyoState | null): [GyoSaved, GyoState] => {
    const next = s ? mergeShugyo(db, reportOf(s)) : db;
    const mine = mergeSaved(s, next);
    expect(savedKey(reportOf(mine))).toBe(savedKey(next)); // 合わせたあとは同じ中身＝もう一度送ることはない
    return [next, mine];
  };

  it('でたらめな順に2台を使っても（途中でログアウトしても）、1台で続けたのと同じになる', () => {
    let seed = 1;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let game = 0; game < 300; game++) {
      let db: GyoSaved = startShugyo(rnd(4));
      let one = mergeSaved(null, db);
      const dev: (GyoState | null)[] = [null, null];
      let at = 0;
      let d = 1;
      dev[0] = mergeSaved(null, db);
      for (let i = 0; i < 150; i++) {
        const op = rnd(12);
        if (op === 0) {
          [db, dev[at]] = sync(db, dev[at]); // ホームに戻ったとき
          if (rnd(3) === 0) dev[at] = null; // ログアウト
          at = 1 - at;
          dev[at] = mergeSaved(dev[at], db); // もう1台を開いたとき
        } else if (op === 1) d++;
        else {
          const k = GYO_KINDS[rnd(4)];
          const a = [word(true), word(false), writing, reading, { ...writing, retry: true }][rnd(5)];
          const go = (s: GyoState) => (op === 2 && !s.cur ? startGyo(s, k, day(d)) : countAnswer(s, a, day(d)));
          one = go(one);
          dev[at] = go(dev[at]!);
        }
      }
      expect(reportOf(dev[at]!)).toEqual(reportOf(one));
    }
  });
  it('古いままの端末を開いただけでは、もう1台で進めた修行は消えない', () => {
    let phone = mergeSaved(null, { ...startShugyo(), rev: 5, done: { ango: 1 } });
    let [db] = sync(startShugyo(), phone);
    let school = mergeSaved(null, db);
    school = answer(startGyo(school, 'shakyo'), 10, writing);
    for (let d = 1; d <= 3; d++) school = answer(d === 1 ? startGyo(school, 'ango') : school, 10, word(true), day(d));
    [db] = sync(db, school);
    expect(db).toMatchObject({ cur: 'ango', prog: 3, done: { ango: 1, shakyo: 1 } });
    // 電話が先に送ってしまっても（番号が小さいので）控えは変わらず、電話も続きからになる
    [db, phone] = sync(db, phone);
    expect(db).toMatchObject({ cur: 'ango', prog: 3, done: { ango: 1, shakyo: 1 } });
    expect(gyoView(phone)).toEqual({ n: 3, goal: 5, unit: '日' });
  });
  it('もう1台で関係のない問題をたくさん解いていても（まだ送っていなくても）、進めた修行は消えない', () => {
    for (const known of [false, true]) {
      // known＝iPad も写経を選んだところまでは知っている
      const start = known ? startGyo(emptyGyo(), 'shakyo') : emptyGyo();
      const ipad = answer(mergeSaved(null, reportOf(start)), 30, word(true));
      const phone = answer(known ? mergeSaved(null, reportOf(start)) : startGyo(emptyGyo(), 'shakyo'), 6, writing);
      let [db] = sync(reportOf(start), phone);
      let mine: GyoState;
      [db, mine] = sync(db, ipad);
      expect(db).toMatchObject({ cur: 'shakyo', prog: 6 });
      expect(gyoView(mine)).toEqual({ n: 6, goal: 10, unit: '問' });
    }
  });
  it('安居：1日にたくさん答えた端末ではなく、お勤めの日の多い端末が残る（送る順によらない）', () => {
    const start = reportOf(startGyo(emptyGyo(), 'ango'));
    let many = mergeSaved(null, start);
    for (let d = 1; d <= 3; d++) many = answer(many, 10, word(true), day(d));
    const once = answer(mergeSaved(null, start), 60, word(true), day(4));
    for (const [a, b] of [[many, once], [once, many]]) {
      let [db] = sync(start, a);
      [db] = sync(db, b);
      expect(db).toMatchObject({ cur: 'ango', prog: 3 });
    }
  });
  it('安居：その日の途中の問題数も引き継ぐ（電話で6問、同じ日に学校で4問で1日ぶん）。番号が同じなら多い方・後の日', () => {
    const start = reportOf(startGyo(emptyGyo(), 'ango'));
    let school = answer(mergeSaved(null, start), 2, word(true)); // もう2問答えてあった
    let [db] = sync(start, school);
    let phone: GyoState;
    [db, phone] = sync(db, answer(mergeSaved(null, start), 6, word(true)));
    expect(db).toMatchObject({ prog: 0, dayN: 6 });
    [db, school] = sync(db, school);
    expect(school.dayN).toBe(6);
    expect(gyoProgress(answer(school, 3, word(true)))).toBe(0);
    expect(gyoProgress(answer(school, 4, word(true)))).toBe(1);
    // 次の日の1問は、前の日の6問より新しい
    [db] = sync(db, answer(phone, 1, word(true), day(18)));
    expect(db).toMatchObject({ day: '2026-12-18', dayN: 1 });
    expect(sync(db, school)[0]).toMatchObject({ day: '2026-12-18', dayN: 1 });
  });
  it('前に読んだ古い控えが後から届いても、端末の新しい進みは戻らない', () => {
    const old = reportOf(answer(startGyo(emptyGyo(), 'shakyo'), 6, writing));
    let s = answer(mergeSaved(null, old), 2, writing);
    expect(mergeSaved(s, old)).toBe(s);
    s = answer(s, 2, writing); // やり遂げた
    expect(mergeSaved(s, old)).toBe(s);
    expect(doneCounts(s).shakyo).toBe(1);
  });
  it('2台で別々に進めてしまったときも、やり遂げた数は減らず、進んだ数の多い方の修行が残る', () => {
    const start = reportOf(startGyo(emptyGyo(), 'shakyo'));
    const a = answer(mergeSaved(null, start), 10, writing); // 写経をやり遂げた
    const b = answer(startGyo(mergeSaved(null, start), 'dokkyo'), 12, reading); // もう1台では読経に替えて12問
    let [db] = sync(start, a);
    let mine: GyoState;
    [db, mine] = sync(db, b);
    expect(db).toMatchObject({ cur: 'dokkyo', prog: 12, done: { shakyo: 1 } });
    expect(mine.cur?.k).toBe('dokkyo');
    expect(sync(db, a)[1].cur?.k).toBe('dokkyo');
  });
  it('番号が同じで中身が違うときは、送った端末の方が残る', () => {
    const [db] = sync(reportOf(startGyo(emptyGyo(), 'shakyo')), startGyo(emptyGyo(), 'dokkyo'));
    expect(db.cur).toBe('dokkyo');
  });
  it('前の段の分（mae）はサーバーの数だけを使う。端末が多く言っても少なく言っても変わらない', () => {
    const local = { ...emptyGyo(), rev: 9, done: Array.from({ length: 8 }, () => ({ k: 'mae' as const, at: '' })) };
    const [db, s] = sync(startShugyo(5), local);
    expect(db.done?.mae).toBe(5);
    expect(doneCounts(s).mae).toBe(5);
    expect(doneCounts(mergeSaved(emptyGyo(), db)).mae).toBe(5);
  });
  it('竪義は、もう1台でも受けている10問の続きから', () => {
    let s = answer(startGyo(emptyGyo(), 'ryugi'), 5, word(true));
    s = answer(s, 1, word(false));
    const t = mergeSaved(null, reportOf(s));
    expect(t.exam).toEqual({ n: 6, ok: 5 });
    expect(doneCounts(answer(answer(t, 3, word(true)), 1, word(false))).ryugi).toBe(1);
    expect(doneCounts(answer(answer(t, 2, word(true)), 2, word(false))).ryugi).toBe(0);
  });
  it('こわれた控えでも落ちない', () => {
    expect(mergeSaved(null, {})).toEqual(emptyGyo());
    const bad = { rev: 3, cur: 'x', prog: -1, day: 5, done: { ango: Number.NaN, shakyo: 1e9 } } as unknown as GyoSaved;
    expect(mergeSaved(null, bad)).toMatchObject({ cur: null, day: '', dayN: 0 });
    expect(mergeSaved(null, bad).done).toHaveLength(100);
    const next = reportOf(startGyo(emptyGyo(), 'ango'));
    for (const broken of [null, 'x', [], { done: 'x' }, { rev: 'a', cur: 5 }]) expect(mergeShugyo(broken, next)).toEqual(next);
  });
});

describe('端末の記録', () => {
  beforeEach(() => mem.clear());
  const writing = { targetType: 'word', format: 'meaning-writing', correct: true };

  it('出家していない人の答えは数えない。還俗しているあいだも数えず、また出家したら続きから', () => {
    noteGyoAnswer(writing);
    expect(readGyo()).toBeNull();
    beginShugyo();
    writeShukke(true);
    writeGyo(startGyo(readGyo()!, 'shakyo'));
    for (let i = 0; i < 4; i++) expect(noteGyoAnswer(writing)).toBe(true);
    expect(noteGyoAnswer(word(true))).toBe(false); // 写経に関係のない答え
    writeShukke(false);
    for (let i = 0; i < 4; i++) expect(noteGyoAnswer(writing)).toBe(false);
    expect(gyoProgress(readGyo()!)).toBe(4);
    beginShugyo();
    writeShukke(true);
    noteGyoAnswer(writing);
    expect(gyoProgress(readGyo()!)).toBe(5);
  });
  it('控えが届くまでは、点数で上がっていた段のまま見せる（覚えない・数えない）。新しく出家した人は1段目から', () => {
    writeShukke(true);
    for (const score of [0, 15, 700, 3960]) expect(shugyoStepOf(score, readGyoFor(score).done.length)).toBe(shugyoStepOf(score));
    noteGyoAnswer(writing);
    expect(readGyo()).toBeNull();
    writeShukke(true, startShugyo(8));
    expect(doneCounts(readGyo()!).mae).toBe(8);
    mem.clear();
    beginShugyo();
    writeShukke(true);
    expect(shugyoStepOf(700, readGyoFor(700).done.length).n).toBe(1);
  });
  it('届いた控えを覚え、端末の方が進んだときだけ違いが出る（＝送る）', () => {
    const same = () => savedKey(reportOf(readGyo()!)) === localStorage.getItem('kobun.ranking.shugyoSent');
    writeShukke(true, startShugyo(2));
    expect(same()).toBe(true);
    noteGyoAnswer(writing); // まだ修行を選んでいない
    expect(same()).toBe(true);
    writeGyo(startGyo(readGyo()!, 'shakyo'));
    noteGyoAnswer(writing);
    expect(same()).toBe(false);
    // DB から戻ると鍵の並びが変わるが、中身が同じなら同じとみなす
    const back = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(reportOf(readGyo()!)).reverse())));
    adoptSaved(back);
    expect(same()).toBe(true);
  });
});
