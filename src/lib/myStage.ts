import { effectiveStage, rankFullName } from './nobleData';
import { rankScoreOf } from './fieldMastery';
import { readPeakTiers } from './peakTiers';
import { readWeekBonus, withWeekBonus } from './weekBonus';

// 今の位階を通信なしで読む（単語クイズの答え合わせで、右側の「自分」のアイコンと位階名に使う）。
// 点数 = localStorage の peak-lock 済み ★（kobun.noble.peakTiers）の合計＋週のボーナス（weekBonus.ts）。ホーム／学習履歴が直近に計算した値と一致する。
// 別端末・初回・localStorage 消去直後は 0 点＝第1階になる。クイズのセッション中は更新しない（割り切り。docs に書く）。

export type MyStage = { n: number; rank: string; post: string }; // rank は表示用の「従五位下」の形

const FIRST: MyStage = { n: 1, rank: '無位', post: '雑任' };

export function readMyStage(): MyStage {
  try {
    if (typeof window === 'undefined') return { ...FIRST };
    const stage = effectiveStage(readMyScore());
    return { n: stage.n, rank: rankFullName(stage.rank), post: stage.post };
  } catch {
    return { ...FIRST };
  }
}

/** 位階と同じ点数（★の合計＋週のボーナス）。出家した人の修行の段に使う */
export function readMyScore(): number {
  try {
    return typeof window === 'undefined' ? 0 : withWeekBonus(rankScoreOf(Object.values(readPeakTiers())), readWeekBonus());
  } catch {
    return 0;
  }
}
