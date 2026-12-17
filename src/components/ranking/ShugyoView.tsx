import { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SUMI, nextShugyo, readGyoFor, shugyoStepOf, useGyo } from '@/lib/shugyo';
import { emptyGyo, startGyo, writeGyo, type GyoKind, type GyoState } from '@/lib/gyo';
import { readIdleDays } from '@/lib/shugyoLife';
import { maybeSyncShugyo } from '@/lib/ranking';
import { NextStepCard, NowCard, ShugyoMountain } from './ShugyoParts';
import { ReturnButton } from './ShukkeButtons';

// わが寺の絵は都の地図の部品を読むので、あとから読み込む
const TeraPicture = lazy(() => import('./TeraPicture'));

/** 先生の見本のはじめ：点数の段の1つ下にいて、次の修行を選ぶところ */
const previewGyo = (score: number): GyoState => ({
  ...emptyGyo(),
  done: Array.from({ length: Math.max(0, shugyoStepOf(score).n - 2) }, () => ({ k: 'mae' as const, at: '' })),
});

/**
 * 修行の道（出家した人の画面。RankingPage から遅延ロード）。
 * 並び＝いまの段と師の言葉 → 次の段に上がるには（点数と修行）→ 山道 → わが寺 → 還俗と説明（2026-12-17 ユーザー指示「総合的に見て整頓して」）。
 * reload が無いときは先生の見本：先生の点数で出し、選んだ修行は端末にもサーバーにも残さない
 */
export default function ShugyoView({ score, reload }: { score: number; reload?: () => Promise<void> }) {
  const mine = useGyo(score);
  const [sample, setSample] = useState(() => previewGyo(score));
  const [idle, setIdle] = useState<number | null>(() => (reload ? readIdleDays() : 0));
  const gyo = reload ? mine : sample;
  const cur = shugyoStepOf(score, gyo.done.length);
  const start = (k: GyoKind) => {
    if (reload) writeGyo(startGyo(readGyoFor(score), k));
    else setSample((g) => startGyo(g, k));
  };
  useEffect(() => {
    if (reload) void maybeSyncShugyo();
  }, [reload, gyo]);

  return (
    <section aria-label="修行の道" className="mb-4">
      {!reload && <SampleBar idle={idle} onIdle={setIdle} />}
      <NowCard cur={cur} idle={idle} />
      <NextStepCard cur={cur} next={nextShugyo(score, gyo.done.length)} score={score} gyo={gyo} onStart={start} />
      <ShugyoMountain cur={cur} score={score} done={gyo.done.length} />
      <Suspense fallback={null}>
        <TeraPicture stepN={cur.n} />
      </Suspense>
      {reload && <ReturnButton reload={reload} />}
      <details className="mt-3 px-1 text-[11.5px] leading-relaxed text-rw-ink-soft">
        <summary className="min-h-[32px] cursor-pointer font-bold">修行の道について</summary>
        <p>
          みんなの頑張りには並びません。週間・月間の記録に入ったときは、名前の代わりに「出家した人」と出ます。ホームの位階も修行の段になります。還俗すると、同じ点数の位階でみんなの頑張りに戻ります。また出家したときは、修行の続きから始まります。
        </p>
        <p className="mt-1.5">
          段は、平安時代の僧の位（伝灯の位）、寺の役（三綱）、僧を取りまとめた僧綱（律師・僧都・僧正）、寺の長をもとにしています。本当は位と役目は別のものですが、ここでは一本の道に並べています。
        </p>
      </details>
    </section>
  );
}

/** 先生の見本の帯：師の言葉は休んだ日数で変わるので、日数を選んで見られる */
function SampleBar({ idle, onIdle }: { idle: number | null; onIdle: (d: number) => void }) {
  return (
    <div className="mb-3 rounded-xl border border-dashed border-rw-rule px-3 py-2.5 text-[12px] leading-relaxed" data-testid="shugyo-sample">
      <p>先生の点数で出した見本です。選んだ修行は残りません。</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1" role="group" aria-label="休んだ日数">
        <span className="font-bold text-rw-ink-soft">休んだ日数</span>
        {[0, 1, 3, 5, 8].map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={idle === d}
            onClick={() => onIdle(d)}
            className="min-h-[32px] rounded-full border px-2.5 text-[11.5px] font-black"
            style={idle === d ? { background: SUMI, color: '#fff', borderColor: SUMI } : { borderColor: 'var(--rw-rule)' }}
          >
            {d === 0 ? '今日やった' : `${d}日`}
          </button>
        ))}
      </div>
      <p className="mt-1.5">
        だれがどんな修行をしているかは、
        <Link to="/teacher" className="font-bold underline underline-offset-2">
          教員管理画面
        </Link>
        の「みんなの頑張り」→「出家」に出ます。
      </p>
    </div>
  );
}
