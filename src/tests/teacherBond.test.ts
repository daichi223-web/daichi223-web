import { beforeEach, describe, expect, it } from 'vitest';
import { bondStage, DAILY_MIN, initTeacherBond, markStageSaid, noteBondAnswer, stageIsNew, stageOfDays } from '../lib/teacherBond';
import { isPoliteStage, lessonLinesFor, stageUpLine, toneGreeting, wordLinesFor } from '../lib/teacherTone';
import { TEACHER_TONES } from '../lib/teacherToneData';
import { TEACHER_LINES } from '../lib/teacherLines';
import { TEACHER_LESSON_LINES } from '../lib/teacherLessonLinesData';
import { LESSON_LINE_KEYS } from '../lib/teacherLessonLines';
import { EXPORTABLE_KEYS } from '../lib/storageKeys';
import { drillThread } from '../lib/kobun/drillThread';
import type { GrammarDrill } from '../lib/kobun/types';
import type { TeacherId } from '../lib/teachers';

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
  const ids = Object.keys(TEACHER_TONES) as TeacherId[];

  it('段4・段を渡さないとき・7段の台詞が無い先生は、今までの台詞そのもの', () => {
    expect(wordLinesFor('sei', 4)).toBe(TEACHER_LINES.sei);
    expect(wordLinesFor('sei')).toBe(TEACHER_LINES.sei);
    expect(wordLinesFor('murasaki', 1)).toBe(TEACHER_LINES.murasaki);
    expect(lessonLinesFor('murasaki', 1)).toBe(TEACHER_LESSON_LINES.murasaki);
    expect(stageUpLine('murasaki', 1)).toBeNull();
  });

  it('6つの段に 正解30・不正解30・ホーム20・文法10ずつ。先生の中で重複なし・変数の書き忘れなし', () => {
    for (const id of ids) {
      const t = TEACHER_TONES[id]!;
      expect(Object.keys(t.stages)).toEqual(['1', '2', '3', '5', '6', '7']);
      const all = Object.values(t.stages).flatMap((s) => {
        expect([s.correct, s.wrong, s.home, s.drillCorrect, s.drillWrong].map((x) => x.length)).toEqual([30, 30, 20, 10, 10]);
        for (const x of [...s.wrong, ...s.drillWrong]) expect(x).toContain('「{正解}」');
        for (const x of [...s.correct, ...s.home, ...s.drillCorrect]) expect(x).not.toMatch(/[{}]/);
        return Object.values(s).flat();
      });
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
    expect(TEACHER_TONES.sei!.stages['1'].drillCorrect).toContain(texts[1]);
    expect(texts[2]).toMatch(/です|ましょう|ます/);
    // 表現のクイズは意味を問うので、単語の台詞
    const h = drillThread({ ...drill, id: 'y', topicId: 'kanyou-shukke' }, '完了', { teacher: 'sei', voice: true, stage: 1 });
    expect(TEACHER_TONES.sei!.stages['1'].correct).toContain('text' in h[1] ? h[1].text : '');
  });

  it('文法の台詞は、問題によっては間違いになる手がかりを言わない', () => {
    for (const id of ids)
      for (const s of Object.values(TEACHER_TONES[id]!.stages))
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
