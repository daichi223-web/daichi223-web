import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import BadgeChip from './BadgeChip';
import { BADGE_HOW, TIER_NAMES, badgePeriods, badgeStory, badgeText, type BadgeChip as Chip } from '@/lib/rankingBadges';
import { recordLabel, type Records } from '@/lib/ranking';

/** 自分の記録。自分の札の説明に、もらった週を出すため（ほかの人の札には出さない） */
export const MyRecords = createContext<Records | null>(null);

const SERIF = { fontFamily: '"Noto Serif JP", serif' };
/** 自分の札に並べる週の数。それより前は「ほか◯回」 */
const SHOW = 5;

/**
 * 名前の横の称号。押すと、どうやってもらったかを下からのシートで出す（2026-12-31 ユーザー指示）。
 * 札は小さいので、押せる範囲だけを上下左右に広げる。children があれば、札の代わりにその字を出す（設定の「説明」）
 */
export default function BadgeButton({ badge, name, mine = false, className = '', children }: { badge: Chip; name: string; mine?: boolean; className?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`称号「${badgeText(badge)}」の説明`}
        className={`relative shrink-0 leading-none after:absolute after:-inset-x-1.5 after:-inset-y-2.5 ${className}`}
      >
        {children ?? <BadgeChip badge={badge} />}
      </button>
      {open && <BadgeSheet badge={badge} name={name} mine={mine} onClose={() => setOpen(false)} />}
    </>
  );
}

function BadgeSheet({ badge, name, mine, onClose }: { badge: Chip; name: string; mine: boolean; onClose: () => void }) {
  const s = badgeStory(badge);
  const records = useContext(MyRecords);
  const got = mine && records ? badgePeriods(badge, records).slice(0, Math.min(SHOW, badge.n)) : [];
  return (
    <Sheet onClose={onClose} title={<BadgeChip badge={badge} big />}>
      {(s.yomi || s.imi) && (
        <p className="mt-1.5 text-[12px] leading-relaxed text-rw-ink-soft">
          {s.yomi && <span className="mr-2 font-bold">{s.yomi}</span>}
          {s.imi}
        </p>
      )}
      <Midashi>もらい方</Midashi>
      <p className="text-[13.5px] leading-relaxed text-rw-ink">{s.how}</p>
      <Midashi>{mine ? 'あなた' : name}の記録</Midashi>
      <div className="rounded-xl border border-rw-rule bg-rw-bg px-3 py-2 text-rw-ink">
        <p className="text-[15px] font-black" style={SERIF}>{s.count}</p>
        {got.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-[12px] tabular-nums">
            {got.map((g) => (
              <li key={g.start} className="flex gap-3">
                <span className="flex-1">{recordLabel(s.unit === '月' ? 'month' : 'week', g.start)}</span>
                <span className="font-bold">{g.place}位</span>
                <span className="w-14 text-right">{g.correct}問</span>
              </li>
            ))}
            {badge.n > got.length && <li className="text-rw-ink-soft">ほか{badge.n - got.length}回</li>}
          </ul>
        )}
      </div>
      {s.steps && (
        <>
          <Midashi>色は、回数で上がります</Midashi>
          <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-[11px] text-rw-ink-soft">
            {s.steps.map((n, i) => (
              <li key={i} className="flex items-center gap-1.5" aria-current={i === badge.tier ? 'step' : undefined}>
                {i > 0 && <span aria-hidden>→</span>}
                <span className="rounded-full p-0.5" style={i === badge.tier ? { boxShadow: '0 0 0 2px var(--rw-primary)' } : { opacity: i < badge.tier ? 1 : 0.5 }}>
                  <BadgeChip badge={{ ...badge, tier: i, n: 1, label: `${TIER_NAMES[i]} ${n}回` }} className="!px-2 !py-0.5 !text-[12px]" />
                </span>
              </li>
            ))}
          </ol>
          {s.next && <p className="mt-1.5 text-[12.5px] font-bold text-rw-ink">{s.next}になります。</p>}
        </>
      )}
      <p className="mt-3 text-[11px] leading-relaxed text-rw-ink-soft">{s.unit}が終わると決まります。一度もらった札は、なくなりません。</p>
    </Sheet>
  );
}

/** 記録の一覧の「名勝負」の印。押すと、何の印かを出す */
export function CloseMark({ close }: { close: 'close' | 'tie' }) {
  const [open, setOpen] = useState(false);
  const label = close === 'tie' ? '名勝負（持）' : '名勝負';
  return (
    <>
      <button
        type="button"
        // 週の見出し（開け閉め）の中にあるので、見出しの方は動かさない
        onClick={(e) => { e.preventDefault(); setOpen(true); }}
        aria-haspopup="dialog"
        aria-label={`「${label}」の説明`}
        className="relative ml-2 rounded-full border px-1.5 py-px text-[10px] font-black after:absolute after:-inset-x-1.5 after:-inset-y-2.5"
        style={{ borderColor: 'var(--rw-primary)', color: 'var(--rw-primary)', ...SERIF }}
      >
        {label}
      </button>
      {open && (
        <Sheet onClose={() => setOpen(false)} title={<span style={SERIF}>{label}の週</span>}>
          <p className="mt-2 text-[13.5px] leading-relaxed text-rw-ink">{BADGE_HOW.meishobu.replace('なら、もらえます', 'なら、称号「名勝負」がもらえます')}</p>
          {close === 'tie' && <p className="mt-2 text-[13.5px] leading-relaxed text-rw-ink">この週は、1位が同じ数で並びました。「持（じ）」は、歌合で引き分けのことです。</p>}
        </Sheet>
      )}
    </>
  );
}

const Midashi = ({ children }: { children: ReactNode }) => <h3 className="mb-1 mt-3 text-[11px] font-bold text-rw-ink-soft">{children}</h3>;

/** 下からのシート。見た目と閉じ方は NicknameCheckSheet と同じ。一覧の中から出すので、画面のいちばん外に置く */
function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <>
      <div onClick={onClose} className="fixed inset-0 z-[60] print:hidden" style={{ background: 'rgba(26,20,17,0.4)' }} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed bottom-0 left-0 right-0 z-[61] max-h-[85vh] overflow-y-auto rounded-t-2xl bg-rw-paper px-5 pb-7 pt-4 print:hidden"
        style={{ borderTop: '1px solid var(--rw-ink-soft)' }}
      >
        <div className="mx-auto max-w-xl">
          <div className="mx-auto mb-3.5 h-1 w-9 rounded" style={{ background: 'var(--rw-ink-soft)' }} aria-hidden />
          <h2 id={titleId} className="text-lg font-black text-rw-ink">{title}</h2>
          {children}
          <button ref={closeRef} type="button" onClick={onClose} className="mt-4 w-full rounded-lg border border-rw-rule py-2.5 text-sm font-bold text-rw-ink">
            閉じる
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
