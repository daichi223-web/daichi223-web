import { useSyncExternalStore } from 'react';
import { learningVersion, subscribeLearningVersion } from '@/lib/learningVersion';

/**
 * 学習の記録が書かれるたびに変わる番号。記録を数える画面の useEffect の依存に入れると、保存が終わったときに読み直す
 * （2026-12-20。答えてすぐ学習履歴やホームへ戻ると、保存の前の数を読んだまま止まっていた）。
 */
export function useLearningVersion(): number {
  return useSyncExternalStore(subscribeLearningVersion, learningVersion, learningVersion);
}
