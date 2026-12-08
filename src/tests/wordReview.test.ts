import { describe, expect, it } from 'vitest';
import { appendReview, reviewBack, reviewForward, reviewNextLabel, type WordReviewEntry } from '../lib/quiz/wordReview';
import type { QuizQuestion } from '../lib/quiz/wordQuiz';

const q = (qid: string): QuizQuestion => ({ correct: { qid, lemma: qid, sense: '' }, options: [] }) as unknown as QuizQuestion;
const entry = (question: QuizQuestion): WordReviewEntry => ({ question, quizType: 'word-meaning', selected: null, isCorrect: true });

describe('単語クイズの見直し（前の問題の答え合わせに戻る）', () => {
  it('先へ：次の控えがあればその番号、最後なら null', () => {
    expect(reviewForward(0, 3)).toBe(1);
    expect(reviewForward(1, 3)).toBe(2);
    expect(reviewForward(2, 3)).toBeNull();
    expect(reviewForward(0, 1)).toBeNull();
  });

  it('さらに前へ：いちばん古い控えなら null', () => {
    expect(reviewBack(2)).toBe(1);
    expect(reviewBack(1)).toBe(0);
    expect(reviewBack(0)).toBeNull();
  });

  it('主ボタンの文字：途中は次の解説、最後は元の画面（出題中か結果か）', () => {
    expect(reviewNextLabel(0, 3, true)).toBe('次の問題の解説へ →');
    expect(reviewNextLabel(2, 3, true)).toBe('いまの問題に戻る →');
    expect(reviewNextLabel(2, 3, false)).toBe('結果に戻る →');
  });

  it('控えを足す：順に増える・元の配列は変えない・同じ問題を続けて二度は入れない', () => {
    const a = q('1-1');
    const b = q('2-1');
    const log0: WordReviewEntry[] = [];
    const log1 = appendReview(log0, entry(a));
    expect(log0).toHaveLength(0);
    expect(log1.map((e) => e.question)).toEqual([a]);
    const log2 = appendReview(log1, entry(a));
    expect(log2.map((e) => e.question)).toEqual([a]);
    const log3 = appendReview(log2, entry(b));
    expect(log3.map((e) => e.question)).toEqual([a, b]);
    // 同じ語でも別の問題（最後の「もう一度」）は別の控え
    const again = q('1-1');
    expect(appendReview(log3, entry(again))).toHaveLength(3);
  });
});
