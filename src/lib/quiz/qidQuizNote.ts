/**
 * 語を絞って始めた単語クイズの添え書き（設定欄の下に1行。App.tsx の qidQuizNote が描く）。
 * 語を絞った出題では設定欄の「範囲」を使わないので、どこから出しているかを書く。
 * 宿題は 2026-12-22、苦手復習と選んだ語は 2026-12-23（どちらもユーザー承認の文）。
 * 今日の分は設定欄の範囲の中から出すので、添え書きを付けない。
 */
export type QidQuizSource =
  /** ホームの宿題カードの「単語の残り」 */
  | { kind: 'homework'; title?: string }
  /** ホームの苦手復習（範囲ではなく、全部の語から苦手な語を選ぶ） */
  | { kind: 'weak' }
  /** ?qid=（教材・単語カード・学習履歴・検索など）と、結果画面の「間違えた語」 */
  | { kind: 'picked' };

export function qidQuizNoteText(source: QidQuizSource): string {
  if (source.kind === 'homework') {
    return `📝 いまは宿題${source.title ? `「${source.title}」` : ''}のまだ正解していない語から出しています`;
  }
  if (source.kind === 'weak') return '📝 いまは、全部の範囲の苦手な語から出しています';
  return '📝 いまは、選んだ語から出しています';
}
