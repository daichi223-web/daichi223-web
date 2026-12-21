// 宿題の決まり（src/lib/homeworkRules.ts）。表と集計は supabase/migrations/033_homework.sql。
import { describe, expect, it } from 'vitest';
import slim from '../data/kobunQ.v2.slim.json';
import { CHOICE_WORD_FORMATS, WRITING_WORD_FORMATS } from '../../api/_wordRange';
import {
  HOMEWORK_WORD_FORMATS,
  STATUS_LABEL,
  contentLine,
  daysLeft,
  emptyProgress,
  formatJst,
  homeworkCsv,
  homeworkFromRow,
  homeworkInputError,
  homeworkStatus,
  isOpenForStudent,
  jstDay,
  overallRatio,
  qidsInRange,
  type StudentProgress,
} from '../lib/homeworkRules';

const prog = (o: Partial<StudentProgress> = {}): StudentProgress => ({ ...emptyProgress(), ...o });
const utc = (s: string) => new Date(s);

describe('数える出題形式', () => {
  it('誤答の書き出しの選択式＋記述と同じ集合で、○×は入らない', () => {
    expect([...HOMEWORK_WORD_FORMATS].sort()).toEqual([...CHOICE_WORD_FORMATS, ...WRITING_WORD_FORMATS].sort());
    expect(new Set(HOMEWORK_WORD_FORMATS).size).toBe(HOMEWORK_WORD_FORMATS.length);
    expect(HOMEWORK_WORD_FORMATS).not.toContain('true-false');
  });
});

describe('qidsInRange', () => {
  const qids = ['100-9', '101-1', '101-2', 'x-1', '101', '101-1-2', '-1', '150-3', '151-1', '1-1'];
  it('範囲の端を含み、形の違う qid は外す。並びはデータのまま', () => {
    expect(qidsInRange(qids, 101, 150)).toEqual(['101-1', '101-2', '150-3']);
    expect(qidsInRange(qids, 150, 150)).toEqual(['150-3']);
    expect(qidsInRange(qids, 1, 999)).toEqual(['100-9', '101-1', '101-2', '150-3', '151-1', '1-1']);
  });
  it('null や逆順は空', () => {
    expect(qidsInRange(qids, null, 150)).toEqual([]);
    expect(qidsInRange(qids, 101, null)).toEqual([]);
    expect(qidsInRange(qids, null, null)).toEqual([]);
    expect(qidsInRange(qids, 150, 101)).toEqual([]);
  });
  it('実データ（kobunQ.v2.slim）で 101〜150 は 50語・93の意味', () => {
    const got = qidsInRange((slim as { qid: string }[]).map((x) => x.qid), 101, 150);
    expect(got).toHaveLength(93);
    expect(new Set(got).size).toBe(93);
    expect(new Set(got.map((q) => q.split('-')[0])).size).toBe(50);
  });
});

