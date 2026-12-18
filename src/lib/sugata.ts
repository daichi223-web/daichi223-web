import { useEffect, useState } from 'react';

// あなたのキャラの「姿」（2026-12-18 ユーザー承認の計画の段階2。テーマ画面で選ぶ）。
//   tenjo＝殿上の道（今までの男性の官職）／miyazukae＝宮仕えの道（女官と后妃。kanshokuJosei.ts）
// 点数・段・位の名前は共通。登録の情報とは結びつけない。端末ごとに保存し、選んでいない端末は null（表示は殿上の道）。
// 選んでいない端末では、進みを送ったときにサーバーの官職名が宮仕えの道の名なら、宮仕えの道を自動で選ぶ（ranking.ts）。
export type Sugata = 'tenjo' | 'miyazukae';

export const SUGATAS: readonly Sugata[] = ['tenjo', 'miyazukae'];
export const SUGATA_LABEL: Record<Sugata, string> = { tenjo: '殿上の道', miyazukae: '宮仕えの道' };

export const SUGATA_KEY = 'kobun.noble.sugata';
export const SUGATA_EVENT = 'kobun:sugata-change';

export function isSugata(v: unknown): v is Sugata {
  return v === 'tenjo' || v === 'miyazukae';
}

/** この端末で選んだ姿。まだ選んでいなければ null */
export function readSugataChoice(): Sugata | null {
  try {
    const v = localStorage.getItem(SUGATA_KEY);
    return isSugata(v) ? v : null;
  } catch {
    return null;
  }
}

export function readSugata(): Sugata {
  return readSugataChoice() ?? 'tenjo';
}

export function writeSugata(sugata: Sugata): void {
  try {
    localStorage.setItem(SUGATA_KEY, sugata);
    window.dispatchEvent(new CustomEvent(SUGATA_EVENT, { detail: sugata }));
  } catch {
    /* noop */
  }
}

export function useSugata(): [Sugata, (sugata: Sugata) => void] {
  const [sugata, setSugata] = useState<Sugata>(readSugata);
  useEffect(() => {
    const sync = () => setSugata(readSugata());
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener(SUGATA_EVENT, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(SUGATA_EVENT, sync);
    };
  }, []);
  return [sugata, writeSugata];
}
