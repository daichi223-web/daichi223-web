/**
 * 賜り物を賜ったときの札（lib/tamawari）。単語クイズの答え合わせの下・結果画面・文法道場の一覧で出す。
 * 絵（public/tamawari/<id>.webp。Codex の依頼19・20）が無い・読めないときは、物の1字を丸に入れて出す。
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { tamawariImage, tamawariItem, type TamawariId } from "@/lib/tamawari";

/** 物の絵。絵が無いときは1字の丸 */
export function TamawariPicture({ id, size }: { id: TamawariId; size: number }) {
  const [broken, setBroken] = useState(false);
  const item = tamawariItem(id);
  const src = tamawariImage(id);
  if (broken || !src) {
    return (
      <span
        aria-hidden
        className="inline-flex items-center justify-center rounded-full font-black text-rw-paper"
        style={{
          width: size,
          height: size,
          fontSize: size * 0.45,
          background: "radial-gradient(circle at 35% 30%, #d9b45a, #8a6a1f)",
          fontFamily: '"Noto Serif JP", serif',
        }}
      >
        {item.mark}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      draggable={false}
      onError={() => setBroken(true)}
      style={{ width: size, height: size, objectFit: "contain" }}
    />
  );
}

/** 「〇〇を賜りました」の札。ids が空なら何も出さない */
export function TamawariGift({ ids, big = false }: { ids: readonly TamawariId[]; big?: boolean }) {
  if (ids.length === 0) return null;
  return (
    <div className="mt-6 space-y-3" data-testid="tamawari-gift" aria-live="polite">
      {ids.map((id) => {
        const item = tamawariItem(id);
        return (
          <section
            key={id}
            className="rounded-2xl border-2 px-4 py-4 text-center bg-rw-paper"
            style={{ borderColor: "#c9a23f", boxShadow: "0 4px 18px rgba(201,162,63,0.35)" }}
          >
            <div className="text-[11px] font-black tracking-[0.3em]" style={{ color: "#a07d22" }}>
              賜り物
            </div>
            <div className="mt-2 flex justify-center tamawari-shine">
              <TamawariPicture id={id} size={big ? 168 : 112} />
            </div>
            <p className={`mt-2 font-black text-rw-ink ${big ? "text-2xl" : "text-lg"}`} style={{ fontFamily: '"Noto Serif JP", serif' }}>
              {item.name}
              <span className="ml-1 text-sm font-bold text-rw-ink-soft">（{item.yomi}）</span>
              <span className="text-base">を賜りました</span>
            </p>
            <p className="mt-2 text-left text-[14px] leading-relaxed text-rw-ink">{item.text}</p>
            {item.link && <p className="mt-1 text-left text-[13px] leading-relaxed text-rw-ink-soft">{item.link}</p>}
            <Link to="/kyoto" className="mt-3 inline-block text-[13px] font-black text-rw-ink underline underline-offset-4">
              都のわが家に飾られます ›
            </Link>
          </section>
        );
      })}
      <style>{`
        .tamawari-shine { animation: tamawari-in 900ms ease-out both; }
        @keyframes tamawari-in {
          0% { opacity: 0; transform: translateY(8px) scale(0.85); filter: drop-shadow(0 0 0 rgba(255,215,120,0)); }
          60% { opacity: 1; transform: translateY(0) scale(1.04); filter: drop-shadow(0 0 18px rgba(255,215,120,0.9)); }
          100% { transform: scale(1); filter: drop-shadow(0 0 8px rgba(255,215,120,0.5)); }
        }
        @media (prefers-reduced-motion: reduce) { .tamawari-shine { animation: none; } }
      `}</style>
    </div>
  );
}
