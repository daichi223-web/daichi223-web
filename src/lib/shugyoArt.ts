// 修行の道の山の絵（2026-12-20 ユーザー指示「出家の画面はもう少し整えたい」「山だけでも変えて」）。
// 原本と作り直し = assets-src/shugyo/。絵は昼の1枚で、朝・夕・夜は空の色を重ねる。
import type { Rokuji } from './shugyoLife';

export const YAMA_ART = '/shugyo/yama-hiru.webp';
export const YAMA_TINT: Partial<Record<Rokuji['sky'], { color: string; opacity: number }>> = {
  dawn: { color: '#f3c9a4', opacity: 0.4 },
  dusk: { color: '#e08a5a', opacity: 0.5 },
  night: { color: '#33457c', opacity: 0.85 },
};
