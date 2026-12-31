import { TIER_NAMES, badgeText, type BadgeChip as Chip } from '@/lib/rankingBadges';

// 称号の札（2026-12-30 生徒の要望・ユーザー決定。決まり = lib/rankingBadges.ts）。
// 色は 白→銅→銀→金、月の一の人は記念の朱。位の色（縹・緋・黒）とは別の色にして、位と取り違えないようにする。
const TIER_STYLE: { background: string; color: string; borderColor: string }[] = [
  { background: '#ffffff', color: '#4a4a4a', borderColor: '#b9b9b9' },
  { background: 'linear-gradient(135deg, #e7b98c, #b87333)', color: '#3d2208', borderColor: '#9a5f28' },
  { background: 'linear-gradient(135deg, #f4f6f8, #a9b2bc)', color: '#27303a', borderColor: '#8a939d' },
  { background: 'linear-gradient(135deg, #fff1a8, #d4a514 55%, #f7dc6f)', color: '#4a3500', borderColor: '#b58800' },
  { background: '#b3372c', color: '#ffffff', borderColor: '#8e2a22' },
];

/** 形だけ。押すと説明が出る札は BadgeButton */
export default function BadgeChip({ badge, big = false, className = '' }: { badge: Chip; big?: boolean; className?: string }) {
  const s = TIER_STYLE[badge.tier] ?? TIER_STYLE[0];
  return (
    <span
      className={`inline-block align-middle whitespace-nowrap rounded-full border font-black leading-tight ${big ? 'px-3 py-1 text-[16px]' : 'px-1.5 py-px text-[9.5px]'} ${className}`}
      style={{ ...s, fontFamily: '"Noto Serif JP", serif' }}
      title={`${badgeText(badge)}（${TIER_NAMES[badge.tier] ?? ''}）`}
    >
      {badgeText(badge)}
    </span>
  );
}
