/** 結果画面の称号：単語王は単語モードの330問、単語最強王は多義語を全部出した回だけ */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: { from: () => ({}) } }));
import { QuizResultScreen } from '@/components/quiz/QuizResultScreen';

type Props = Parameters<typeof QuizResultScreen>[0];
const show = (p: Partial<Props>) =>
  renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(QuizResultScreen, {
      header: null, score: 0, totalScore: 0, currentMode: 'word', quizMode: 'normal', todayGrowth: null, wordRangeIsAll: false, polysemyAllAsked: false,
      wrongAnswers: [], cumulativeStats: { totalAnswered: 0, totalCorrect: 0, masteredCount: 0 }, returnTo: null, nextRangeForEnd: null, hasExplanation: () => false,
      onReview: () => {}, onOpenVocab: () => {}, onGoHome: () => {}, onAnotherSet: () => {}, onNextRange: () => {}, onRestart: () => {}, onNavigate: () => {},
      ...p,
    })),
  );

describe('称号', () => {
  it('多義語を全部出して全問正解した回だけ「単語最強王」。問題の数はその回の数を出す', () => {
    const all = { currentMode: 'polysemy', polysemyAllAsked: true } as const;
    expect(show({ ...all, score: 199, totalScore: 199 })).toContain('全199問完全制覇！');
    expect(show({ ...all, score: 198, totalScore: 199 })).not.toContain('単語最強王');
  });
  it('単語モードの200問を全問正解しても「単語最強王」にならない', () => {
    expect(show({ score: 200, totalScore: 200, wordRangeIsAll: true })).not.toContain('単語最強王');
  });
  it('単語モードで1〜330 の330問を全問正解すると「単語王」。多義語の330問ではならない', () => {
    expect(show({ score: 330, totalScore: 330, wordRangeIsAll: true })).toContain('単語王');
    expect(show({ score: 330, totalScore: 330, wordRangeIsAll: true, currentMode: 'polysemy' })).not.toContain('単語王');
  });
  it('称号を取っても、賜り物は出さない（賜り物は場面のイベントでもらう。lib/tamawari）', () => {
    expect(show({ score: 330, totalScore: 330, wordRangeIsAll: true })).not.toContain('賜');
    expect(show({ currentMode: 'polysemy', polysemyAllAsked: true, score: 199, totalScore: 199 })).not.toContain('賜');
  });
});
