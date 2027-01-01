/**
 * 襲の衣箱（宮仕えの道。lib/kasane）。
 * KasaneFigure＝着ている襲を、五つの衣と単の6枚が重なって見える絵で描く。絵は Codex の依頼23（色の無い白〜灰の濃淡の絵を衣1枚ごとに分けたもの、
 * public/kasane/kasane-1〜6.webp。作り方 assets-src/kasane/build.py）に、表の色を乗算で付けて 6→1 の順に重ねる（同じ絵で18種・25色を出す）。
 * 絹1疋も同じく kinu.webp に色を乗算する。小さい見本（KasaneSwatch・一覧の30px）は白どうしの境目が見えにくいので色の帯のまま。
 * KasaneChest＝学習履歴と都の地図の「わが家」の札に置く衣箱。仕立ててある襲から選んで着る（6色の絹がもうそろっている襲は、仕立てられる）。どちらも無ければ何も出さない。
 * 2027-01-01 ユーザー承認で、クイズの正解で絹を配るのをやめた（賜り物と同じ）。絹が届かないので、目標と絹の数は出さない（記録は消さない）。
 */
import { useEffect, useState } from "react";
import {
  KASANE_COLORS,
  KASANE_EVENT,
  KASANE_ITEMS,
  KASANE_SEASONS,
  KASANE_SOURCE,
  kasaneItem,
  layersOf,
  makeKasane,
  missingOf,
  readKasane,
  wearKasane,
  type KasaneColor,
  type KasaneId,
  type KasaneItem,
  type KasaneState,
} from "@/lib/kasane";

const SERIF = { fontFamily: '"Noto Serif JP", serif' } as const;
const EDGE = "rgba(60,40,20,0.22)";

const hexesOf = (item: KasaneItem): string[] => layersOf(item).map((c) => KASANE_COLORS[c].hex);
const BROWN = "#8a5a2b";
const GOLD = "#c9a23f";

/** 色の無い絵（白〜灰の濃淡）に色を乗算で付ける。色は絵の形の中だけ（mask）。重ねても下の衣に色が混ざらないよう isolation で閉じる */
function Tinted({ src, color }: { src: string; color: string }) {
  const mask = `url(${src})`;
  return (
    <span className="absolute inset-0" style={{ isolation: "isolate" }}>
      <img src={src} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none" />
      <span
        className="absolute inset-0"
        style={{
          background: color,
          mixBlendMode: "multiply",
          WebkitMaskImage: mask,
          maskImage: mask,
          WebkitMaskSize: "100% 100%",
          maskSize: "100% 100%",
        }}
      />
    </span>
  );
}

const LAYER_SRC = [1, 2, 3, 4, 5, 6].map((i) => `/kasane/kasane-${i}.webp`);
const KINU_SRC = "/kasane/kinu.webp";

/** 着ている襲の絵（五衣と単。いちばん外の衣が上、内の衣ほど袖・裾が外へ出る） */
export function KasaneFigure({ id, size }: { id: KasaneId; size: number }) {
  const item = kasaneItem(id);
  const L = hexesOf(item);
  return (
    <span role="img" aria-label={`${item.name}の襲`} className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      {[5, 4, 3, 2, 1, 0].map((j) => (
        <Tinted key={j} src={LAYER_SRC[j]} color={L[j]} />
      ))}
    </span>
  );
}

/** 色の見本（袖口の重なりを横の帯で。上がいちばん外の衣、下が単） */
export function KasaneSwatch({ id, size }: { id: KasaneId; size: number }) {
  const L = hexesOf(kasaneItem(id));
  return (
    <span
      aria-hidden
      className="inline-flex flex-col overflow-hidden rounded-md"
      style={{ width: size, height: size, boxShadow: `inset 0 0 0 1px ${EDGE}` }}
    >
      {L.map((c, i) => (
        <span key={i} style={{ flex: 1, background: c, borderTop: i ? `1px solid ${EDGE}` : undefined }} />
      ))}
    </span>
  );
}

