import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPastBonds, applyPastBondsFromDevice, bondStage, DAILY_MIN, pastBondsPending, initTeacherBond, markStageSaid, noteBondAnswer, stageIsNew, stageOfDays } from '../lib/teacherBond';
import { pastBondsOf } from '../lib/teacherBondDays';
import { isPoliteStage, lessonLinesFor, stageUpLine, toneGreeting, wordLinesFor } from '../lib/teacherTone';
import { loadTone, toneLinesOf } from '../lib/teacherToneStore';
import { TEACHER_LINES } from '../lib/teacherLines';
import { TEACHER_LESSON_LINES } from '../lib/teacherLessonLinesData';
import { LESSON_LINE_KEYS } from '../lib/teacherLessonLines';
import { EXPORTABLE_KEYS } from '../lib/storageKeys';
import { drillThread } from '../lib/kobun/drillThread';
import type { GrammarDrill } from '../lib/kobun/types';
import { ALL_TEACHER_IDS, type TeacherId } from '../lib/teachers';

// テストは node で動くので、localStorage の代わりを置く
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'clear'> }).localStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => void mem.set(k, String(v)),
  removeItem: (k) => void mem.delete(k),
  clear: () => mem.clear(),
};

const day = (n: number) => new Date(2026, 3, 1 + n, 20);
const answer = (n: number, times: number, teacher?: string) => {
  for (let i = 0; i < times; i++) noteBondAnswer(teacher, day(n));
};

