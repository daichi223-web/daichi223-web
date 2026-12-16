/**
 * 問いと4択を、単語クイズ（WordQuizContent の「この語の意味を選ぼう」）と同じ見せ方で描く部品
 * （2026-12-16 ユーザー指示「問題の出し方を単語に合わせて」「まだ表示の仕方が違う。単語に合わせて」）。
 * 並び：指示文 → 大きな見出し → 線 → 例文（枠なし・問われている語に印） → A〜D の札つきの選択肢 → 進み具合の棒。
 * 使う所 = 文法道場のドリル（DrillSession）・助動詞の意味のカード（AuxCardSession）・表現のクイズ（DrillSession）。
 * 問題文を指示文と見出しに分ける決まりは lib/quiz/drillFace.ts。WordQuizContent の見た目を変えるときは、ここも直す。
 */
import type { CSSProperties, ReactNode } from 'react';
import type { Word } from '@/types';
import type { DrillFace } from '@/lib/quiz/drillFace';
import { MarkedSentence } from './MarkedSentence';
import { answerTone } from './writingVerdict';

const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const CUE = 'font-bold text-rw-accent underline decoration-2 underline-offset-4';

/** 見出しの大きさ（単語の見出し語と同じ 3xl。長いものは1〜2行に収まるように下げる） */
function headSize(heads: readonly string[]): string {
  const n = heads.join('').length + (heads.length - 1) * 2;
  return n > 18 ? 'text-xl' : n > 10 ? 'text-2xl' : 'text-3xl';
}

/** 指示文と見出し。children に例文（ExampleBlock） */
export function QuestionHead({ face, children }: { face: DrillFace; children?: ReactNode }) {
  const long = (face.question?.length ?? 0) > 36;
  return (
    <>
      {face.instruction && <p className="text-xs font-black text-rw-ink tracking-wider mb-2 text-center">{face.instruction}</p>}
      <div className="mb-3">
        {face.heads.length > 0 && (
          <div className="text-center">
            {face.lead && <p className="text-xs font-bold text-rw-ink-soft">{face.lead}</p>}
            <h2 className={`${headSize(face.heads)} font-black text-rw-ink leading-snug tracking-tight`}>
              {face.heads.map((h, i) => (
                <span key={`${h}-${i}`}>
                  {i > 0 && <span className="font-normal text-rw-ink-soft">／</span>}
                  <span className="inline-block">{h}</span>
                </span>
              ))}
            </h2>
          </div>
        )}
        {face.question && (
          <h2 className={`${long ? 'text-base' : 'text-lg text-center'} font-black text-rw-ink leading-relaxed`} style={{ textWrap: 'balance' } as CSSProperties}>
            {face.question}
          </h2>
        )}
        {face.note && <p className="mt-1 text-xs font-bold text-rw-ink-soft text-center">{face.note}</p>}
      </div>
      {children && <div className="mb-4">{children}</div>}
    </>
  );
}

/** 例文の枠（単語クイズの ExampleDisplay と同じ：上に線・明朝） */
export function ExampleBlock({ children }: { children: ReactNode }) {
  return (
    <div className="border-t p-2">
      <div className="font-serif text-base text-rw-ink leading-relaxed">{children}</div>
    </div>
  );
}

/** 文法の例文。【 】＝問われている語（単語クイズと同じ印）、《 》＝意味や活用を決める手がかり（答えたあとだけ下線） */
export function DrillContext({ text, word, answered }: { text: string; word: Word; answered: boolean }) {
  return (
    <>
      {text.split(/(【[^】]*】|《[^》]*》)/).map((part, i) => {
        const inner = part.slice(1, -1);
        if (part.startsWith('【')) return <MarkedSentence key={i} text={inner} word={word} spans={[[0, inner.length]]} />;
        if (part.startsWith('《')) return <span key={i} className={answered ? CUE : undefined}>{inner}</span>;
        return <span key={i}>{part}</span>;
      })}
      {answered && text.includes('《') && (
        <span className="block mt-1 font-sans text-[11px] text-rw-ink-soft"><span className={CUE}>下線</span>＝意味を決める手がかり</span>
      )}
    </>
  );
}

/** A〜D の札つきの選択肢。答えたあとは ○・× と色（--rw-ok・--rw-ng） */
export function ChoiceList({ choices, isAnswer, chosen, onSelect }: {
  /** 表示する順に並べた選択肢 */
  choices: readonly string[];
  isAnswer: (index: number) => boolean;
  chosen: number | null;
  onSelect: (index: number) => void;
}) {
  const answered = chosen !== null;
  return (
    <div className="space-y-2">
      {choices.map((choice, i) => {
        let cls = 'bg-rw-paper border-rw-rule text-rw-ink hover:border-rw-ink-soft';
        let labelCls = 'bg-rw-bg text-rw-ink-soft';
        let label = LABELS[i] ?? String(i + 1);
        let tone: CSSProperties | undefined;
        if (answered && (isAnswer(i) || i === chosen)) {
          cls = 'text-rw-ink font-black';
          labelCls = 'bg-rw-paper text-rw-ink';
          label = isAnswer(i) ? '○' : '×';
          tone = answerTone(isAnswer(i) ? 'var(--rw-ok)' : 'var(--rw-ng)');
        } else if (answered) {
          cls = 'bg-rw-paper border-rw-rule text-rw-ink-soft';
        }
        return (
          <button key={`${i}-${choice}`} type="button" disabled={answered} onClick={() => onSelect(i)}
            className={`w-full text-left p-3 rounded-xl border-2 transition font-medium flex items-center ${cls}`}
            style={{ minHeight: '44px', ...tone }}>
            <span className={`inline-flex items-center justify-center w-7 h-7 mr-3 rounded-full font-black text-sm flex-shrink-0 ${labelCls}`}>{label}</span>
            <span className="flex-1">{choice}</span>
          </button>
        );
      })}
    </div>
  );
}

/** 進み具合（単語クイズのカードの下と同じ） */
export function QuizProgress({ no, total, score }: { no: number; total: number; score: number }) {
  const percent = Math.round((no / Math.max(1, total)) * 100);
  return (
    <div className="mt-3 pt-2 border-t border-rw-rule">
      <div className="flex justify-between items-center mb-2 text-sm">
        <span className="font-bold text-rw-ink">{no}/{total}</span>
        <span className="font-medium text-rw-ink-soft">{percent}%</span>
        <span className="text-xs text-rw-ink-soft">スコア: {score}</span>
      </div>
      <div className="w-full rounded-full h-2.5" style={{ background: 'var(--rw-rule)' }}>
        <div className="h-2.5 rounded-full transition-all duration-300 ease-in-out" style={{ width: `${percent}%`, background: 'var(--rw-primary)' }} />
      </div>
    </div>
  );
}
