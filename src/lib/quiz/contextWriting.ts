/**
 * 多義語モードの記述（1つの語の意味を、意味ごとの例文について全部書く。components/quiz/ContextWritingContent）で、
 * 画面に出す例文と、書いた答えの判定。画面とテストが同じものを使う
 */
import type { MultiMeaningWord, Word } from '../../types';
import { dataParser } from '../../utils/dataParser';
import { lookupExampleContext, type ExampleContext, type ExampleContextMap } from '../exampleContext';
import type { WritingJudgeResult } from '../writingJudge';
import { judgeWritingAnswer } from '../writingJudgeRuntime';
import { alsoReadsOf } from './wordQuiz';

export interface ShownExample {
  kobun: string;
  modern: string;
  /** その例文の手当て（前後の本文・場面の補足・不正解に決めない意味） */
  context?: ExampleContext;
}

/** その意味の例文の1つ目と、その例文の手当て */
export function shownExampleOf(meaning: Word, word: MultiMeaningWord, contexts: ExampleContextMap): ShownExample {
  const examples = dataParser.getExamplesForSense(meaning, meaning.qid, word);
  const kobun = examples.kobun[0] || meaning.examples?.[0]?.jp || '';
  const modern = examples.modern[0] || meaning.examples?.[0]?.translation || '';
  return { kobun, modern, context: lookupExampleContext(contexts, meaning.qid, kobun) };
}

/**
 * 画面に出した例文について書いた答えを判定する。単語クイズの記述と同じく、この例文ではその意味とも読める答えと、
 * 正解と意味が重なる答えは、不正解に決めない（2026-12-27）
 */
export function judgeShownExample(
  answer: string,
  meaning: Word,
  word: MultiMeaningWord,
  contexts: ExampleContextMap,
): WritingJudgeResult {
  const { context } = shownExampleOf(meaning, word, contexts);
  return judgeWritingAnswer(answer, meaning, word.meanings, alsoReadsOf(meaning, word.meanings, context));
}
