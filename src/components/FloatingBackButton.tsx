import { useNavigate } from "react-router-dom";

/**
 * 右下に固定の「←」ボタン（2026-12-11、ユーザー指摘「戻るボタンが左上は右手の親指で押しにくい」）。
 * 左上の文字のリンクは残し、これは右手の親指が届く所に足す。
 *
 * historyBack=true のときは、アプリの中で前の画面があれば一つ前へ戻る（単語一覧の同じ位置に戻るため）。
 * 前が無い（直接開いた・最初の画面）ときは to へ移る。
 */
export function FloatingBackButton({
  to,
  label,
  caption,
  historyBack = false,
}: {
  to: string;
  label: string;
  /** 矢印の下に出す行き先（2026-12-20 ユーザー指摘「どこにいくのかわかりにくい」） */
  caption: string;
  historyBack?: boolean;
}) {
  const navigate = useNavigate();
  const onClick = () => {
    // React Router は history.state.idx に、アプリの中で何画面目かを持つ（0＝アプリで最初の画面）
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (historyBack && idx > 0) navigate(-1);
    else navigate(to);
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="fixed z-30 right-4 flex flex-col items-center justify-center rounded-full border-2 border-rw-ink bg-rw-paper text-rw-ink shadow-lg active:scale-95 transition-transform print:hidden"
      style={{ width: 56, height: 56, bottom: "max(16px, calc(env(safe-area-inset-bottom) + 12px))" }}
    >
      <span aria-hidden className="text-[20px] font-black leading-none">←</span>
      <span aria-hidden className="mt-0.5 text-[11px] font-bold leading-none">{caption}</span>
    </button>
  );
}

/** 右下のボタンで一覧の最後の行が隠れないようにする下の余白（ボタン56px＋上下の間） */
export const FLOATING_BACK_SPACE = 96;
