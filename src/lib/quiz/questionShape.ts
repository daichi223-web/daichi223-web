/**
 * 出題データの形の見分け。単語クイズ（correct）と多義語の○×（correctAnswer）は、App.tsx の同じ入れ物に入る。
 * モードを切り替えた直後の1回は、前のモードの問題が残ったまま新しいモードの画面を描く。
 * 形の違う問題を渡すと画面が止まる（lemma が読めない）ので、描く前にここで見分ける（2026-12-26）。
 */
import type { QuizQuestion } from '@/lib/quiz/wordQuiz';

/** 単語クイズの問題なら返す。無い・○×の問題なら null */
export function asWordQuestion(q: unknown): QuizQuestion | null {
  return (q as QuizQuestion | undefined)?.correct ? (q as QuizQuestion) : null;
}

/** ○×の問題なら返す。無い・単語クイズの問題なら null */
export function asTrueFalseQuestion<T extends { correctAnswer: unknown }>(q: T | QuizQuestion | undefined): T | null {
  return (q as T | undefined)?.correctAnswer ? (q as T) : null;
}
