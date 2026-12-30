import React from 'react';
import type { Word } from '../../types';
import { cueSpansOf, resolveTargetSpans, splitBySpans, type Span } from '../../lib/targetMark';

export interface MarkedSentenceProps {
  /** 古文の例文 */
  text: string;
  /** 問われている語（例文の持ち主） */
  word: Word;
  /** この例文に付いてきた位置（実戦例文の mark）。あれば最優先で使う */
  spans?: readonly Span[];
  /** 意味を決める手がかりの語句（lib/exampleContext の cue）。答える前は渡さない */
  cues?: readonly string[];
  className?: string;
}

/**
 * 例文を、問われている語に印を付けて描く。
 * 印は活用した形のまま・正しい位置に付ける（位置の決め方は lib/targetMark）。
 * 背景色だけを薄くして文字は薄くしない。長い範囲も折り返せるよう inline のまま。
 */
export function MarkedSentence({ text, word, spans, cues, className }: MarkedSentenceProps) {
  const parts = React.useMemo(() => {
    const target = resolveTargetSpans(text, word, spans).spans;
    const cueSpans = cueSpansOf(text, cues, target);
    const cueAt = new Set(cueSpans.map(([start]) => start));
    let pos = 0;
    return splitBySpans(text, [...target, ...cueSpans]).map((part) => {
      const start = pos;
      pos += part.text.length;
      return { text: part.text, kind: !part.marked ? 'plain' : cueAt.has(start) ? 'cue' : 'target' };
    });
  }, [text, word, spans, cues]);

  return (
    <span className={className}>
      {parts.map((part, i) =>
        part.kind === 'cue' ? (
          <span key={i} className="quiz-cue">{part.text}</span>
        ) : part.kind === 'target' ? (
          <mark
            key={i}
            className="font-black underline decoration-2 underline-offset-4 rounded-sm px-0.5 box-decoration-clone"
            style={{
              background: 'color-mix(in srgb, var(--rw-pop) 40%, transparent)',
              color: 'inherit',
              textDecorationColor: 'var(--rw-pop)',
            }}
          >
            {part.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{part.text}</React.Fragment>
        )
      )}
    </span>
  );
}

/** 手がかりに色を付けた例文の下に添える凡例（文法道場のドリルと同じ言い方） */
export function CueLegend() {
  return (
    <span className="block mt-1 font-sans text-[11px] font-normal text-rw-ink-soft">
      <span className="quiz-cue">下線</span>＝意味を決める手がかり
    </span>
  );
}
