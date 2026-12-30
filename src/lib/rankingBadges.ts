// ランキングの称号（バッジ）の決まり（2026-12-30 生徒の要望「上位者に称号や報酬を」・ユーザー決定）。
// サーバー（api/ranking.ts）と画面（pages/RankingPage.tsx）の両方で使う。import なしの純関数だけを置く。
//
// 材料は、週間・月間の上位10人の記録（表 ranking_records）だけ。回数は減らず、学年が上がっても引き継ぐ。
//   一の人   … 週間1位の回数
//   時めく人 … 週間の上位10人に入った回数
//   名勝負   … 1位が MEISHOBU_MIN 問以上の週に、1位との差が MEISHOBU_GAP 以内だった回数（1位も含む。該当が1人だけの週は数えない）
//   千度     … 1週間の正解数の自己最高（100問で「百度」、1000問から「千度」「二千度」…「四千度」）
//   月の一の人 … 月間1位（「十二月の一の人」。色は上げず、記念として残す）
// 色は 白→銅→銀→金（tier 0〜3）。月の一の人だけ記念の色（tier 4）。

export type BadgeKind = 'ichi' | 'tokimeku' | 'meishobu' | 'chitabi' | 'tsuki';
export const BADGE_KINDS: readonly BadgeKind[] = ['tsuki', 'ichi', 'meishobu', 'chitabi', 'tokimeku'];

/** 名前の横に出す形 */
export type BadgeChip = { kind: BadgeKind; tier: number; n: number; label: string };
/** 本人に見せる形。next＝次の色まであといくつ（回・週・問。いちばん上なら null） */
export type Badge = BadgeChip & { next: number | null };

/** 色が上がる回数（白・銅・銀・金） */
export const BADGE_STEPS: Record<'ichi' | 'tokimeku' | 'meishobu', readonly [number, number, number, number]> = {
  ichi: [1, 3, 5, 10],
  tokimeku: [1, 5, 10, 20],
  meishobu: [1, 3, 5, 10],
};
/** 1週間の正解数の大台（白＝百度、銅・銀・金＝千度） */
export const CHITABI_STEPS: readonly [number, number, number, number] = [100, 1000, 2000, 4000];
/** 名勝負にする週：1位がこの数以上で、1位との差が1位の数のこの割合以内 */
export const MEISHOBU_MIN = 1500;
export const MEISHOBU_GAP = 0.03;
export const TIER_NAMES = ['白', '銅', '銀', '金', '記念'] as const;

export type RecordIn = { school: string; grade: number; period: string; start: string; userId: string; place: number; correct: number };

const periodKey = (r: { school: string; grade: number; start: string }) => `${r.school}|${r.grade}|${r.start}`;

/** 名勝負の週と、その人たち。'tie'＝1位が同じ数で並んだ（歌合の「持」） */
export function meishobuWeeks(rows: readonly RecordIn[]): Map<string, { kind: 'close' | 'tie'; userIds: string[] }> {
  const by = new Map<string, RecordIn[]>();
  for (const r of rows) {
    if (r.period !== 'week') continue;
    const k = periodKey(r);
    const list = by.get(k);
    if (list) list.push(r);
    else by.set(k, [r]);
  }
  const out = new Map<string, { kind: 'close' | 'tie'; userIds: string[] }>();
  for (const [k, list] of by) {
    const top = Math.max(...list.map((r) => r.correct));
    if (top < MEISHOBU_MIN) continue;
    const near = list.filter((r) => top - r.correct <= top * MEISHOBU_GAP);
    if (near.length < 2) continue;
    const tie = near.filter((r) => r.correct === top).length >= 2;
    out.set(k, { kind: tie ? 'tie' : 'close', userIds: near.map((r) => r.userId) });
  }
  return out;
}

function stepped(kind: 'ichi' | 'tokimeku' | 'meishobu', label: string, n: number): Badge | null {
  const steps = BADGE_STEPS[kind];
  if (n < steps[0]) return null;
  let tier = 0;
  while (tier < 3 && n >= steps[tier + 1]) tier++;
  return { kind, tier, n, label, next: tier < 3 ? steps[tier + 1] - n : null };
}

const KANSUJI = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
/** 1週間の正解数の千の位 → 1「千」、4「四千」。1万問からは「万」（万度＝よろづたび） */
export function senName(k: number): string {
  if (k >= 10) return '万';
  return `${k > 1 ? KANSUJI[k] : ''}千`;
}

