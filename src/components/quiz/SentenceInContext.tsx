import type { Word } from '../../types';
import type { ExampleContext } from '../../lib/exampleContext';
import type { Span } from '../../lib/targetMark';
import { MarkedSentence } from './MarkedSentence';

interface SentenceInContextProps {
  /** 古文の例文 */
  text: string;
  /** 問われている語（例文の持ち主） */
  word: Word;
  /** この例文に付いてきた位置（実戦例文の mark） */
  spans?: readonly Span[];
  /** 例文1文で意味が決まらないときの、前後の本文（lib/exampleContext） */
  context?: ExampleContext;
  /** 意味を決める手がかりの語句。答える前は渡さない */
  cues?: readonly string[];
}

/** 問いの古文1文。前後の本文があれば、薄く添える（例文そのものは変えない。2026-11-05） */
export function SentenceInContext({ text, word, spans, context, cues }: SentenceInContextProps) {
  // 後ろの本文は末尾の（出典）の前に入れる。印の位置は文頭からの文字数なので、末尾を切っても変わらない
  const after = context?.after;
  const m = after ? text.match(/^([\s\S]*?)\s*([（(][^（）()]*[）)])$/) : null;
  return (
    <>
      {context?.before && <span className="text-rw-ink-soft font-normal">…{context.before}</span>}
      <MarkedSentence text={m ? m[1] : text} word={word} spans={spans} cues={cues} />
      {after && <span className="text-rw-ink-soft font-normal">{after}…</span>}
      {m && <span>{m[2]}</span>}
    </>
  );
}

/** 例文の下に出す、場面の補足 */
export function ContextNote({ context }: { context?: ExampleContext }) {
  if (!context?.note) return null;
  return (
    <p className="mt-2 pt-2 border-t border-dashed border-rw-rule text-[12px] font-bold text-rw-ink-soft">
      場面：{context.note}
    </p>
  );
}
