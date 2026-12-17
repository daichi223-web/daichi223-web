import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { KYOTO_STAGES } from '@/lib/kyoto';
import { drawSite } from '@/lib/miyako/scene';
import { SITES } from '@/lib/miyako/world';
import { TERAS, TIER_NAME, headTitle, placeText, readTeras, teraTierOf } from '@/lib/miyako/tera';
import { SUMI } from '@/lib/shugyo';

// 修行の道の「わが寺」：都の地図と同じ絵で住んでいる寺を描く（地図の部品を読むので ShugyoView から遅延ロード）。
const SERIF = { fontFamily: '"Noto Serif JP", "Yu Mincho", serif' };

export default function TeraPicture({ stepN }: { stepN: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const chosen = readTeras();
  const tera = (['平安京', '平城京'] as const).map((c) => TERAS.find((t) => t.capital === c && t.name === chosen[c])).find(Boolean);
  const site = tera ? SITES.find((s) => s.cap === tera.capital && s.name === tera.name) : undefined;
  const tier = tera ? teraTierOf(stepN, tera.big) : 0;
  useEffect(() => {
    if (!cv.current || !tera || !site) return;
    const built = KYOTO_STAGES.findIndex((s) => s.id === tera.stage) + 1;
    drawSite(cv.current, { capital: tera.capital, built, wood: 0, men: 0, stock: 0, home: null, tera: { name: tera.name, tier } }, site);
  }, [tera, site, tier]);
  return (
    <section className="mt-3 rounded-2xl border border-rw-rule bg-rw-paper overflow-hidden" style={{ borderTop: `3px solid ${SUMI}` }} aria-label="わが寺" data-testid="shugyo-tera">
      {tera && site ? (
        <>
          <canvas ref={cv} className="block w-full h-[160px]" style={{ background: '#d9cfae' }} aria-label={`${tera.name}の絵`} />
          <div className="px-3.5 py-2.5">
            <p className="leading-tight">
              <span className="text-[11px] font-bold text-rw-ink-soft">わが寺　</span>
              <span className="text-[17px] font-black" style={SERIF}>
                {tera.name}
              </span>
              <span className="ml-2 text-[13px] font-black" style={{ color: SUMI }}>
                {tier === 3 ? headTitle(tera) : TIER_NAME[tier]}
              </span>
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed">{placeText(tier, tera)}</p>
            <Link to="/kyoto" className="mt-1 inline-block min-h-[36px] pt-1.5 text-[12.5px] font-black underline underline-offset-4">
              都の地図で寺を見る ›
            </Link>
          </div>
        </>
      ) : (
        <div className="px-3.5 py-3">
          <p className="text-[13px] font-bold">出家した人は、都の地図で家の代わりに寺に住めます。</p>
          <Link to="/kyoto" className="mt-1.5 inline-flex items-center min-h-[44px] rounded-lg px-4 text-[13px] font-black text-white" style={{ background: SUMI }}>
            都の地図で寺に住む ›
          </Link>
        </div>
      )}
    </section>
  );
}
