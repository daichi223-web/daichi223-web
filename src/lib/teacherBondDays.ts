/**
 * これまでの学習の記録（learning_events の answer）から、先生ごとの日数を出す純関数（2026-12-15 ユーザー指示
 * 「前から使っている端末も、やった分にあわせて」）。API（api/ranking.ts の bond）と端末（teacherBond.ts）が使う。
 * 数え方は端末と同じ＝1日（JST）に同じ先生と10問以上で1日。先生の印の無い回答（文法・先生ができる前）は、
 * その日いちばん多く答えた先生、それも無ければ fallback（いま選んでいる先生）の分にする。
 */
export const DAILY_MIN = 10;

/** at＝答えた時刻（ISO）、teacher＝そのときの先生 */
export type AnswerRow = { at: string; teacher: string | null };
/** d＝きのうまでの日数／today＝今日の問題数／total＝問題数の合計 */
export type PastBond = { d: number; today: number; total: number };

const jstDay = (ms: number): string => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);

export function pastBondsOf(rows: readonly AnswerRow[], fallback: string, nowMs: number): Record<string, PastBond> {
  const days = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const ms = Date.parse(r.at);
    if (Number.isNaN(ms)) continue;
    const day = jstDay(ms);
    const m = days.get(day) ?? new Map<string, number>();
    m.set(r.teacher ?? '', (m.get(r.teacher ?? '') ?? 0) + 1);
    days.set(day, m);
  }
  const today = jstDay(nowMs);
  const out: Record<string, PastBond> = {};
  for (const [day, m] of days) {
    const none = m.get('') ?? 0;
    m.delete('');
    if (none > 0) {
      const top = [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback;
      m.set(top, (m.get(top) ?? 0) + none);
    }
    for (const [id, n] of m) {
      const b = (out[id] ??= { d: 0, today: 0, total: 0 });
      b.total += n;
      if (day === today) b.today = n;
      else if (n >= DAILY_MIN) b.d += 1;
    }
  }
  return out;
}
