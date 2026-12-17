/**
 * 修行の記録は、どちらが進んでいるか。端末（gyo.ts の mergeSaved）とサーバー（api/_rankingInput.ts の mergeShugyo）が同じ決まりで使う。
 * 番号（rev＝修行が1つ進むたび・選ぶたびに1つ増える）の大きい方。同じなら、安居のその日の問題数が新しい方（後の日・多い方）。
 */
export type GyoMark = { rev: number; day: string; dayN: number };

export const isAhead = (a: GyoMark, b: GyoMark): boolean =>
  a.rev !== b.rev ? a.rev > b.rev : a.day !== b.day ? a.day > b.day : a.dayN > b.dayN;
