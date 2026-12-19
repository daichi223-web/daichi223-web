import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  FEEDBACK_BODY_MAX, FeedbackError, sendFeedback, showsFeedbackLink, type FeedbackKind,
} from '@/lib/feedback';
import { useHomeAccountLink } from '@/lib/homeAccountLink';

// 全ページ最下部の「まちがい・要望を送る」（2026-12-07 ユーザー指示「気付いたところから送れるように、
// すべてのページの下部にさりげなく」）。通常の流れで1行（fixed にしない）。押すと下からシートが出る。
// 届いたものは教員画面の「要望」タブで見る（api/feedback.ts → feedback 表）。

/** 2つのリンクの見た目。押せる高さは44px、並びの高さは32px（負の余白で詰める） */
const LINK_CLASS = 'text-xs text-scaffold underline underline-offset-2 decoration-dotted px-3 py-3.5 -my-1.5';

const KINDS: { value: FeedbackKind; label: string }[] = [
  { value: 'mistake', label: 'まちがいの報告' },
  { value: 'request', label: 'ほしい機能' },
  { value: 'other', label: 'その他' },
];

/**
 * 直前の画面の背景色。ページの下に白い帯が出ないよう、リンクの帯を同じ色にそろえる（透明なら既定の --rw-bg）。
 * 色が変わるのは、画面を移ったとき・テーマ（🎨の配色。ThemeContext が <html> の style の --rw-* を書き換える）・
 * 単語クイズの背景色の設定（画面の一番外の要素の style）。それぞれ見張って取り直す。
 */
function usePageBackground(ref: React.RefObject<HTMLElement>, key: string) {
  useEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    let watched: Element | null = null;
    const attrObserver = new MutationObserver(() => apply());
    const apply = () => {
      let prev = el.previousElementSibling as HTMLElement | null;
      // 画面の外に出る要素（シートなど）は飛ばす
      while (prev && getComputedStyle(prev).position === 'fixed') prev = prev.previousElementSibling as HTMLElement | null;
      const c = prev ? getComputedStyle(prev).backgroundColor : '';
      el.style.backgroundColor = c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent' ? c : 'var(--rw-bg)';
      if (prev !== watched) {
        attrObserver.disconnect();
        watched = prev;
        attrObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
        if (prev) attrObserver.observe(prev, { attributes: true, attributeFilter: ['style', 'class'] });
      }
    };
    apply();
    const t = window.setTimeout(apply, 600);
    const childObserver = new MutationObserver(apply);
    childObserver.observe(parent, { childList: true });
    return () => { window.clearTimeout(t); childObserver.disconnect(); attrObserver.disconnect(); };
  }, [ref, key]);
}

export default function FeedbackLink() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const bandRef = useRef<HTMLDivElement>(null);
  const visible = showsFeedbackLink(pathname);
  const showAccount = useHomeAccountLink();
  usePageBackground(bandRef, pathname);
  if (!visible) return null;
  return (
    <>
      <div ref={bandRef} className="print:hidden relative z-[1] flex items-center justify-center gap-4 pt-6 pb-5 bg-rw-bg">
        {showAccount && <Link to="/account" className={LINK_CLASS}>アカウント</Link>}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={LINK_CLASS}
        >
          まちがい・要望を送る
        </button>
      </div>
      {open && <FeedbackSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const [kind, setKind] = useState<FeedbackKind>('mistake');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    areaRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [onClose]);

  const trimmed = body.trim();
  const canSend = trimmed.length > 0 && !sending;

  const submit = async () => {
    if (!canSend || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    try {
      await sendFeedback({ kind, body: trimmed });
      setDone(true);
    } catch (e) {
      setError(e instanceof FeedbackError && e.status === 429 ? e.message : '送れませんでした。時間をおいてもう一度お試しください。');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  return (
    <>
      <div onClick={onClose} className="fixed inset-0 z-[60] print:hidden" style={{ background: 'rgba(26,20,17,0.4)' }} />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed left-0 right-0 bottom-0 z-[61] bg-rw-paper rounded-t-2xl px-5 pt-4 pb-7 max-h-[85vh] overflow-y-auto print:hidden"
        style={{ borderTop: '1px solid var(--rw-ink-soft)' }}
      >
        <div className="w-9 h-1 mx-auto mb-3.5 rounded" style={{ background: 'var(--rw-ink-soft)' }} aria-hidden />
        <h2 id={titleId} className="text-lg font-black tracking-wide text-rw-ink mb-3" style={{ fontFamily: '"Noto Serif JP", serif' }}>
          まちがい・要望を送る
        </h2>

        {done ? (
          <div>
            <p className="text-sm text-rw-ink py-4" role="status">送りました。ありがとうございます。</p>
            <button type="button" onClick={onClose} className="w-full rounded-lg border border-rw-rule py-2.5 text-sm font-bold text-rw-ink">
              閉じる
            </button>
          </div>
        ) : (
          <>
            <fieldset className="mb-3">
              <legend className="sr-only">種類</legend>
              <div className="flex flex-wrap gap-2">
                {KINDS.map((k) => (
                  <label
                    key={k.value}
                    className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-bold ${
                      kind === k.value ? 'border-rw-ink bg-rw-ink text-rw-paper' : 'border-rw-rule text-rw-ink'
                    }`}
                  >
                    <input type="radio" name="feedback-kind" value={k.value} checked={kind === k.value}
                      onChange={() => setKind(k.value)} className="sr-only" />
                    {k.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="sr-only" htmlFor={`${titleId}-body`}>内容</label>
            <textarea
              id={`${titleId}-body`}
              ref={areaRef}
              value={body}
              maxLength={FEEDBACK_BODY_MAX}
              rows={5}
              onChange={(e) => setBody(e.target.value)}
              placeholder="例：この訳がおかしい気がします"
              className="w-full rounded-lg border border-rw-rule bg-white/60 px-3 py-2 text-[15px] text-rw-ink"
            />
            <div className="flex justify-between text-[11px] text-rw-ink-soft mt-1 mb-3">
              <span>いま開いているページの場所もいっしょに送ります</span>
              <span>{body.length}/{FEEDBACK_BODY_MAX}</span>
            </div>

            {error && <p className="text-xs mb-2" style={{ color: 'var(--rw-ng)' }} role="alert">{error}</p>}

            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="flex-1 rounded-lg border border-rw-rule py-2.5 text-sm font-bold text-rw-ink">
                やめる
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={!canSend}
                className="flex-1 rounded-lg bg-rw-ink text-rw-paper py-2.5 text-sm font-bold disabled:opacity-40"
              >
                {sending ? '送っています…' : '送る'}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
