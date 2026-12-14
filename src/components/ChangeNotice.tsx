import { useCallback, useEffect, useRef, useState } from 'react';
import { FaceAvatar } from './noble/FaceAvatar';
import { TEACHERS, TEACHER_VOICE_ENABLED, teacherImage } from '../lib/teachers';
import { useChatTeacher } from '../lib/chatTeacher';
import { usePortraitTone } from '../lib/portraitTone';
import {
  CHANGE_NOTICE_TEXT,
  CHANGE_NOTICES,
  noticeText,
  startNoticeVisit,
  type ChangeNoticeEntry,
  type NoticeScreen,
} from '../lib/changeNotices';

// 変更の案内（2026-12-15。表と決め方は lib/changeNotices.ts）。
// 画面の下に先生の吹き出しを重ねる（問題を下へ押し下げない・レイアウトを動かさない）。押すのは「わかった」1つ。
// 先生と絵の雰囲気は単語クイズの設定（useChatTeacher・usePortraitTone）。TEACHER_VOICE_ENABLED が false なら、先生の絵と名前の無い同じ枠。
// 2026-12-15 画面確認 V6 の指摘で低くした（枠 213px → 150px 以下）：地は不透明、先生の絵は小さく（28px）左に、
// 1〜3文は1つの吹き出しに続けて詰め、「わかった」は吹き出しの右下に小さく置く。吹き出しの色・枠・角は ChatRow の先生の吹き出しと同じ。
// 2026-12-15 画面確認 V7：「わかった」が上の行の文字に 2.8px かかったので、高さ 20px（py-0・leading-5）・下 4px にして最後の行の中に収めた。
// 枠の高さは NOTICE_PANEL_MAX_PX を上限にし、文字を大きくした端末などで超えるときは枠の中を送る。
// 重ねた枠の高さぶんの余白を、置いた所（画面の中身の最後）に足す。上の中身は動かさず、隠れた選択肢はスクロールで出せる。

/** 枠（地と縁のある箱）の高さの上限（px） */
export const NOTICE_PANEL_MAX_PX = 150;
/** 先生の絵の大きさ（px。答え合わせの 36px より小さく） */
export const NOTICE_AVATAR_PX = 28;
/** 吹き出しの最後の行に「わかった」の分として空ける幅（px） */
export const NOTICE_OK_SPACE_PX = 76;

/**
 * 画面を開いた間の案内。開いたときに1回だけ決める（初めて使う生徒の分は、出さずに見たことにする）。
 * dismiss は「わかった」と、答え始めたとき（呼ぶ側の1問に答えた知らせ）の両方から呼ぶ。2回目からは何もしない。
 */
export function useChangeNotice(
  screen: NoticeScreen,
  table: readonly ChangeNoticeEntry[] = CHANGE_NOTICES,
): { notice: ChangeNoticeEntry | null; dismiss: () => void } {
  const [visit] = useState(() => startNoticeVisit(screen, undefined, table));
  const [notice, setNotice] = useState<ChangeNoticeEntry | null>(visit.notice);
  useEffect(() => {
    visit.commitSilent();
  }, [visit]);
  const dismiss = useCallback(() => {
    if (visit.close()) setNotice(null);
  }, [visit]);
  return { notice, dismiss };
}

/** 先生の吹き出し（ChatRow の teacherBubble の plain と同じ色・枠・角。余白と行間だけ詰める） */
const BUBBLE = 'relative border px-2.5 py-1.5 text-[13px] leading-snug break-words rounded-2xl rounded-tl-md bg-rw-paper border-rw-rule text-rw-ink';

export function ChangeNotice({
  notice,
  onDismiss,
  voice = TEACHER_VOICE_ENABLED,
}: {
  notice: ChangeNoticeEntry | null;
  onDismiss: () => void;
  /** 先生の絵と名前を出すか（既定は TEACHER_VOICE_ENABLED） */
  voice?: boolean;
}) {
  const [teacher] = useChatTeacher();
  const [tone] = usePortraitTone();
  const overlayRef = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState(0);

  // 重ねた層の高さを測り、同じ高さの余白を置く（文字の大きさ・幅で高さが変わるので見張る）
  useEffect(() => {
    const el = overlayRef.current;
    if (!notice || !el) {
      setSpace(0);
      return;
    }
    const measure = () => setSpace(Math.ceil(el.getBoundingClientRect().height));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [notice]);

  if (!notice) return null;
  const t = TEACHERS[teacher];
  return (
    <>
      <div aria-hidden style={{ height: space }} data-testid="change-notice-space" />
      <div
        ref={overlayRef}
        className="fixed inset-x-0 bottom-0 z-40 px-2 pointer-events-none print:hidden"
        style={{ paddingBottom: 'max(6px, env(safe-area-inset-bottom))' }}
      >
        <div
          role="status"
          className="pointer-events-auto w-full max-w-2xl mx-auto overflow-y-auto rounded-2xl border border-rw-rule shadow-lg px-2 py-1.5"
          style={{ background: 'var(--rw-paper)', maxHeight: NOTICE_PANEL_MAX_PX }}
          data-testid="change-notice"
        >
          <div className="flex items-start gap-1.5">
            {voice && (
              <FaceAvatar src={teacherImage(teacher, tone)} size={NOTICE_AVATAR_PX} alt={t.name} className="shrink-0 mt-3" />
            )}
            <div className="min-w-0 flex-1">
              {voice && <p className="text-[10px] leading-none font-black text-rw-ink-soft ml-1 mb-0.5">{t.name}</p>}
              <div className={BUBBLE}>
                {noticeText(notice, voice ? teacher : null)}
                {/* 最後の行の右に「わかった」の分を空ける（入らなければ次の行へ回る） */}
                <span aria-hidden className="inline-block" style={{ width: NOTICE_OK_SPACE_PX }} />
                <button
                  type="button"
                  onClick={onDismiss}
                  className="absolute right-1.5 bottom-1 px-3 py-0 leading-5 rounded-full bg-rw-ink text-rw-paper text-[12px] font-black tracking-wider active:scale-95 transition-transform"
                >
                  {CHANGE_NOTICE_TEXT.ok}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default ChangeNotice;