describe('homeworkStatus', () => {
  it('何も答えていなければ未着手', () => {
    expect(homeworkStatus(prog(), 4, { a: 3 }, ['a'])).toBe('none');
    // 宿題に入っていない単元だけ答えていても未着手
    expect(homeworkStatus(prog({ topics: { z: { answered: 5, correct: 5 } } }), 4, { a: 3 }, ['a'])).toBe('none');
  });

  it('単語だけの宿題', () => {
    expect(homeworkStatus(prog({ wordAnswered: 2, wordCorrect: 1 }), 4, {}, [])).toBe('doing');
    expect(homeworkStatus(prog({ wordAnswered: 3, wordCorrect: 0, wordWrong2: 3 }), 4, {}, [])).toBe('doing');
    expect(homeworkStatus(prog({ wordAnswered: 4, wordCorrect: 4 }), 4, {}, [])).toBe('done');
    // 正解が分母を超えても済み
    expect(homeworkStatus(prog({ wordAnswered: 5, wordCorrect: 5 }), 4, {}, [])).toBe('done');
  });

  it('文法だけの宿題（単元ごとに全問）', () => {
    const totals = { a: 3, b: 3 };
    expect(homeworkStatus(prog({ topics: { a: { answered: 1, correct: 0 } } }), 0, totals, ['a', 'b'])).toBe('doing');
    expect(homeworkStatus(prog({ topics: { a: { answered: 3, correct: 3 }, b: { answered: 3, correct: 2 } } }), 0, totals, ['a', 'b'])).toBe('doing');
    expect(homeworkStatus(prog({ topics: { a: { answered: 3, correct: 3 } } }), 0, totals, ['a', 'b'])).toBe('doing');
    expect(homeworkStatus(prog({ topics: { a: { answered: 3, correct: 3 }, b: { answered: 3, correct: 3 } } }), 0, totals, ['a', 'b'])).toBe('done');
    expect(homeworkStatus(prog({ topics: { a: { answered: 4, correct: 4 }, b: { answered: 9, correct: 9 } } }), 0, totals, ['a', 'b'])).toBe('done');
  });

  it('分母が 0 の単元（問題が無い・数が来ていない）は済みの判定から外す', () => {
    const p = prog({ topics: { a: { answered: 3, correct: 3 } } });
    expect(homeworkStatus(p, 0, { a: 3, b: 0 }, ['a', 'b'])).toBe('done');
    expect(homeworkStatus(p, 0, { a: 3 }, ['a', 'b'])).toBe('done');
    // 単語の範囲に意味が無い（wordTotal 0）ときも同じ
    expect(homeworkStatus(p, 0, { a: 3 }, ['a'])).toBe('done');
  });

  it('両方の宿題は、両方そろって済み', () => {
    const totals = { a: 3 };
    const topicDone = { a: { answered: 3, correct: 3 } };
    expect(homeworkStatus(prog({ wordAnswered: 4, wordCorrect: 4 }), 4, totals, ['a'])).toBe('doing');
    expect(homeworkStatus(prog({ topics: topicDone }), 4, totals, ['a'])).toBe('doing');
    expect(homeworkStatus(prog({ wordAnswered: 4, wordCorrect: 3, topics: topicDone }), 4, totals, ['a'])).toBe('doing');
    expect(homeworkStatus(prog({ wordAnswered: 4, wordCorrect: 4, topics: topicDone }), 4, totals, ['a'])).toBe('done');
  });

  it('表示の名前', () => {
    expect(STATUS_LABEL).toEqual({ done: '済み', doing: '途中', none: '未着手' });
  });
});

describe('overallRatio', () => {
  it('単語の意味と単元の問題を合わせて数え、分母を超えた分は数えない', () => {
    const p = prog({ wordCorrect: 4, topics: { a: { answered: 3, correct: 3 }, b: { answered: 2, correct: 1 } } });
    expect(overallRatio(p, 4, { a: 3, b: 3 }, ['a', 'b'])).toEqual({ done: 8, total: 10, pct: 80 });
    expect(overallRatio(prog({ wordCorrect: 10 }), 4, {}, [])).toEqual({ done: 4, total: 4, pct: 100 });
    expect(overallRatio(prog({ topics: { a: { answered: 9, correct: 9 } } }), 0, { a: 3 }, ['a'])).toEqual({ done: 3, total: 3, pct: 100 });
  });
  it('四捨五入と分母 0', () => {
    expect(overallRatio(prog({ wordCorrect: 1 }), 3, {}, []).pct).toBe(33);
    expect(overallRatio(prog({ wordCorrect: 2 }), 3, {}, []).pct).toBe(67);
    expect(overallRatio(prog({ wordCorrect: 5 }), 0, {}, [])).toEqual({ done: 0, total: 0, pct: 0 });
    expect(overallRatio(prog(), 0, {}, ['a'])).toEqual({ done: 0, total: 0, pct: 0 });
  });
});

