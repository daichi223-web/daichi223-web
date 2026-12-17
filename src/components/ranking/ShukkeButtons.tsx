import { useState } from 'react';
import { RankingError, updateRanking } from '@/lib/ranking';
import { beginShugyo } from '@/lib/shugyo';

// 出家・還俗のボタン（2026-12-09・12-17 ユーザー指示）。入口は1つずつ：
// 出家＝みんなの頑張りの上の「出家する」、還俗＝修行の道の下の「みんなの頑張りに戻る（還俗）」。
// 間違って押さないよう、どちらも確認の窓を出す。先生は生徒を出家・還俗させられない。
const CONFIRM_SHUKKE =
  '出家しますか？\nみんなの頑張りに名前が出なくなり、ホームの位階は修行の段に変わります。修行の段は、単語の点数と、自分で選ぶ修行の両方で上がります。\nいつでも還俗して戻れます。';
const CONFIRM_GENZOKU = '還俗しますか？\nみんなの頑張りに戻り、ホームの修行の段は位階に戻ります。いつでもまた出家できます。';

function useVisible(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const change = async (visible: boolean) => {
    if (!window.confirm(visible ? CONFIRM_GENZOKU : CONFIRM_SHUKKE)) return;
    setBusy(true);
    setErr(null);
    try {
      await updateRanking({ visible });
      if (!visible) beginShugyo();
      await reload();
    } catch (e) {
      setErr(e instanceof RankingError ? e.message : visible ? '戻れませんでした' : '出家できませんでした');
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, change };
}

/** 出家する（みんなの頑張りから外れて修行の道へ） */
export function ShukkeButton({ reload }: { reload: () => Promise<void> }) {
  const { busy, err, change } = useVisible(reload);
  return (
    <div className="mb-2 flex items-center justify-end gap-2">
      {err && <span className="text-[11px] font-bold" style={{ color: 'var(--rw-ng)' }}>{err}</span>}
      <span className="text-[10.5px] text-rw-ink-soft">みんなの頑張りから外れて修行の道へ</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => void change(false)}
        className="shrink-0 text-[12px] font-bold px-3 py-1 rounded-full border-2 disabled:opacity-50"
        style={{ borderColor: 'var(--rw-ink-soft)', color: 'var(--rw-ink)', background: 'var(--rw-paper)' }}
      >
        🪷 出家する
      </button>
    </div>
  );
}

/** 還俗する（みんなの頑張りに戻る） */
export function ReturnButton({ reload }: { reload: () => Promise<void> }) {
  const { busy, err, change } = useVisible(reload);
  return (
    <p className="mt-4">
      <button
        type="button"
        disabled={busy}
        onClick={() => void change(true)}
        className="min-h-[40px] rounded-full border-2 px-4 text-[12.5px] font-bold disabled:opacity-50"
        style={{ borderColor: 'var(--rw-primary)', color: 'var(--rw-primary)' }}
      >
        みんなの頑張りに戻る（還俗）
      </button>
      {err && <span className="ml-2 text-[12px] font-bold" style={{ color: 'var(--rw-ng)' }}>{err}</span>}
    </p>
  );
}
