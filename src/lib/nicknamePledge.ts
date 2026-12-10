/**
 * ニックネームを決める前に、公序良俗に反しない名前かを生徒に考えさせる確かめの項目（2026-12-10 ユーザー指示
 * 「ニックネーム決定する時に公序良俗に反しない名前であるかを考えさせる画面を入れて」）。
 * 機械の判定（rankingRules.ts の checkNickname＝禁止語・URL）とは別。ここは本人が一つずつ確かめるための文。
 * 画面 = src/components/ranking/NicknameCheckSheet.tsx。全部にチェックが付いたときだけ決められる。
 */

export type NicknamePledge = { id: string; text: string };

export const NICKNAME_PLEDGES: readonly NicknamePledge[] = [
  { id: 'real', text: '本名や、自分・友だちだと分かる名前ではない' },
  { id: 'hurt', text: '人をからかったり、傷つけたり、仲間外れにしたりする言葉ではない' },
  { id: 'vulgar', text: '下品な言葉・性的な言葉・暴力をあおる言葉ではない' },
  { id: 'impersonate', text: '実在の人（友だち・先生・有名人）になりすます名前ではない' },
  { id: 'discrimination', text: '見た目・出身・性別・障害などで人を見下す言葉を含まない' },
  { id: 'explain', text: '先生や家の人に見られても、どうしてこの名前にしたか説明できる' },
];

/** 全部の項目にチェックが付いたか */
export function allPledged(checked: ReadonlySet<string>): boolean {
  return NICKNAME_PLEDGES.every((p) => checked.has(p.id));
}
