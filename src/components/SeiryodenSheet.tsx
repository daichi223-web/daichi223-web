/** 清涼殿の中を見る（地図で清涼殿を押し、「中を見る」で開く）。部屋を押すと解説が出る */
import { useEffect, useRef, useState } from "react";
import { HEYA, SEIRYO_H, SEIRYO_W, drawSeiryoden, heyaAt } from "@/lib/miyako/seiryoden";

const SERIF = { fontFamily: '"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif' };
export default function SeiryodenSheet({ onClose }: { onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const draw = () => cv.current && drawSeiryoden(cv.current, id);
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [id]);
  const h = HEYA.find((x) => x.id === id);
  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col bg-rw-paper" data-testid="seiryoden">
      <div className="flex items-center px-4">
        <h2 className="flex-1 text-base font-black" style={SERIF}>
          清涼殿の中
        </h2>
        <button type="button" onClick={onClose} className="min-h-[44px] px-3 text-[13px] font-bold text-rw-ink-soft">
          閉じる
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <canvas
          ref={cv}
          role="img"
          aria-label="清涼殿の間取り。上が北、右が東"
          className="block w-full cursor-pointer"
          style={{ aspectRatio: `${SEIRYO_W} / ${SEIRYO_H}` }}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect(),
              k = SEIRYO_W / r.width;
            setId(heyaAt((e.clientX - r.left) * k, (e.clientY - r.top) * k)?.id ?? null);
          }}
        />
      </div>
      <section className="border-t-[3px] border-[#dcb75e] px-4 pb-4 pt-2.5" aria-live="polite" data-testid="seiryoden-card">
        {h ? (
          <>
            <h3 className="leading-tight">
              <span className="block text-[11px] font-bold text-rw-ink-soft">{h.yomi}</span>
              <span className="text-lg font-black" style={SERIF}>
                {h.name}
              </span>
            </h3>
            <p className="mt-1 text-[14px] leading-relaxed">{h.text}</p>
            {h.more && (
              <p className="mt-1 text-[12.5px] leading-relaxed text-rw-ink-soft">
                <span className="font-black">{h.more[0]}</span>　{h.more[1]}
              </p>
            )}
          </>
        ) : (
          <p className="text-[14px] leading-relaxed">天皇がふだん過ごす建物。屋根を外して見たところ。部屋を押すと、何をする所かがわかる。</p>
        )}
      </section>
    </div>
  );
}
