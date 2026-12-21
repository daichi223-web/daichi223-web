import { useEffect, useId, useRef, useState } from 'react';
import { NICKNAME_PLEDGES, allPledged } from '@/lib/nicknamePledge';

/**
 * ニックネームを決める前の確かめ（2026-12-10 ユーザー指示）。
 * 学年のみんなと先生にどう見えるかを示し、公序良俗に反しない名前かを項目ごとに本人に確かめさせる。
 * 全部にチェックが付くまで「この名前で決める」は押せない。チェックは開くたびに空から。
 * 見た目は「まちがい・要望を送る」（FeedbackLink.tsx）の下からのシートと同じ式。
 */
export default function NicknameCheckSheet({ nickname, onConfirm, onClose }: {
  nickname: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [onClose]);

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const ready = allPledged(checked);

  return (
    <>
      <div onClick={onClose} className="fixed inset-0 z-[60] print:hidden" style={{ background: 'rgba(26,20,17,0.4)' }} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed left-0 right-0 bottom-0 z-[61] bg-rw-paper rounded-t-2xl px-5 pt-4 pb-7 max-h-[85vh] overflow-y-auto print:hidden"
        style={{ borderTop: '1px solid var(--rw-ink-soft)' }}
      >
        <div className="w-9 h-1 mx-auto mb-3.5 rounded" style={{ background: 'var(--rw-ink-soft)' }} aria-hidden />
        <h2 id={titleId} className="text-lg font-black tracking-wide text-rw-ink mb-2" style={{ fontFamily: '"Noto Serif JP", serif' }}>
          この名前で出して大丈夫？
        </h2>

        <p className="text-[12px] text-rw-ink-soft">同じ学年のみんなと先生の画面に、こう出ます。</p>
        <div className="mt-1.5 mb-3 rounded-xl border border-rw-rule bg-rw-bg px-3 py-2 flex items-center gap-2">
          <span className="text-[11px] font-bold text-rw-ink-soft">名前</span>
          <span className="text-[16px] font-black text-rw-ink break-all" style={{ fontFamily: '"Noto Serif JP", serif' }}>{nickname}</span>
        </div>

        <p className="text-[12.5px] leading-relaxed text-rw-ink mb-2">
          名前は、決めたあともしばらく多くの人の目にふれます。<span className="font-bold">公序良俗</span>（社会の決まりや、みんなが気持ちよく過ごすための常識）に反していないか、一つずつ考えて確かめてください。
        </p>

        <fieldset className="mb-3">
          <legend className="sr-only">確かめること</legend>
          <ul className="space-y-1.5">
            {NICKNAME_PLEDGES.map((p, i) => {
              const on = checked.has(p.id);
              return (
                <li key={p.id}>
                  <label
                    className="flex items-start gap-2.5 rounded-lg border px-3 py-2 cursor-pointer text-[13px] leading-snug text-rw-ink"
                    style={{ borderColor: on ? 'var(--rw-primary)' : 'var(--rw-rule)', background: on ? 'var(--rw-primary-soft)' : 'transparent' }}
                  >
                    <input
                      ref={i === 0 ? firstRef : undefined}
                      type="checkbox"
                      checked={on}
                      onChange={() => toggle(p.id)}
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ accentColor: 'var(--rw-primary)' }}
                    />
                    <span>{p.text}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>

        <p className="text-[11px] leading-relaxed text-rw-ink-soft mb-3">
          ひとつでも迷ったら、別の名前にしましょう。ふさわしくない名前は、先生が外したり、表示しないようにしたりできます。
        </p>

        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-lg border border-rw-rule py-2.5 text-sm font-bold text-rw-ink">
            考え直す
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!ready}
            className="flex-1 rounded-lg bg-rw-ink text-rw-paper py-2.5 text-sm font-bold disabled:opacity-40"
          >
            この名前で決める
          </button>
        </div>
        {!ready && (
          <p className="mt-1.5 text-center text-[11px] text-rw-ink-soft" aria-live="polite">
            あと {NICKNAME_PLEDGES.length - checked.size} つ確かめると決められます
          </p>
        )}
      </div>
    </>
  );
}