/** 衣箱の記録（ほかの画面で仕立てた・着替えたら読み直す） */
function useKasane(): KasaneState {
  const [state, setState] = useState<KasaneState>(readKasane);
  useEffect(() => {
    const sync = () => setState(readKasane());
    window.addEventListener(KASANE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(KASANE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return state;
}

/** 衣1枚の色（巻いた反物の絵に色を乗算） */
function SilkChip({ color, size }: { color: KasaneColor; size: number }) {
  return (
    <span aria-hidden className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <Tinted src={KINU_SRC} color={KASANE_COLORS[color].hex} />
    </span>
  );
}

/** 襲の6枚（五衣を上から、最後が単） */
function Layers({ item }: { item: KasaneItem }) {
  return (
    <ol className="mt-1 grid grid-cols-6 gap-1" aria-label={`${item.name}の6枚`}>
      {layersOf(item).map((c, i) => (
        <li key={i} className="flex flex-col items-center gap-0.5">
          <SilkChip color={c} size={36} />
          <span className="text-center text-[9px] font-bold leading-tight">
            {i < 5 ? `衣${i + 1}` : "単"}
            <br />
            {KASANE_COLORS[c].name}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** 襲の衣箱。仕立ててある襲と、絹がそろっていて仕立てられる襲だけを並べる（どちらも無ければ何も出さない）。ふだんは閉じて、着ている襲だけを1行で出す */
export function KasaneChest({ className = "" }: { className?: string }) {
  const state = useKasane();
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState<KasaneId | null>(null);
  const list = KASANE_ITEMS.filter((k) => state.made[k.id] || missingOf(state, k.id).length === 0);
  if (list.length === 0) return null;
  const wearing = state.wearing ? kasaneItem(state.wearing) : null;
  const item = list.find((k) => k.id === open) ?? null;
  return (
    <div className={className} data-testid="kasane-chest">
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-expanded={shown}
        className="flex min-h-[44px] w-full items-center gap-2 text-left"
      >
        <span className="shrink-0 text-[12px] font-black text-rw-ink-soft">襲の衣箱</span>
        {!shown && wearing && (
          <span className="flex min-w-0 items-center gap-1 text-[12px] font-bold">
            <KasaneSwatch id={wearing.id} size={20} />
            <span className="truncate">{wearing.name}</span>
          </span>
        )}
        <span className="ml-auto shrink-0 text-[12px] font-black underline underline-offset-4">{shown ? "閉じる" : "見る"}</span>
      </button>
      {shown && (
        <div>
          {wearing && (
            <div className="flex items-center gap-3 rounded-lg bg-rw-bg px-2.5 py-2">
              <KasaneFigure id={wearing.id} size={112} />
              <p className="min-w-0 text-[13px] font-black leading-relaxed" style={SERIF}>
                いま着ている襲：{wearing.name}
              </p>
            </div>
          )}
          <div className="mt-1.5 grid grid-cols-5 gap-1">
            {list.map((k) => {
              const on = open === k.id;
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setOpen(on ? null : k.id)}
                  aria-label={k.name}
                  aria-pressed={on}
                  className="flex h-[58px] flex-col items-center justify-center gap-0.5 rounded-lg"
                  style={{
                    background: on ? "rgba(201,162,63,0.18)" : "transparent",
                    outline: on ? `2px solid ${GOLD}` : state.wearing === k.id ? `2px solid ${EDGE}` : "none",
                  }}
                >
                  <KasaneSwatch id={k.id} size={30} />
                  <span className="text-[10px] font-black leading-none">{k.name}</span>
                </button>
              );
            })}
          </div>
          {item && <KasaneNote item={item} state={state} />}
          <p className="mt-2 text-[11px] leading-relaxed text-rw-ink-soft">
            重ね方は{KASANE_SOURCE}による（見本の上がいちばん外の衣、下が単）。色合いはおおよその見本。
          </p>
        </div>
      )}
    </div>
  );
}

function KasaneNote({ item, state }: { item: KasaneItem; state: KasaneState }) {
  const season = KASANE_SEASONS.find((s) => s.id === item.season);
  const made = state.made[item.id];
  return (
    <div className="mt-1 rounded-lg bg-rw-bg px-2.5 py-2 text-[13px] leading-relaxed">
      <div className="flex items-start gap-2.5">
        <KasaneFigure id={item.id} size={76} />
        <div className="min-w-0">
          <p className="font-black" style={SERIF}>
            {item.name}（{item.yomi}）
          </p>
          <p className="text-[11px] font-bold text-rw-ink-soft">{made ? `${made} に仕立てた` : "絹がそろっている"}</p>
        </div>
      </div>
      <Layers item={item} />
      <p className="mt-1 text-[12px] text-rw-ink-soft">
        {season?.book}「{item.name}。{item.quote}」（{KASANE_SOURCE}）
      </p>
      <button
        type="button"
        disabled={state.wearing === item.id}
        onClick={() => (made ? wearKasane(item.id) : makeKasane(item.id))}
        className="mt-1.5 h-11 w-full rounded-lg text-sm font-black text-white disabled:opacity-50"
        style={{ background: BROWN }}
      >
        {!made ? "仕立てる" : state.wearing === item.id ? "いま着ている" : "これを着る"}
      </button>
    </div>
  );
}
