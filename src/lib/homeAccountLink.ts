import { useSyncExternalStore } from 'react';

// ホームのいちばん下で「アカウント」を「まちがい・要望を送る」の左に並べるための印（2026-12-20 ユーザー指示）。
// 要望のリンクは全ページ共通の部品（FeedbackLink）で、ホームの外側にある。ホームが出ていて、登録済みの人のときだけ
// ホーム（HomeReiwa）が true にし、FeedbackLink がそれを見て並べる。クイズ中も URL は「/」なので、URL では決めない。
let shown = false;
const listeners = new Set<() => void>();

export function setHomeAccountLink(next: boolean): void {
  if (shown === next) return;
  shown = next;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export function useHomeAccountLink(): boolean {
  return useSyncExternalStore(subscribe, () => shown, () => false);
}
