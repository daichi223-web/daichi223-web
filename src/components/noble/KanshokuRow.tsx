import { useCallback, useState } from 'react';
import { effectiveStage, rankFullName } from '@/lib/nobleData';
import { readMyScore } from '@/lib/myStage';
import { useShukke } from '@/lib/shugyo';
import { KanshokuPicker, PostName } from './KanshokuPicker';

// あなたのキャラの「官職」（テーマ画面）。今名乗っている官職と、官職を選ぶシートを開くボタン。
// 2026-12-18 に学習履歴（NobleStatsDashboard）から移した（ユーザー指示「官職を選ぶもテーマに入れる」）。
// 出家した人は官職を名乗らないので出さない。
export function KanshokuRow({ className = '' }: { className?: string }) {
  const shukke = useShukke();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (shukke) return null;
  const stage = effectiveStage(readMyScore());
  return (
    <div className={className} data-testid="kanshoku-row">
      <div className="text-[10px] font-bold text-rw-ink-soft mb-1">官職</div>
      <div className="flex items-center gap-2">
        <span className="flex-1 min-w-0 text-[13px] text-rw-ink">
          <span className="font-black" style={{ fontFamily: '"Noto Serif JP", serif' }}>{rankFullName(stage.rank)}</span>
          <span className="mx-1 text-rw-ink-soft">・</span>
          <span className="font-bold"><PostName stage={stage} /></span>
        </span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="shrink-0 text-[11px] font-bold px-3 py-1 rounded-full border-2"
          style={{ borderColor: 'var(--rw-primary)', color: 'var(--rw-primary)' }}
        >
          官職を選ぶ
        </button>
      </div>
      <KanshokuPicker stage={stage} open={open} onClose={close} />
    </div>
  );
}

export default KanshokuRow;
