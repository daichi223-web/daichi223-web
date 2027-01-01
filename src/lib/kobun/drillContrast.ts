import type { GrammarDrill } from './types';
import { levelOfSort } from './topicStatus';

/**
 * 間違えたときの「見くらべ」（2026-12-26 ユーザー指示「文法道場、間違った時に学べるように」）。
 * 解説は「なぜ正解がそれか」だけを言うので、生徒が選んだ答えのほうが正解になる問題を同じ単元から1つ探し、
 * いまの問題と並べて見せる。新しい説明の文は作らない（例文も解説も、今あるドリルのもの）。
 */

/** 問われている語（例文の【 】の中）。無ければ空 */
const targetOf = (d: GrammarDrill): string => /【([^】]*)】/.exec(d.context ?? '')?.[1] ?? '';

/**
 * chosen（まちがえて選んだ答え）が正解になる問題を1つ返す。無ければ null。
 * - 同じ単元・同じ種類（意味・活用形・識別…）で、例文と解説があるもの
 * - avoid＝これから出る問題。答えを先に見せないよう除く
 * - 同じ語を問うもの → 難度の近いもの → 例文の短いもの、の順（同じ問題・同じ答えなら毎回同じ）
 */
export function findContrast(
  failed: GrammarDrill,
  chosen: string,
  bank: readonly GrammarDrill[],
  avoid: ReadonlySet<string>,
): GrammarDrill | null {
  const target = targetOf(failed);
  const rank = (d: GrammarDrill) => [
    target && targetOf(d) === target ? 0 : 1,
    Math.abs(levelOfSort(d.sort) - levelOfSort(failed.sort)),
    d.context!.length,
  ];
  const found = bank.filter((d) => d.topicId === failed.topicId && d.kind === failed.kind && d.id !== failed.id
    && !avoid.has(d.id) && d.answer === chosen
    && !!d.context?.trim() && d.context !== failed.context && !!d.explanation?.trim());
  found.sort((a, b) => {
    const [ra, rb] = [rank(a), rank(b)];
    return ra[0] - rb[0] || ra[1] - rb[1] || ra[2] - rb[2] || a.id.localeCompare(b.id);
  });
  return found[0] ?? null;
}
