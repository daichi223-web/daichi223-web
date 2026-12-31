// ランキングの称号（バッジ）の決まり（2026-12-30 生徒の要望「上位者に称号や報酬を」・ユーザー決定）。
// サーバー（api/ranking.ts）と画面（pages/RankingPage.tsx）の両方で使う。import なしの純関数だけを置く。
//
// 材料は、週間・月間の上位10人の記録（表 ranking_records）だけ。回数は減らず、学年が上がっても引き継ぐ。
//   一の人   … 週間1位の回数
//   時めく人 … 週間の上位10人に入った回数
//   名勝負   … 1位が MEISHOBU_MIN 問以上の週に、1位との差が MEISHOBU_GAP 以内だった回数（1位も含む。該当が1人だけの週は数えない）
//   千度     … 1週間に SENDO 問以上正解した週の回数。まだ無い人は「百度」（HYAKUDO 問以上の週の回数。色は白のまま）
//   月の一の人 … 月間1位（「十二月の一の人」。色は上げず、記念として残す）
// 色は 白→銅→銀→金（tier 0〜3）。月の一の人だけ記念の色（tier 4）。

export type BadgeKind = 'ichi' | 'tokimeku' | 'meishobu' | 'chitabi' | 'tsuki';
export const BADGE_KINDS: readonly BadgeKind[] = ['tsuki', 'ichi', 'meishobu', 'chitabi', 'tokimeku'];

/** 名前の横に出す形 */
export type BadgeChip = { kind: BadgeKind; tier: number; n: number; label: string };
/** 本人に見せる形。next＝次の色まであといくつ（回・週・問。いちばん上なら null） */
export type Badge = BadgeChip & { next: number | null };

/** 色が上がる回数（白・銅・銀・金） */
export const BADGE_STEPS: Record<'ichi' | 'tokimeku' | 'meishobu' | 'chitabi', readonly [number, number, number, number]> = {
  ichi: [1, 3, 5, 10],
  tokimeku: [1, 5, 10, 20],
  meishobu: [1, 3, 5, 10],
  chitabi: [1, 3, 5, 10],
};
/** 千度・百度に数える、1週間の正解数 */
export const SENDO = 1000;
export const HYAKUDO = 100;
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

function stepped(kind: 'ichi' | 'tokimeku' | 'meishobu' | 'chitabi', label: string, n: number): Badge | null {
  const steps = BADGE_STEPS[kind];
  if (n < steps[0]) return null;
  let tier = 0;
  while (tier < 3 && n >= steps[tier + 1]) tier++;
  return { kind, tier, n, label, next: tier < 3 ? steps[tier + 1] - n : null };
}

const KANSUJI = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
/** "2026-12-01" → 「十二月」 */
export function tsukiName(start: string): string {
  return `${KANSUJI[Number(start.split('-')[1])] ?? ''}月`;
}

