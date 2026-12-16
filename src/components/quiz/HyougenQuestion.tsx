/**
 * 表現のクイズの問いと選択肢を、単語クイズ（WordQuizContent の4択）と同じ見せ方で描く
 * （2026-12-16 ユーザー指示「問題の出し方を単語に合わせて」）。
 * 指示文→大きな見出し（例文のある問題は、紙のカードに例文と印）→ A〜D の札つきの選択肢。答えたあとは ○・×。
 * 指示文と見出しの決め方は lib/quiz/hyougen.ts の hyougenFace。WordQuizContent の見た目を変えるときは両方を直す。
 */
import type { CSSProperties } from 'react';
import type { GrammarDrill } from '@/lib/kobun/types';
import { drillFeedbackWord, isDrillAnswerCorrect } from '@/lib/kobun/drillThread';
import { hyougenFace } from '@/lib/quiz/hyougen';
import { MarkedSentence } from './MarkedSentence';
import { answerTone } from './writingVerdict';

const LABELS = ['A', 'B', 'C', 'D'];
const CUE = 'font-bold text-rw-accent underline decoration-2 underline-offset-4';

/** 例文。【 】＝問われている語（単語クイズと同じ印）、《 》＝意味を決める手がかり（答えたあとだけ） */
function Context({ drill, answered }: { drill: GrammarDrill; answered: boolean }) {
  const word = drillFeedbackWord(drill);
  return (
    <>
      {(drill.context ?? '').split(/(【[^】]*】|《[^》]*》)/).map((part, i) => {
        const inner = part.slice(1, -1);
        if (part.startsWith('【')) return <MarkedSentence key={i} text={inner} word={word} spans={[[0, inner.length]]} />;
        if (part.startsWith('《')) return <span key={i} className={answered ? CUE : undefined}>{inner}</span>;
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

export function HyougenQuestion({ drill, choices, selected, onSelect }: {
  drill: GrammarDrill;
  /** 表示する順に並べた選択肢 */
  choices: readonly string[];
  selected: string | null;
  onSelect: (choice: string) => void;
}) {
  const answered = selected !== null;
  const face = hyougenFace(drill);
  const headSize = face.heads.join('').length + face.heads.length * 2 > 12 ? 'text-2xl' : 'text-3xl';

  return (
    <div>
      {face.instruction && <p className="text-xs font-black text-rw-ink tracking-wider mb-2 text-center">{face.instruction}</p>}
      <div className="mb-3">
        {face.heads.length > 0 && (
          <div className="text-center">
            {face.lead && <p className="text-xs font-bold text-rw-ink-soft">{face.lead}</p>}
            <h2 className={`${headSize} font-black text-rw-ink leading-snug tracking-tight`}>
              {face.heads.map((h, i) => (
                <span key={h}>{i > 0 && <span className="font-normal text-rw-ink-soft">／</span>}<span className="inline-block">{h}</span></span>
              ))}
            </h2>
          </div>
        )}
        {face.question && <h2 className="text-lg font-black text-rw-ink leading-snug text-center">{face.question}</h2>}
        {face.note && <p className="mt-1 text-xs font-bold text-rw-ink-soft text-center">{face.note}</p>}
        {drill.context && (
          <div className="mt-2 bg-rw-paper border-2 border-rw-ink rounded-2xl p-5">
            <p className="font-serif text-lg text-rw-ink leading-loose font-medium"><Context drill={drill} answered={answered} /></p>
            {answered && drill.context.includes('《') && (
              <p className="mt-2 text-[11px] text-rw-ink-soft"><span className={CUE}>下線</span>＝意味を決める手がかり</p>
            )}
          </div>
        )}
      </div>

      <div className="space-y-2">
        {choices.map((choice, i) => {
          const isAnswer = isDrillAnswerCorrect(drill, choice);
          let cls = 'bg-rw-paper border-rw-rule text-rw-ink hover:border-rw-ink-soft';
          let labelCls = 'bg-rw-bg text-rw-ink-soft';
          let label = LABELS[i] ?? '';
          let tone: CSSProperties | undefined;
          if (answered && (isAnswer || choice === selected)) {
            cls = 'text-rw-ink font-black';
            labelCls = 'bg-rw-paper text-rw-ink';
            label = isAnswer ? '○' : '×';
            tone = answerTone(isAnswer ? 'var(--rw-ok)' : 'var(--rw-ng)');
          } else if (answered) {
            cls = 'bg-rw-paper border-rw-rule text-rw-ink-soft';
          }
          return (
            <button key={choice} type="button" disabled={answered} onClick={() => onSelect(choice)}
              className={`w-full text-left p-3 rounded-xl border-2 transition font-medium flex items-center ${cls}`}
              style={{ minHeight: '44px', ...tone }}>
              <span className={`inline-flex items-center justify-center w-7 h-7 mr-3 rounded-full font-black text-sm flex-shrink-0 ${labelCls}`}>{label}</span>
              <span className="flex-1">{choice}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
