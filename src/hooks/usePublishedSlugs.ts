import { useEffect, useState } from 'react';
import { getPublishedSlugs, peekPublishedSlugs } from '@/lib/textPublications';

/** 返事をここまで待ったら、取れなかったときと同じに扱う（電波が悪くても教材を開けるように） */
export const PUBLISHED_WAIT_MS = 5000;

/**
 * 教材の一覧に出す、公開中の教材。
 * undefined＝読み込み中（一覧を出さない。前は全部の教材が一瞬見えていた。2026-12-26 ユーザー指摘）、
 * null＝取れなかったので全部出す。
 * 前に取れたものがあれば古くてもすぐ返し、裏で取り直す。取り直せなかったときは前のものを残す。
 */
export function usePublishedSlugs(): Set<string> | null | undefined {
  const [slugs, setSlugs] = useState<Set<string> | null | undefined>(peekPublishedSlugs);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => setSlugs((cur) => cur ?? null), PUBLISHED_WAIT_MS);
    void getPublishedSlugs().then((s) => {
      clearTimeout(timer);
      if (alive) setSlugs((cur) => s ?? cur ?? null);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  return slugs;
}
