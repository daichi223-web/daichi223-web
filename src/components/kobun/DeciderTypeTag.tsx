import { DECIDER_TYPES } from '@/lib/kobun/vocabIndexList';

/**
 * 決め手の型の札（呼応・共起語・対象・視点・場面・つき方・活用の形・決まった形）。
 * 単語一覧の「見分け方」と単語カードの「意味の見分け方」で使う（2026-11-15 見本）。
 * 長押し・ホバーで型の説明（title）。
 */
export function DeciderTypeTag({ type, strong = false }: { type?: string; strong?: boolean }) {
  if (!type) return null;
  // strong＝文法道場の助動詞の意味の吹き出し（AuxMeaningGroups）。意味の判定に効く観点なので大きく・色つきで
  // （2026-12-15 先生の指示「意味の判定に効く観点はもっと目立つ表示にする」）。単語の画面は今までどおり
  if (strong) {
    return (
      <span
        title={DECIDER_TYPES[type]}
        className="inline-block align-[1px] mr-1.5 text-[12px] font-black leading-none px-2 py-[4px] rounded-md"
        style={{ color: 'var(--rw-paper)', background: 'var(--rw-primary)' }}
      >
        {type}
      </span>
    );
  }
  return (
    <span
      title={DECIDER_TYPES[type]}
      className="inline-block align-[1px] mr-1 text-[10px] font-black leading-none px-1.5 py-[3px] rounded border"
      style={{ color: 'var(--rw-ink)', borderColor: 'var(--rw-ink)', background: 'var(--rw-paper)' }}
    >
      {type}
    </span>
  );
}
