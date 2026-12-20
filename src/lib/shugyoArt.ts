// 修行の道の絵（2026-12-20 ユーザー指示「出家の画面はもう少し整えたい」「この3か所の方向で進めて」）。
// 僧の肖像＝段のまとまりごとに5枚・修行の絵＝4枚・山＝昼と夜。原本と作り直し = assets-src/shugyo/。
// 衣と袈裟の色は段の違いが見て分かるように決めたもので、史料にもとづく色分けではない。
import type { GyoKind } from './gyo';
import type { Rokuji } from './shugyoLife';

/** 肖像の番号と、その姿になる段（この段から）。段が上がって前の姿に戻ることは無い */
const SO_FROM = [1, 3, 7, 11, 16] as const;

export function soArtNo(stepN: number): number {
  return Math.max(1, SO_FROM.filter((from) => stepN >= from).length);
}
export const soArt = (stepN: number): string => `/shugyo/so-${soArtNo(stepN)}.webp`;
export const gyoArt = (k: GyoKind): string => `/shugyo/gyo-${k}.webp`;
/** 山の絵。朝と夕は、昼の絵に空の色を重ねる */
export const yamaArt = (sky: Rokuji['sky']): string => (sky === 'night' ? '/shugyo/yama-yoru.webp' : '/shugyo/yama-hiru.webp');
export const YAMA_TINT: Partial<Record<Rokuji['sky'], { color: string; opacity: number }>> = {
  dawn: { color: '#f3c9a4', opacity: 0.4 },
  dusk: { color: '#e08a5a', opacity: 0.5 },
};