describe('親しさの日数', () => {
  beforeEach(() => localStorage.clear());

  it('新しい端末は段1から。1日10問で1日と数え、次の日に段が上がる', () => {
    initTeacherBond();
    expect(bondStage('sei', day(0))).toBe(1);
    answer(0, DAILY_MIN);
    answer(1, DAILY_MIN - 1); // 足りない日は数えない
    answer(2, 200); // 何問解いても1日
    answer(3, DAILY_MIN);
    expect(bondStage('sei', day(3))).toBe(1); // 3日目のその日のうちは変わらない
    expect(bondStage('sei', day(4))).toBe(2);
    expect(bondStage('sei', day(200))).toBe(2); // 休んでも下がらない
  });

  it('先生ごとに別。渡さなければ選んでいる先生', () => {
    initTeacherBond();
    localStorage.setItem('kobun.chat.teacher', 'koshikibu');
    for (let d = 0; d < 7; d++) answer(d, DAILY_MIN);
    expect(bondStage('koshikibu', day(9))).toBe(3);
    expect(bondStage('sei', day(9))).toBe(1);
    answer(9, 1, 'michizane');
    expect(JSON.parse(localStorage.getItem('kobun.teacher.bond')!).michizane.total).toBe(1);
  });

  it('前から使っている端末は、今の先生だけ段4から。ほかの先生は段1。段4の一言は言わない', () => {
    localStorage.setItem('kobun-quiz-type-correct', '{}');
    localStorage.setItem('kobun.chat.teacher', 'michizane');
    initTeacherBond();
    expect(bondStage('michizane')).toBe(4);
    expect(stageIsNew('michizane', 4)).toBe(false);
    expect(bondStage('sei')).toBe(1);
  });

  it('これまでの記録から日数を出す：日本時間の1日に同じ先生と10問。印の無い回答は、その日の先生か今の先生', () => {
    const at = (d: number, h: number, n: number, teacher: string | null) =>
      Array.from({ length: n }, () => ({ at: new Date(Date.UTC(2026, 3, d, h)).toISOString(), teacher }));
    const now = Date.UTC(2026, 3, 10, 3);
    const past = pastBondsOf(
      [
        ...at(1, 3, 10, 'sei'), // 1日
        ...at(2, 14, 5, 'sei'), ...at(2, 15, 5, 'sei'), // 23時と翌0時に分かれるので、どちらも足りない
        ...at(4, 3, 6, 'sei'), ...at(4, 3, 4, null), // 文法の分を足して1日
        ...at(5, 3, 12, null), // 先生の印が無い日は、いまの先生
        ...at(10, 2, 30, 'sei'), // 今日の分は別に返す
      ],
      'teika',
      now,
    );
    expect(past.sei).toEqual({ d: 2, today: 30, total: 60 });
    expect(past.teika).toEqual({ d: 1, today: 0, total: 12 });
  });

  it('前から使っている端末：取り込んだら、やった日数の段になる。取り込みは1回だけ', () => {
    localStorage.setItem('kobun-quiz-type-correct', '{}');
    initTeacherBond();
    answer(50, 3);
    expect(bondStage('sei', day(50))).toBe(4);
    expect(pastBondsPending()).toBe(true);
    applyPastBonds({ sei: { d: 40, today: 12, total: 900 }, teika: { d: 3, today: 0, total: 45 } }, day(50));
    expect(bondStage('sei', day(50))).toBe(6);
    expect(bondStage('teika', day(50))).toBe(2);
    expect(stageIsNew('sei', 6)).toBe(false); // もう会っている先生は言い直さない
    expect(stageIsNew('murasaki', 1)).toBe(true);
    expect(pastBondsPending()).toBe(false);
    applyPastBonds({ sei: { d: 1, today: 0, total: 10 } }, day(50));
    expect(bondStage('sei', day(50))).toBe(6);
    answer(51, DAILY_MIN);
    expect(JSON.parse(localStorage.getItem('kobun.teacher.bond')!).sei.d).toBe(42); // 40日＋取り込んだ日＋次の日
  });

  it('やった分が少なければ、仮の段4から下がる。記録が無ければ段1', () => {
    localStorage.setItem('kobun-quiz-type-correct', '{}');
    initTeacherBond();
    applyPastBonds({}, day(0));
    expect(bondStage('sei', day(0))).toBe(1);
    expect(stageIsNew('sei', 1)).toBe(true);
  });

  it('お試しの端末は、端末に残る連続学習日数から', () => {
    localStorage.setItem('kobun.streak.longest', '8');
    localStorage.setItem('kobun.chat.teacher', 'sei');
    initTeacherBond();
    applyPastBondsFromDevice();
    expect(bondStage('sei')).toBe(3);
  });

  it('段の一言は1回だけ', () => {
    initTeacherBond();
    expect(stageIsNew('sei', 1)).toBe(true);
    markStageSaid('sei', 1);
    expect(stageIsNew('sei', 1)).toBe(false);
    expect(stageIsNew('sei', 2)).toBe(true);
  });

  it('壊れた記録でも止まらず、今までの口調になる', () => {
    localStorage.setItem('kobun.teacher.bond', '{{');
    expect(bondStage('sei')).toBe(4);
  });

  it('日数の区切りと、書き出しの対象', () => {
    expect([0, 2, 3, 6, 7, 13, 14, 24, 25, 39, 40, 59, 60, 999].map(stageOfDays)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
    expect(EXPORTABLE_KEYS).toContain('kobun.teacher.bond');
  });
});

describe('段ごとの台詞', () => {
  const ids = ALL_TEACHER_IDS as readonly TeacherId[];

  it('読み込む前と、読み込めないときは、今までの台詞そのもの', async () => {
    expect(wordLinesFor('murasaki', 1)).toBe(TEACHER_LINES.murasaki);
    expect(lessonLinesFor('murasaki', 1)).toBe(TEACHER_LESSON_LINES.murasaki);
    expect(stageUpLine('murasaki', 1)).toBeNull();
    // 上の呼び出しで始まった読み込みは、テストでは通信できないので失敗する
    await loadTone('murasaki');
    vi.stubGlobal('fetch', async (path: string) =>
      existsSync(`public${path}`)
        ? new Response(readFileSync(`public${path}`, 'utf8'), { headers: { 'content-type': 'application/json' } })
        : new Response('', { status: 404 }),
    );
    await loadTone('murasaki');
    expect(toneLinesOf('murasaki')).toBeUndefined(); // 1分は取り直さない
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
    await loadTone('inai');
    expect(toneLinesOf('inai')).toBeUndefined();
    await Promise.all(ids.map(loadTone));
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('先生全員ぶんある', () => {
    for (const id of ids) expect(toneLinesOf(id), id).toBeDefined();
  });

  it('段を渡さないときは今までの台詞そのもの。段4は今までの台詞に厳しめの文（正解6・不正解6）を足したもの', () => {
    expect(wordLinesFor('sei')).toBe(TEACHER_LINES.sei);
    const w = wordLinesFor('sei', 4);
    const extra = toneLinesOf('sei')!.usual!;
    expect(w.correct).toEqual([...TEACHER_LINES.sei.correct, ...extra.correct]);
    expect(w.wrong).toEqual([...TEACHER_LINES.sei.wrong, ...extra.wrong]);
    expect(w.trap).toBe(TEACHER_LINES.sei.trap);
    expect(wordLinesFor('sei', 4)).toBe(w); // 同じ配列を返す（前回の文を覚えるため）
    for (const id of ids) {
      const l = lessonLinesFor(id, 4);
      const u = TEACHER_LESSON_LINES[id];
      if (!u) expect(l, id).toBeUndefined();
      else expect(l!.drillWrong, id).toEqual([...u.drillWrong, ...toneLinesOf(id)!.usual!.drillWrong]);
    }
  });

  it('6つの段に 正解・不正解・ホーム20・文法。段2からは厳しめの文が入る。先生の中で重複なし・変数の書き忘れなし', () => {
    for (const id of ids) {
      const t = toneLinesOf(id)!;
      expect(Object.keys(t.stages)).toEqual(['1', '2', '3', '5', '6', '7']);
      const all = Object.entries(t.stages).flatMap(([n, s]) => {
        // 段1は叱らない（2026-12-22「叱るのは三日ぐらい経ってから」）。段2から正解・不正解に6文、文法に2文ずつ足す
        const want = n === '1' ? [30, 30, 20, 10, 10] : [36, 36, 20, 12, 12];
        expect([s.correct, s.wrong, s.home, s.drillCorrect, s.drillWrong].map((x) => x.length), `${id} 段${n}`).toEqual(want);
        for (const x of [...s.wrong, ...s.drillWrong]) expect(x).toContain('「{正解}」');
        for (const x of [...s.correct, ...s.home, ...s.drillCorrect]) expect(x).not.toMatch(/[{}]/);
        return Object.values(s).flat();
      });
      const u = t.usual!;
      expect([u.correct, u.wrong, u.drillCorrect, u.drillWrong].map((x) => x.length), id).toEqual([6, 6, 2, 2]);
      for (const x of [...u.wrong, ...u.drillWrong]) expect(x).toContain('「{正解}」');
      all.push(...Object.values(u).flat());
      expect(new Set(all).size).toBe(all.length);
      for (let n = 1; n <= 7; n++) expect(stageUpLine(id, n)).toBeTruthy();
    }
  });

  it('敬語の段では、判定のほかの一言も今の口調にならない', () => {
    for (const id of ids) {
      for (const n of [1, 2, 3]) {
        expect(isPoliteStage(id, n)).toBe(true);
        const w = wordLinesFor(id, n);
        for (const k of Object.keys(TEACHER_LINES[id]) as (keyof typeof w)[]) expect(w[k]).not.toBe(TEACHER_LINES[id][k]);
        const l = lessonLinesFor(id, n)!;
        for (const k of LESSON_LINE_KEYS) expect(l[k], k).not.toBe(TEACHER_LESSON_LINES[id]?.[k]);
      }
    }
  });

  it('文法のドリルは段の文法の台詞で判定し、敬語の段の連続正解は中立の文', () => {
    const drill = { id: 'x', topicId: 't', kind: 'choice', prompt: '', answer: '完了', choices: ['完了', '強意'] } as unknown as GrammarDrill;
    const b = drillThread(drill, '完了', { teacher: 'sei', voice: true, streak: 5, stage: 1 });
    const texts = b.map((x) => ('text' in x ? x.text : ''));
    expect(toneLinesOf('sei')!.stages['1'].drillCorrect).toContain(texts[1]);
    expect(texts[2]).toMatch(/です|ましょう|ます/);
    // 表現のクイズは意味を問うので、単語の台詞
    const h = drillThread({ ...drill, id: 'y', topicId: 'kanyou-shukke' }, '完了', { teacher: 'sei', voice: true, stage: 1 });
    expect(toneLinesOf('sei')!.stages['1'].correct).toContain('text' in h[1] ? h[1].text : '');
  });

  it('文法の台詞は、問題によっては間違いになる手がかりを言わない', () => {
    for (const id of ids)
      for (const s of Object.values(toneLinesOf(id)!.stages))
        for (const x of [...s.drillCorrect, ...s.drillWrong]) expect(x).not.toMatch(/直後|接続|活用|表|形/);
  });

  it('ホーム：敬語の段は小テストも敬語、段5〜7は季節のあいさつと1回おき、同じ文を続けない', () => {
    const base = { teacher: 'sei' as TeacherId, quizDaysLeft: null, visit: 1, avoid: null };
    expect(toneGreeting({ ...base, stage: 4 })).toBeNull();
    expect(toneGreeting({ ...base, stage: 1, quizDaysLeft: 3 })).toContain('あと3日です');
    expect(toneGreeting({ ...base, stage: 7, visit: 2 })).toBeNull();
    expect(toneGreeting({ ...base, stage: 7, quizDaysLeft: 0 })).toBeNull();
    const first = toneGreeting({ ...base, stage: 2 });
    expect(toneGreeting({ ...base, stage: 2, avoid: first })).not.toBe(first);
  });
});
