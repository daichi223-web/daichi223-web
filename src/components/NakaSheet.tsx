/** 内裏の建物の中を見る（地図で建物を押し、「中を見る」で開く）。部屋や物を押すと解説が出る */
import { useEffect, useRef, useState } from "react";
import type { Naka } from "@/lib/miyako/naka";

const SERIF = { fontFamily: '"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif' };
export default function NakaSheet({ naka, from, onClose }: { naka: Naka; from?: string | null; onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [id, setId] = useState<string | null>(() => (from && naka.tokoro.find((t) => t.name.startsWith(from))?.id) || null); // 地図で押した建物が絵にあれば、それから
  useEffect(() => {
    const draw = () => cv.current && naka.draw(cv.current, id);
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [naka, id]);
  const h = naka.tokoro.find((x) => x.id === id);
  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col bg-rw-paper" data-testid="naka">
      <div className="flex items-center px-4">
        <h2 className="flex-1 text-base font-black" style={SERIF}>
          {naka.title}
        </h2>
        <button type="button" onClick={onClose} className="min-h-[44px] px-3 text-[13px] font-bold text-rw-ink-soft">
          閉じる
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <canvas
          ref={cv}
          role="img"
          aria-label={`${naka.title}の間取り。上が北、右が東`}
          className="block w-full cursor-pointer"
          style={{ aspectRatio: `${naka.w} / ${naka.h}` }}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect(),
              k = naka.w / r.width;
            setId(naka.at((e.clientX - r.left) * k, (e.clientY - r.top) * k)?.id ?? null);
          }}
        />
      </div>
      <section className="border-t-[3px] border-[#dcb75e] px-4 pb-4 pt-2.5" aria-live="polite" data-testid="naka-card">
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
          <p className="text-[14px] leading-relaxed">{naka.lead}</p>
        )}
      </section>
    </div>
  );
}
