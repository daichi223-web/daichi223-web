import { useEffect, useState } from 'react';
import { fetchJsonAsset } from './fetchJson';
import type { TeacherTone } from './teacherToneData';

/**
 * 先生ごとの段の台詞（public/teacher-tones/<id>.json）を、使う先生の分だけ読み込んで覚える（全員ぶんは約1.5MB）。
 * 読み込めるまで・読み込めないとき（通信が切れた等）は、今までの台詞で出し、1分たってからの次の機会に取り直す。
 * import() にしない：取り損ねると vite:preloadError（main.tsx）がページを読み直し、解きかけの問題が消えるため。
 */
const RETRY_MS = 60_000;
const loaded = new Map<string, TeacherTone>();
/** 取れなかった時刻 */
const failed = new Map<string, number>();
const pending = new Map<string, Promise<void>>();

/** 読み込んである段の台詞。まだなら undefined（読み込みは始める） */
export function toneLinesOf(teacher: string): TeacherTone | undefined {
  const t = loaded.get(teacher);
  if (!t) void loadTone(teacher);
  return t;
}

export function loadTone(teacher: string): Promise<void> {
  if (loaded.has(teacher) || Date.now() - (failed.get(teacher) ?? -Infinity) < RETRY_MS) return Promise.resolve();
  const running = pending.get(teacher);
  if (running) return running;
  const p = fetchJsonAsset<TeacherTone>(`/teacher-tones/${teacher}.json`).then((r) => {
    if (r.ok && r.data?.stages && r.data.up) loaded.set(teacher, r.data);
    else failed.set(teacher, Date.now());
    pending.delete(teacher);
  });
  pending.set(teacher, p);
  return p;
}

const settled = (teacher: string) => loaded.has(teacher) || failed.has(teacher);

/** 段の台詞の用意が済んだか（読み込めなかったときも true）。台詞を出す画面で呼ぶと、その先生の分を読み込む */
export function useToneReady(teacher: string): boolean {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (loaded.has(teacher)) return;
    let alive = true;
    void loadTone(teacher).then(() => {
      if (alive) redraw((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [teacher]);
  return settled(teacher);
}
