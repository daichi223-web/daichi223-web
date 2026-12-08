/**
 * 単語クイズの見直し（前の問題の答え合わせに戻る）。
 * 2026-12-08 生徒の要望「解説を読み終わる前に、間違えて次の問題に行ってしまうことがある。戻れる機能がほしい」。
 *
 * 「つぎへ」で進むたびに、その問題と答えた中身を1件ずつ控える（WordReviewEntry）。
 * 見直しは控えを読むだけで、成績・復習の箱・学習の記録（logEvent）は動かさない。
 */
import type { Word } from '../../types';
import type { WritingJudgeResult } from '../writingJudge';
import type { QuizQuestion, ResolvedWordQuizType } from './wordQuiz';

/** 答えた中身。選択式は selected・isCorrect、記述は userAnswer・writingResult・writingUserJudgment */
export interface WordQuizReview {
  selected?: Word | null;
  isCorrect?: boolean;
  userAnswer?: string;
  writingResult?: WritingJudgeResult;
  writingUserJudgment?: boolean;
}

export interface WordReviewEntry extends WordQuizReview {
  question: QuizQuestion;
  quizType: ResolvedWordQuizType;
}

/** 見直しの「先へ」。次の控えがあればその番号、最後の控えなら null（見直しを終えて元の画面へ） */
export function reviewForward(index: number, length: number): number | null {
  return index + 1 < length ? index + 1 : null;
}

/** 見直しの「さらに前へ」。いちばん古い控えなら null（ボタンを出さない） */
export function reviewBack(index: number): number | null {
  return index > 0 ? index - 1 : null;
}

/** 見直しの主ボタンの文字。quizActive＝出題の途中か（終わっていれば結果画面へ戻る） */
export function reviewNextLabel(index: number, length: number, quizActive: boolean): string {
  if (reviewForward(index, length) !== null) return '次の問題の解説へ →';
  return quizActive ? 'いまの問題に戻る →' : '結果に戻る →';
}

/** 控えを1件足す。同じ問題を二度は入れない（「つぎへ」の二度押し対策） */
export function appendReview(log: readonly WordReviewEntry[], entry: WordReviewEntry): WordReviewEntry[] {
  if (log.length > 0 && log[log.length - 1].question === entry.question) return log.slice();
  return [...log, entry];
}
