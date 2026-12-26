/** モードを切り替えた直後に、前のモードの問題を新しい画面へ渡さない（○×⇔単語で画面が止まっていた） */
import { describe, expect, it } from 'vitest';
import { asTrueFalseQuestion, asWordQuestion } from '@/lib/quiz/questionShape';
import type { QuizQuestion } from '@/lib/quiz/wordQuiz';

const w = { qid: '1-1', lemma: 'あく', sense: '満足する' };
const word = { correct: w, options: [w] } as unknown as QuizQuestion;
const tf = { example: '', meaning: '満足する', isCorrect: true, correctAnswer: w };

describe('出題データの形の見分け', () => {
  it('単語クイズの問題は、単語クイズにだけ渡す', () => {
    expect(asWordQuestion(word)).toBe(word);
    expect(asTrueFalseQuestion<typeof tf>(word)).toBeNull();
  });
  it('○×の問題は、○×にだけ渡す（答えが×の問題も）', () => {
    expect(asTrueFalseQuestion<typeof tf>(tf)).toBe(tf);
    const batsu = { ...tf, isCorrect: false };
    expect(asTrueFalseQuestion<typeof tf>(batsu)).toBe(batsu);
    expect(asWordQuestion(tf)).toBeNull();
  });
  it('問題が無いときは null', () => {
    expect(asWordQuestion(undefined)).toBeNull();
    expect(asTrueFalseQuestion<typeof tf>(undefined)).toBeNull();
  });
});