/** "2026-12-01" → 「十二月」 */
export function tsukiName(start: string): string {
  return `${KANSUJI[Number(start.split('-')[1])] ?? ''}月`;
}

/** 人ごとの、持っている称号（BADGE_KINDS の順） */
export function badgesByUser(rows: readonly RecordIn[]): Map<string, Badge[]> {
  type Tally = { ichi: number; top: number; close: number; best: number; months: string[] };
  const tally = new Map<string, Tally>();
  const of = (id: string) => {
    let t = tally.get(id);
    if (!t) tally.set(id, (t = { ichi: 0, top: 0, close: 0, best: 0, months: [] }));
    return t;
  };
  for (const r of rows) {
    const t = of(r.userId);
    if (r.period === 'week') {
      t.top++;
      if (r.place === 1) t.ichi++;
      if (r.correct > t.best) t.best = r.correct;
    } else if (r.period === 'month' && r.place === 1) {
      t.months.push(r.start);
    }
  }
  for (const w of meishobuWeeks(rows).values()) for (const id of w.userIds) of(id).close++;

  const out = new Map<string, Badge[]>();
  for (const [id, t] of tally) {
    const list: Badge[] = [];
    if (t.months.length > 0) {
      const latest = [...t.months].sort().pop() as string;
      list.push({ kind: 'tsuki', tier: 4, n: t.months.length, label: `${tsukiName(latest)}の一の人`, next: null });
    }
    const ichi = stepped('ichi', '一の人', t.ichi);
    if (ichi) list.push(ichi);
    const close = stepped('meishobu', '名勝負', t.close);
    if (close) list.push(close);
    if (t.best >= CHITABI_STEPS[0]) {
      let tier = 0;
      while (tier < 3 && t.best >= CHITABI_STEPS[tier + 1]) tier++;
      list.push({
        kind: 'chitabi',
        tier,
        n: tier === 0 ? 1 : Math.floor(t.best / 1000),
        label: tier === 0 ? '百度' : `${senName(Math.floor(t.best / 1000))}度`,
        next: tier < 3 ? CHITABI_STEPS[tier + 1] - t.best : null,
      });
    }
    const top = stepped('tokimeku', '時めく人', t.top);
    if (top) list.push(top);
    if (list.length > 0) out.set(id, list);
  }
  return out;
}

/** 選べる値か（null＝おまかせ、'none'＝付けない） */
export function isBadgeChoice(v: unknown): v is BadgeKind | 'none' | null {
  return v === null || v === 'none' || (typeof v === 'string' && (BADGE_KINDS as readonly string[]).includes(v));
}

/** 名前の横に出す1つ。選んだものを持っていればそれ、無ければ色のいちばん上のもの（同じ色なら BADGE_KINDS の順） */
export function shownBadge(badges: readonly Badge[] | undefined, choice: string | null | undefined): BadgeChip | null {
  if (!badges || badges.length === 0 || choice === 'none') return null;
  const picked = badges.find((b) => b.kind === choice) ?? [...badges].sort((a, b) => b.tier - a.tier)[0];
  return { kind: picked.kind, tier: picked.tier, n: picked.n, label: picked.label };
}

/** 「一の人 ×5」（1回のときは数を添えない。百度・千度は名前に数が入っているので添えない） */
export function badgeText(b: BadgeChip): string {
  return b.n >= 2 && b.kind !== 'chitabi' ? `${b.label} ×${b.n}` : b.label;
}

/** 次の色までの一言（いちばん上・記念は空） */
export function nextText(b: Badge): string {
  if (b.next === null) return '';
  const unit = b.kind === 'chitabi' ? `1週間であと${b.next}問` : `あと${b.next}回`;
  return `${unit}で${TIER_NAMES[b.tier + 1]}`;
}

/** 1週間の正解数の最高（同じ数なら先に出した人）。ids＝数える人 */
export function bestWeek(rows: readonly RecordIn[], ids: ReadonlySet<string>): RecordIn | null {
  let best: RecordIn | null = null;
  for (const r of rows) {
    if (r.period !== 'week' || !ids.has(r.userId)) continue;
    if (!best || r.correct > best.correct || (r.correct === best.correct && r.start < best.start)) best = r;
  }
  return best;
}
