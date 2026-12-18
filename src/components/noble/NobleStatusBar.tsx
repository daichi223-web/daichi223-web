import { useEffect } from 'react';
import { SHUGYO_GROUP_LABEL, SHUGYO_STEPS, shugyoProgress, useGyo, useShukke } from '@/lib/shugyo';
import { Link } from 'react-router-dom';
import {
  effectiveStage,
  nextStage,
  portraitForStage,
  rankFullName,
  TIER_TONE,
} from '@/lib/nobleData';
import { recordPromotion } from '@/lib/promotionHistory';
import { maybeSyncRankingProgress } from '@/lib/ranking';
import { usePortraitTone } from '@/lib/portraitTone';
import { useStageFace } from '@/lib/stageFace';
import { useSugata } from '@/lib/sugata';
import { PostName } from './KanshokuPicker';

// ホーム/学習履歴の最上部に置く統合ステータスバー。
// 1段 ~90px で 「肖像サムネ + 位階 + 次の昇進バー + 3 KPI」を集約。
// ホームでは /stats へのリンク、StatsPage では非リンク (既に詳細画面)。

type Props = {
  // 位階の点数 (330 語の★の合計。fieldMastery の rankScore)
  score: number;
  streak: number;
  totalAnswered: number;
  masterCount: number;
  // true なら全体がタップで /stats へ。false なら静的表示。
  linkToStats?: boolean;
  // 肖像をタップしたとき（学習履歴ではテーマ画面を開く。2026-11-02）
  onPortraitClick?: () => void;
};