describe('日付の境目（JST）', () => {
  it('jstDay は UTC 14:59 まで同じ日、15:00 から次の日', () => {
    expect(jstDay(utc('2026-12-20T14:59:59Z'))).toBe('2026-12-20');
    expect(jstDay(utc('2026-12-20T15:00:00Z'))).toBe('2026-12-21');
    expect(jstDay(utc('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
  });

  it('daysLeft は当日 0、過ぎたら負', () => {
    expect(daysLeft('2026-12-25', utc('2026-12-24T14:59:00Z'))).toBe(1);
    expect(daysLeft('2026-12-25', utc('2026-12-24T15:00:00Z'))).toBe(0);
    expect(daysLeft('2026-12-25', utc('2026-12-25T14:59:00Z'))).toBe(0);
    expect(daysLeft('2026-12-25', utc('2026-12-25T15:00:00Z'))).toBe(-1);
    expect(daysLeft('2027-01-05', utc('2026-12-21T00:00:00Z'))).toBe(15);
  });

  it('isOpenForStudent は出した日の 0 時（JST）から締切日の終わりまで、有効なものだけ', () => {
    const h = { active: true, startDate: '2026-12-21', dueDate: '2026-12-25' };
    expect(isOpenForStudent(h, utc('2026-12-20T14:59:00Z'))).toBe(false);
    expect(isOpenForStudent(h, utc('2026-12-20T15:00:00Z'))).toBe(true);
    expect(isOpenForStudent(h, utc('2026-12-25T14:59:00Z'))).toBe(true);
    expect(isOpenForStudent(h, utc('2026-12-25T15:00:00Z'))).toBe(false);
    expect(isOpenForStudent({ ...h, active: false }, utc('2026-12-22T00:00:00Z'))).toBe(false);
  });
});

describe('homeworkInputError', () => {
  const ok = { title: '冬休みの宿題', wordFrom: 101 as number | null, wordTo: 150 as number | null, topics: [] as string[], startDate: '2026-12-21', dueDate: '2027-01-07', grade: 1 as number | null };
  const err = (o: Partial<typeof ok>) => homeworkInputError({ ...ok, ...o });

  it('正しい入力は null', () => {
    expect(err({})).toBeNull();
    expect(err({ wordFrom: null, wordTo: null, topics: ['jodoshi-ki'] })).toBeNull();
    expect(err({ title: 'あ'.repeat(60), grade: null })).toBeNull();
    expect(err({ dueDate: '2026-12-21' })).toBeNull();
    expect(err({ wordFrom: 1, wordTo: 999 })).toBeNull();
    expect(err({ wordFrom: 5, wordTo: 5 })).toBeNull();
  });

  it('名前', () => {
    expect(err({ title: '' })).toBe('名前を入れてください');
    expect(err({ title: '   ' })).toBe('名前を入れてください');
    expect(err({ title: 'あ'.repeat(61) })).toBe('名前は60字までです');
    // 名前の検査がいちばん先
    expect(err({ title: '', wordFrom: null, wordTo: null })).toBe('名前を入れてください');
  });

  it('単語の範囲', () => {
    expect(err({ wordFrom: 1.5 })).toBe('単語の範囲は整数で入れてください');
    expect(err({ wordTo: null })).toBe('単語の範囲は整数で入れてください');
    expect(err({ wordFrom: null })).toBe('単語の範囲は整数で入れてください');
    expect(err({ wordFrom: NaN })).toBe('単語の範囲は整数で入れてください');
    expect(err({ wordFrom: 0 })).toBe('単語の範囲は「から ≦ まで」で入れてください');
    expect(err({ wordFrom: 150, wordTo: 101 })).toBe('単語の範囲は「から ≦ まで」で入れてください');
    expect(err({ wordTo: 1000 })).toBe('単語の範囲は「から ≦ まで」で入れてください');
  });

  it('単元と中身', () => {
    expect(err({ topics: Array.from({ length: 21 }, (_, i) => `t${i}`) })).toBe('文法の単元は20までです');
    expect(err({ topics: Array.from({ length: 20 }, (_, i) => `t${i}`) })).toBeNull();
    expect(err({ wordFrom: null, wordTo: null, topics: [] })).toBe('単語の範囲か文法の単元を選んでください');
  });

  it('日付と学年', () => {
    expect(err({ startDate: '' })).toBe('出した日と締切を入れてください');
    expect(err({ startDate: '2026/12/21' })).toBe('出した日と締切を入れてください');
    expect(err({ dueDate: '2027-1-7' })).toBe('出した日と締切を入れてください');
    // 形は合っていても実在しない日付（DB で断られて 500 になるので、ここで止める）
    expect(err({ startDate: '2026-02-31' })).toBe('出した日と締切を入れてください');
    expect(err({ dueDate: '2026-13-01' })).toBe('出した日と締切を入れてください');
    expect(err({ startDate: '2028-02-29', dueDate: '2028-03-01' })).toBeNull();
    expect(err({ dueDate: '2026-12-20' })).toBe('締切は出した日より後にしてください');
    expect(err({ grade: 4 })).toBe('学年は1〜3です');
    expect(err({ grade: 0 })).toBe('学年は1〜3です');
    expect(err({ grade: 3 })).toBeNull();
  });
});

describe('行の読み替えと範囲の表記', () => {
  it('homeworkFromRow', () => {
    expect(
      homeworkFromRow({ id: 'x', cohort: 'nishi', title: 't', grade: 2, word_from: 1, word_to: 50, topics: ['a'], start_date: '2026-12-21', due_date: '2026-12-25', note: null, active: false, updated_at: 'u' }),
    ).toEqual({ id: 'x', cohort: 'nishi', title: 't', grade: 2, wordFrom: 1, wordTo: 50, topics: ['a'], startDate: '2026-12-21', dueDate: '2026-12-25', note: null, active: false, updatedAt: 'u' });
    const d = homeworkFromRow({ id: 'y' });
    expect(d).toMatchObject({ cohort: 'default', grade: null, wordFrom: null, topics: [], active: true });
  });

  it('contentLine', () => {
    const title = (id: string) => ({ 'jodoshi-ki': 'き', 'jodoshi-keri': 'けり' })[id] ?? id;
    expect(contentLine({ wordFrom: 101, wordTo: 150, topics: [] }, title)).toBe('単語 101〜150');
    expect(contentLine({ wordFrom: 101, wordTo: 150, topics: ['jodoshi-ki', 'jodoshi-keri'] }, title)).toBe('単語 101〜150・き・けり');
    expect(contentLine({ wordFrom: null, wordTo: null, topics: ['jodoshi-ki'] }, title)).toBe('き');
  });
});

describe('CSV', () => {
  const title = (id: string) => (id === 'a' ? 'き"け,り' : id);
  const rows = [
    {
      school: 'UW', grade: 2, cls: 3, num: 12, status: 'doing' as const,
      p: prog({ wordAnswered: 4, wordCorrect: 4, wordWrong2: 1, topics: { a: { answered: 3, correct: 3 }, b: { answered: 2, correct: 1 } }, last: '2026-12-21T09:05:00.000Z' }),
    },
    { school: 'KU', grade: null, cls: null, num: null, status: 'none' as const, p: prog() },
  ];

  it('見出し・引用符のエスケープ・日時（JST）・改行は CRLF', () => {
    const csv = homeworkCsv(rows, 4, ['a', 'b'], { a: 3 }, title);
    expect(csv.endsWith('\r\n')).toBe(true);
    const lines = csv.split('\r\n');
    expect(lines).toEqual([
      '学校,年,組,番号,状態,進み(%),単語 正解(/4),単語 答えた,単語 2回以上間違えた,"き""け,り 正解(/3)",b 正解(/0),最後に解いた日時',
      // b の問題数が来ていない（分母 0）ので、進みは 単語4/4＋a 3/3 ＝ 100
      'UW,2,3,12,途中,100,4,4,1,3,1,2026-12-21 18:05',
      'KU,,,,未着手,0,0,0,0,0,0,',
      '',
    ]);
    // 名前・メールの列は無い
    expect(csv).not.toMatch(/氏名|メール|@/);
  });

  it('単語の範囲が無い宿題は単語の列を出さない', () => {
    const [head, first] = homeworkCsv(rows, 0, ['b'], { b: 2 }, title).split('\r\n');
    expect(head).toBe('学校,年,組,番号,状態,進み(%),b 正解(/2),最後に解いた日時');
    expect(first).toBe('UW,2,3,12,途中,50,1,2026-12-21 18:05');
  });

  it('formatJst', () => {
    expect(formatJst('2026-12-21T09:05:00Z')).toBe('2026-12-21 18:05');
    expect(formatJst('2026-12-21T15:00:00.000Z')).toBe('2026-12-22 00:00');
    expect(formatJst('2026-12-21T18:05:00+09:00')).toBe('2026-12-21 18:05');
    expect(formatJst('bad')).toBe('');
  });
});