/** 人ごとの、持っている称号（BADGE_KINDS の順） */
export function badgesByUser(rows: readonly RecordIn[]): Map<string, Badge[]> {
  type Tally = { ichi: number; top: number; close: number; sen: number; hyaku: number; months: string[] };
  const tally = new Map<string, Tally>();
  const of = (id: string) => {
    let t = tally.get(id);
    if (!t) tally.set(id, (t = { ichi: 0, top: 0, close: 0, sen: 0, hyaku: 0, months: [] }));
    return t;
  };
  for (const r of rows) {
    const t = of(r.userId);
    if (r.period === 'week') {
      t.top++;
      if (r.place === 1) t.ichi++;
      if (r.correct >= SENDO) t.sen++;
      if (r.correct >= HYAKUDO) t.hyaku++;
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
    const sen = stepped('chitabi', '千度', t.sen);
    if (sen) list.push(sen);
    else if (t.hyaku > 0) list.push({ kind: 'chitabi', tier: 0, n: t.hyaku, label: '百度', next: null });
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

/** 「一の人 ×5」（1回のときは数を添えない） */
export function badgeText(b: BadgeChip): string {
  return b.n >= 2 ? `${b.label} ×${b.n}` : b.label;
}

/** 次の色までの一言（いちばん上・記念は空） */
export function nextText(b: Badge): string {
  if (b.next === null) return '';
  return `あと${b.next}回で${TIER_NAMES[b.tier + 1]}`;
}

// ---- 札を押したときの説明（2026-12-31 ユーザー指示「バッジをタップすると、どうやってもらったバッジか分かるように」） ----

const GAP_TEXT = `${Math.round(MEISHOBU_GAP * 100)}%`;
/** もらい方。設定の「称号のもらい方」と、札の説明で同じ文を使う。数えるのは上位10人の記録だけなので、千度・百度にもその条件が付く */
export const BADGE_HOW = {
  ichi: '週間の正解数で1位になると、もらえます。',
  tokimeku: '週間の正解数で上位10人に入ると、もらえます。',
  meishobu: `1位が${MEISHOBU_MIN}問以上の週に、1位との差が${GAP_TEXT}以内なら、もらえます。差が${GAP_TEXT}以内の人がいれば、1位の人ももらえます。`,
  sendo: `上位10人に入った週に、${SENDO}問以上正解していると、もらえます。`,
  hyakudo: `上位10人に入った週に、${HYAKUDO}問以上正解していると、もらえます。${SENDO}問以上の週があると、「千度」に変わります。`,
  tsuki: '月間の正解数で1位になると、もらえます。',
} as const;

/**
 * 読みと、古文での意味。一の人＝『大鏡』の教材の解説（public/reading/e1e23236de.json）、時めく＝rankingFutatsuna.ts、千度＝『竹取物語』の教材（cd8147e868）。
 * 千度＝ちたび、百度＝ももたび：デジタル大辞泉・精選版 日本国語大辞典（どちらにも「度数の多いこと」の意味がある）
 */
export const BADGE_WORD: Record<keyof typeof BADGE_HOW, { yomi: string; imi: string }> = {
  ichi: { yomi: 'いちのひと', imi: '古文の「一の人」は、摂政・関白のことです。' },
  tokimeku: { yomi: 'ときめくひと', imi: '古文の「時めく」は、時流に乗って栄える、寵愛を受ける、という意味です。' },
  meishobu: { yomi: 'めいしょうぶ', imi: '' },
  sendo: { yomi: 'ちたび', imi: '「千度」は、千回のことです。回数がとても多いことも表します。「千」は「ち」と読みます。' },
  hyakudo: { yomi: 'ももたび', imi: '「百度」は、百回のことです。回数がとても多いことも表します。「百」は「もも」と読みます。' },
  tsuki: { yomi: 'つきのいちのひと', imi: '古文の「一の人」は、摂政・関白のことです。' },
};

const TSUKI_YOMI = ['', 'いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ', 'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];
/** 札に出ている字の読み。月の一の人は、月の名が付く（「十二月の一の人」） */
function yomiOf(b: BadgeChip, k: keyof typeof BADGE_HOW): string {
  const m = k === 'tsuki' ? KANSUJI.indexOf(b.label.split('月')[0]) : 0;
  return m > 0 ? `${TSUKI_YOMI[m]}のいちのひと` : BADGE_WORD[k].yomi;
}

const howKey = (b: BadgeChip): keyof typeof BADGE_HOW => (b.kind !== 'chitabi' ? b.kind : b.label === '百度' ? 'hyakudo' : 'sendo');

/** steps＝色が上がる回数（白・銅・銀・金）。色が上がらない札（百度・月の一の人）は null */
export type BadgeStory = { yomi: string; imi: string; how: string; count: string; steps: readonly number[] | null; next: string; unit: '週' | '月' };

/** 札の説明。ほかの人の札でも、名前の横に出ている形（BadgeChip）だけで作れる */
export function badgeStory(b: BadgeChip): BadgeStory {
  const k = howKey(b);
  const count = {
    ichi: `1位になった週が${b.n}回`,
    tokimeku: `上位10人に入った週が${b.n}回`,
    meishobu: `名勝負になった週が${b.n}回`,
    sendo: `${SENDO}問以上正解した週が${b.n}回`,
    hyakudo: `${HYAKUDO}問以上正解した週が${b.n}回`,
    tsuki: `月間1位になった月が${b.n}回`,
  }[k];
  const steps = k === 'tsuki' || k === 'hyakudo' ? null : BADGE_STEPS[b.kind as keyof typeof BADGE_STEPS];
  const next = steps && b.tier < 3 ? `あと${steps[b.tier + 1] - b.n}回で${TIER_NAMES[b.tier + 1]}` : '';
  return { yomi: yomiOf(b, k), imi: BADGE_WORD[k].imi, how: BADGE_HOW[k], count, steps, next, unit: k === 'tsuki' ? '月' : '週' };
}

type MinePeriod = { start: string; rows: readonly { place: number; correct: number; mine: boolean }[]; close?: 'close' | 'tie' };
/** 自分の記録のうち、その札に数えた週（月の一の人は月）。新しい順。板の返事の記録は新しい方だけなので、札の回数より少ないことがある */
export function badgePeriods(b: BadgeChip, records: { week: readonly MinePeriod[]; month: readonly MinePeriod[] }): { start: string; place: number; correct: number }[] {
  const k = howKey(b);
  return (k === 'tsuki' ? records.month : records.week).flatMap((p) => {
    const me = p.rows.find((r) => r.mine);
    if (!me) return [];
    const top = Math.max(...p.rows.map((r) => r.correct));
    const hit = {
      ichi: me.place === 1,
      tokimeku: true,
      meishobu: !!p.close && top - me.correct <= top * MEISHOBU_GAP,
      sendo: me.correct >= SENDO,
      hyakudo: me.correct >= HYAKUDO,
      tsuki: me.place === 1,
    }[k];
    return hit ? [{ start: p.start, place: me.place, correct: me.correct }] : [];
  });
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
