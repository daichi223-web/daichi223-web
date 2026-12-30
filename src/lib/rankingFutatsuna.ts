// ランキングの二つ名（2026-12-30 ユーザー指示「スプラトゥーンのように組み合わせられるといい」・言葉の一覧はユーザー承認）。
// 「前の言葉＋後ろの言葉」を集めて、自分で組み合わせる（例：ゆゆしき歌詠み）。称号（rankingBadges.ts）とは別に、名前の下に小さく出す。
// サーバー（api/ranking.ts）と画面（pages/RankingPage.tsx）の両方で使う。import は型だけ。
//
//   前の言葉 … 称号でもらう（その称号の、その色以上を持っている人）。はじめの3つは全員
//   後ろの言葉 … 位でもらう（その段以上の人）。はじめの3つは全員
// 官職の名（博士・文章生など）は、位階の官職と取り違えるので入れない。id は選んだ控えの鍵なので変えない。
import type { BadgeKind } from './rankingBadges';

/** badge＝もらえる称号と色（tier 以上）。無ければ全員 */
export type MaeWord = { id: string; text: string; imi: string; badge?: { kind: BadgeKind; tier: number } };
/** stageN＝もらえる段（この段以上） */
export type AtoWord = { id: string; text: string; imi: string; stageN: number };

export const MAE_WORDS: readonly MaeWord[] = [
  { id: 'wokashiki', text: 'をかしき', imi: '趣がある・おもしろい' },
  { id: 'yukashiki', text: 'ゆかしき', imi: '見たい・知りたい・心ひかれる' },
  { id: 'tsurezurenaru', text: 'つれづれなる', imi: 'することがなく退屈な' },
  { id: 'tokimeku', text: '時めく', imi: '時流に乗って栄える・寵愛を受ける', badge: { kind: 'ichi', tier: 0 } },
  { id: 'kashikoki', text: 'かしこき', imi: 'すばらしい・おそれ多い', badge: { kind: 'ichi', tier: 1 } },
  { id: 'arigataki', text: 'ありがたき', imi: 'めったにない（ほど立派な）', badge: { kind: 'ichi', tier: 2 } },
  { id: 'hikaru', text: '光る', imi: '光り輝くように美しい（「光る君」は光源氏のこと）', badge: { kind: 'ichi', tier: 3 } },
  { id: 'imamekashiki', text: 'いまめかしき', imi: '現代風な・華やかな', badge: { kind: 'tokimeku', tier: 0 } },
  { id: 'medetaki', text: 'めでたき', imi: 'すばらしい・立派な', badge: { kind: 'tokimeku', tier: 1 } },
  { id: 'yamugotonaki', text: 'やむごとなき', imi: '高貴な・この上ない', badge: { kind: 'tokimeku', tier: 2 } },
  { id: 'aramahoshiki', text: 'あらまほしき', imi: '理想的な', badge: { kind: 'tokimeku', tier: 3 } },
  { id: 'nonoshiru', text: 'ののしる', imi: '大騒ぎする・評判になる（悪口を言う、ではない）', badge: { kind: 'meishobu', tier: 0 } },
  { id: 'nengoronaru', text: 'ねんごろなる', imi: '熱心な・親しい', badge: { kind: 'meishobu', tier: 1 } },
  { id: 'yuyushiki', text: 'ゆゆしき', imi: 'はなはだしい・すばらしい（「不吉な」の意味もある）', badge: { kind: 'meishobu', tier: 2 } },
  { id: 'mameyakanaru', text: 'まめやかなる', imi: 'まじめな・本格的な', badge: { kind: 'chitabi', tier: 0 } },
  { id: 'sechinaru', text: 'せちなる', imi: 'ひたすらな・切実な', badge: { kind: 'chitabi', tier: 1 } },
  { id: 'imijiki', text: 'いみじき', imi: '並々でない・とてもすばらしい', badge: { kind: 'chitabi', tier: 2 } },
  { id: 'warinaki', text: 'わりなき', imi: '並々でない（もとは「道理に合わない」）', badge: { kind: 'chitabi', tier: 3 } },
  { id: 'kumanaki', text: 'くまなき', imi: '行き届かないところがない・曇りがない', badge: { kind: 'tsuki', tier: 0 } },
];