export default function NobleStatusBar({
  score,
  streak,
  totalAnswered,
  masterCount,
  linkToStats = true,
  onPortraitClick,
}: Props) {
  const stage = effectiveStage(score);
  const [portraitTone] = usePortraitTone();
  const [sugata] = useSugata();
  const face = useStageFace()(stage);
  const next = nextStage(score, stage.n);
  const portrait = portraitForStage(stage.n, portraitTone, sugata, face.post);
  const tone = TIER_TONE[stage.era];
  const progress = next ? next.progress : 100;
  // 出家している（ランキングで出家した）なら、位階の代わりに修行の段を出す（2026-12-09 ユーザー指示）
  const shukke = useShukke();
  const gyo = useGyo(score);
  const shugyo = shukke ? shugyoProgress(score, gyo) : null;

  useEffect(() => {
    recordPromotion(stage.n);
  }, [stage.n]);

  // 位階の点数をランキングへ送る（登録した生徒は自動で参加。lib/ranking.ts）
  useEffect(() => {
    maybeSyncRankingProgress(score);
    // 姿を替えたときは官職の名が変わるので、点数が同じでも送る
  }, [score, sugata]);

  const Inner = (
    <div
      className="flex items-stretch gap-3 px-3 py-2.5 bg-rw-paper border border-rw-rule rounded-2xl"
    >
      {/* 肖像サムネ (固定 56x76) */}
      <div
        className={`shrink-0 relative overflow-hidden rounded-lg${onPortraitClick ? ' cursor-pointer' : ''}`}
        role={onPortraitClick ? 'button' : undefined}
        tabIndex={onPortraitClick ? 0 : undefined}
        aria-label={onPortraitClick ? '肖像の雰囲気・答え合わせの先生・背景を変える' : undefined}
        title={onPortraitClick ? 'タップで見た目を変える' : undefined}
        onClick={onPortraitClick}
        onKeyDown={onPortraitClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPortraitClick(); } } : undefined}
        style={{
          width: 56,
          height: 76,
          background: '#f6efe0',
          border: '1px solid rgba(60,40,20,0.2)',
        }}
      >
        {shugyo ? (
          <span
            className="absolute inset-0 flex items-center justify-center text-[28px] font-black"
            style={{ color: '#5b4a35', fontFamily: '"Noto Serif JP", serif' }}
            aria-label="修行中の僧"
          >
            僧
          </span>
        ) : (
        <img
          src={portrait.thumb}
          decoding="async"
          alt={face.portraitLabel}
          draggable={false}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: `${portrait.focusX}% ${portrait.focusY}%`,
            pointerEvents: 'none',
          }}
        />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 80% 95% at 50% 55%, transparent 60%, ${portrait.palette[2]}40 100%)`,
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* 中央: 位階 + 次の昇進バー */}
      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span
              className="text-[9px] font-black tracking-wider"
              style={{ color: tone.fg }}
            >
              {shugyo ? '出家・修行中' : face.era}
            </span>
            <span className="text-[9px] font-mono text-rw-ink-soft">
              {shugyo ? `${shugyo.step.n}/${SHUGYO_STEPS.length}` : `第${stage.n}階`}
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span
              className="text-base font-black leading-none truncate"
              style={{ color: tone.fg, fontFamily: '"Noto Serif JP", serif' }}
            >
              {shugyo ? shugyo.step.name : rankFullName(stage.rank)}
            </span>
            <span className="text-[10px] text-rw-ink-soft truncate">
              {shugyo ? SHUGYO_GROUP_LABEL[shugyo.step.group] : <PostName stage={stage} />}
            </span>
          </div>
        </div>

        {/* 次の昇進プログレス（出家中は修行の次の段） */}
        {shugyo ? (
          shugyo.next ? (
            <div className="mt-1">
              <div className="flex items-center gap-1.5 text-[9px] mb-0.5">
                <span className="text-rw-ink-soft">次</span>
                <span className="font-bold text-rw-ink truncate flex-1">{shugyo.next.name}</span>
                <span className="font-black shrink-0" style={{ color: tone.accent }}>
                  {shugyo.gyoText ?? `あと${shugyo.need}点`}
                </span>
              </div>
              <div className="h-1 rounded-full" style={{ background: 'var(--rw-rule)' }}>
                <div className="h-full rounded-full transition-all" style={{ width: `${shugyo.pct}%`, background: tone.accent }} />
              </div>
            </div>
          ) : (
            <div className="mt-1 text-[10px] font-black" style={{ color: tone.accent }}>🪷 修行の道をきわめた</div>
          )
        ) : next ? (
          <div className="mt-1">
            <div className="flex items-center gap-1.5 text-[9px] mb-0.5">
              <span className="text-rw-ink-soft">次</span>
              <span className="font-bold text-rw-ink truncate flex-1">
                {next.stage.milestone && <span style={{ color: tone.accent }}>★</span>}
                {rankFullName(next.stage.rank)}
              </span>
              <span
                className="font-mono font-black shrink-0"
                style={{ color: tone.accent }}
              >
                あと{next.need}点
              </span>
            </div>
            <div className="h-1 rounded-full" style={{ background: 'var(--rw-rule)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${progress}%`, background: tone.accent }}
              />
            </div>
          </div>
        ) : (
          <div className="text-[10px] font-bold mt-1" style={{ color: tone.accent }}>
            👑 極位達成
          </div>
        )}
      </div>

      {/* 右: 3 KPI 縦並び */}
      <div className="shrink-0 flex flex-col justify-between text-right py-0.5 leading-none">
        <KPI label="連続" value={streak} suffix="日" emoji="🔥" />
        <KPI label="回答" value={totalAnswered} suffix="回" />
        <KPI label="master" value={masterCount} suffix="語" emoji="👑" />
      </div>
    </div>
  );

  if (linkToStats) {
    return (
      <Link
        to="/stats"
        className="block mb-4 no-underline text-rw-ink hover:opacity-95 transition-opacity"
        style={{ textDecoration: 'none' }}
      >
        {Inner}
      </Link>
    );
  }
  return <div className="mb-4">{Inner}</div>;
}

function KPI({
  label,
  value,
  suffix,
  emoji,
}: {
  label: string;
  value: number;
  suffix: string;
  emoji?: string;
}) {
  return (
    <div className="flex items-baseline gap-1 justify-end">
      {emoji && <span className="text-[10px]">{emoji}</span>}
      <span className="text-xs font-black text-rw-ink">
        {value.toLocaleString()}
        <span className="text-[8px] font-bold text-rw-ink-soft ml-0.5">{suffix}</span>
      </span>
      <span className="text-[8px] text-rw-ink-soft sr-only">{label}</span>
    </div>
  );
}