export const ATO_WORDS: readonly AtoWord[] = [
  { id: 'hito', text: '人', imi: '人', stageN: 1 },
  { id: 'wakaudo', text: '若人', imi: '若い人（わかうど）', stageN: 1 },
  { id: 'tabibito', text: '旅人', imi: '旅をする人', stageN: 1 },
  { id: 'tomo', text: '友', imi: '友だち', stageN: 3 },
  { id: 'utayomi', text: '歌詠み', imi: '和歌を詠む人・歌人', stageN: 3 },
  { id: 'satobito', text: '里人', imi: '里に住む人（宮仕えをしていない人、の意味もある）', stageN: 3 },
  { id: 'sukimono', text: 'すき者', imi: '風流を好む人', stageN: 8 },
  { id: 'tekaki', text: '手書き', imi: '字の上手な人', stageN: 8 },
  { id: 'monoshiri', text: '物知り', imi: '物事をよく知っている人', stageN: 8 },
  { id: 'jozu', text: '上手', imi: '名人（じやうず）', stageN: 16 },
  { id: 'miyakobito', text: '都人', imi: '都の人', stageN: 16 },
  { id: 'kimi', text: '君', imi: '貴人を敬っていう言葉', stageN: 21 },
];

type Owned = readonly { kind: string; tier: number }[] | undefined;

export function ownsMae(w: MaeWord, badges: Owned): boolean {
  const need = w.badge;
  return !need || (badges ?? []).some((b) => b.kind === need.kind && b.tier >= need.tier);
}
export function ownsAto(w: AtoWord, stageN: number): boolean {
  return stageN >= w.stageN;
}

export type FutatsunaChoice = { mae: string; ato: string };

/** 控えの形（"前の id|後ろの id"）。知らない id は null */
export function parseFutatsuna(saved: unknown): FutatsunaChoice | null {
  if (typeof saved !== 'string') return null;
  const [mae, ato, rest] = saved.split('|');
  if (rest !== undefined || !MAE_WORDS.some((w) => w.id === mae) || !ATO_WORDS.some((w) => w.id === ato)) return null;
  return { mae, ato };
}
export const saveFutatsuna = (c: FutatsunaChoice): string => `${c.mae}|${c.ato}`;

/** 入力の検査（null＝外す）。持っているかは見ない */
export function checkFutatsuna(raw: unknown): { ok: true; value: FutatsunaChoice | null } | { ok: false } {
  if (raw === null) return { ok: true, value: null };
  const o = raw && typeof raw === 'object' ? (raw as { mae?: unknown; ato?: unknown }) : {};
  const c = typeof o.mae === 'string' && typeof o.ato === 'string' ? parseFutatsuna(`${o.mae}|${o.ato}`) : null;
  return c ? { ok: true, value: c } : { ok: false };
}

/** 名前の下に出す二つ名。選んでいない・どちらかの言葉を持っていないときは null */
export function futatsunaText(c: FutatsunaChoice | null, badges: Owned, stageN: number): string | null {
  if (!c) return null;
  const mae = MAE_WORDS.find((w) => w.id === c.mae);
  const ato = ATO_WORDS.find((w) => w.id === c.ato);
  if (!mae || !ato || !ownsMae(mae, badges) || !ownsAto(ato, stageN)) return null;
  return `${mae.text}${ato.text}`;
}

/** 前の言葉のもらい方（設定の、まだ持っていない言葉の説明） */
const BADGE_LABEL: Record<BadgeKind, string> = { ichi: '一の人', tokimeku: '時めく人', meishobu: '名勝負', chitabi: '千度', tsuki: '月の一の人' };
const TIER = ['', '銅の', '銀の', '金の'];
export function maeHow(w: MaeWord): string {
  if (!w.badge) return 'はじめから';
  if (w.badge.kind === 'chitabi' && w.badge.tier === 0) return '称号「百度」か「千度」';
  return `${TIER[w.badge.tier] ?? ''}称号「${BADGE_LABEL[w.badge.kind]}」`;
}
