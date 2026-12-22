/**
 * 襲の衣箱（宮仕えの道。lib/kasane）。
 * KasaneFigure＝着ている襲を、袖口・裾・襟に五つの衣と単の色が重なって見える形で描く（色だけを替えて描くので、襲が増えても絵は要らない）。
 * KasaneChest＝学習履歴と都の地図の「わが家」の札に置く衣箱（仕立てる・着る）。SilkGift＝結果画面で絹を賜ったときの札。
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  KASANE_COLORS,
  KASANE_COST,
  KASANE_EVENT,
  KASANE_ITEMS,
  KASANE_SEASONS,
  KASANE_SOURCE,
  SILK_PER,
  kasaneItem,
  makeKasane,
  readKasane,
  silkLeft,
  wearKasane,
  type KasaneId,
  type KasaneItem,
  type KasaneState,
} from "@/lib/kasane";

const SERIF = { fontFamily: '"Noto Serif JP", serif' } as const;
const EDGE = "rgba(60,40,20,0.22)";

function layersOf(item: KasaneItem): string[] {
  return [...item.kinu, item.hitoe].map((c) => KASANE_COLORS[c].hex);
}

/** 着ている襲の絵（五衣と単。いちばん外の衣が手前、内の衣ほど袖口・裾が外へ出る） */
export function KasaneFigure({ id, size }: { id: KasaneId; size: number }) {
  const item = kasaneItem(id);
  const L = layersOf(item);
  const order = [5, 4, 3, 2, 1, 0];
  const W = 150;
  const H = 136;
  return (
    <svg viewBox={`-25 8 ${W} ${H}`} width={size} height={size * (H / W)} role="img" aria-label={`${item.name}の襲`}>
      {order.map((j) => {
        const e = j * 4;
        return (
          <g key={j} fill={L[j]} stroke={EDGE} strokeWidth={0.7}>
            <path d={`M30 24 L${4 - e} ${30 + e * 0.3} L${4 - e} ${62 + e} L30 ${62 + e} Z`} />
            <path d={`M70 24 L${96 + e} ${30 + e * 0.3} L${96 + e} ${62 + e} L70 ${62 + e} Z`} />
            <polygon points={`32,20 68,20 ${80 + e * 0.6},${100 + e} ${20 - e * 0.6},${100 + e}`} />
          </g>
        );
      })}
      {/* 襟：外の衣の打ち合わせの中に、内の衣の襟が順に見える */}
      {[1, 2, 3, 4, 5].map((k) => {
        const w = 13 - k * 2;
        const h = 34 - k * 5;
        return <polygon key={k} points={`${50 - w},20 ${50 + w},20 50,${20 + h}`} fill={L[k]} stroke={EDGE} strokeWidth={0.5} />;
      })}
    </svg>
  );
}

/** 色の見本（袖口の重なりを横の帯で。上がいちばん外の衣、下が単） */
export function KasaneSwatch({ id, size }: { id: KasaneId; size: number }) {
  const L = layersOf(kasaneItem(id));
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

/** 襲の衣箱。ふだんは閉じて、着ている襲と絹の数だけを1行で出す */
export function KasaneChest({ className = "" }: { className?: string }) {
  const state = useKasane();
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState<KasaneId | null>(null);
  const left = silkLeft(state);
  const madeCount = Object.keys(state.made).length;
  const wearing = state.wearing ? kasaneItem(state.wearing) : null;
  const item = open ? kasaneItem(open) : null;
  return (
    <div className={className} data-testid="kasane-chest">
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-expanded={shown}
        className="flex min-h-[44px] w-full items-center gap-2 text-left"
      >
        <span className="shrink-0 text-[12px] font-black text-rw-ink-soft">
          襲の衣箱　{madeCount}/{KASANE_ITEMS.length}
        </span>
        {!shown && wearing && (
          <span className="flex min-w-0 items-center gap-1 text-[12px] font-bold">
            <KasaneSwatch id={wearing.id} size={20} />
            <span className="truncate">{wearing.name}</span>
          </span>
        )}
        <span className="shrink-0 text-[12px] font-bold text-rw-ink-soft">絹 {left}疋</span>
        <span className="ml-auto shrink-0 text-[12px] font-black underline underline-offset-4">{shown ? "閉じる" : "見る"}</span>
      </button>
      {shown && (
        <div>
          <div className="flex items-center gap-3 rounded-lg bg-rw-bg px-2.5 py-2">
            {wearing ? (
              <KasaneFigure id={wearing.id} size={112} />
            ) : (
              <span className="flex h-[100px] w-[112px] shrink-0 items-center justify-center rounded-lg border border-dashed border-rw-rule text-[11px] text-rw-ink-soft">
                まだ無い
              </span>
            )}
            <div className="min-w-0 text-[13px] leading-relaxed">
              <p className="font-black" style={SERIF}>
                {wearing ? `いま着ている襲：${wearing.name}` : "まだ襲を仕立てていない"}
              </p>
              <p>
                絹 <b>{left}</b> 疋。正解{SILK_PER}問ごとに1疋賜り、{KASANE_COST}疋で一つ仕立てられる。
              </p>
            </div>
          </div>
          {KASANE_SEASONS.map((s) => {
            const list = KASANE_ITEMS.filter((k) => k.season === s.id);
            return (
              <div key={s.id} className="mt-1.5">
                <p className="text-[11px] font-bold text-rw-ink-soft">{s.label}</p>
                <div className="grid grid-cols-5 gap-1">
                  {list.map((k) => {
                    const have = !!state.made[k.id];
                    const on = open === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => setOpen(on ? null : k.id)}
                        aria-label={have ? k.name : `${k.name}（まだ）`}
                        aria-pressed={on}
                        className="relative flex h-[58px] flex-col items-center justify-center gap-0.5 rounded-lg"
                        style={{
                          background: on ? "rgba(201,162,63,0.18)" : "transparent",
                          outline: on ? "2px solid #c9a23f" : state.wearing === k.id ? `2px solid ${EDGE}` : "none",
                        }}
                      >
                        <KasaneSwatch id={k.id} size={30} />
                        <span className={`text-[10px] leading-none ${have ? "font-black" : "text-rw-ink-soft"}`}>{k.name}</span>
                        {have && (
                          <span
                            aria-hidden
                            className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-black text-white"
                            style={{ background: "#8a6a1f" }}
                          >
                            ✓
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {item && item.season === s.id && <KasaneNote item={item} state={state} />}
              </div>
            );
          })}
          <p className="mt-2 text-[11px] leading-relaxed text-rw-ink-soft">
            ✓は仕立てた襲。重ね方は{KASANE_SOURCE}による（見本の上がいちばん外の衣、下が単）。色合いはおおよその見本。
          </p>
        </div>
      )}
    </div>
  );
}

function KasaneNote({ item, state }: { item: KasaneItem; state: KasaneState }) {
  const have = state.made[item.id];
  const left = silkLeft(state);
  const season = KASANE_SEASONS.find((s) => s.id === item.season);
  const names = item.kinu.map((c) => KASANE_COLORS[c].name).join("・");
  return (
    <div className="mt-1 rounded-lg bg-rw-bg px-2.5 py-2 text-[13px] leading-relaxed">
      <div className="flex items-start gap-2.5">
        <KasaneFigure id={item.id} size={76} />
        <div className="min-w-0">
          <p className="font-black" style={SERIF}>
            {item.name}（{item.yomi}）
            <span className="ml-1 text-[11px] font-bold text-rw-ink-soft">{have ? `${have} に仕立てた` : "まだ"}</span>
          </p>
          <p className="text-[12px]">
            衣（上から）：{names}　単：{KASANE_COLORS[item.hitoe].name}
          </p>
        </div>
      </div>
      <p className="mt-1 text-[12px] text-rw-ink-soft">
        {season?.book}「{item.name}。{item.quote}」（{KASANE_SOURCE}）
      </p>
      {have ? (
        <button
          type="button"
          disabled={state.wearing === item.id}
          onClick={() => wearKasane(item.id)}
          className="mt-1.5 h-11 w-full rounded-lg text-sm font-black text-white disabled:opacity-50"
          style={{ background: "#8a5a2b" }}
        >
          {state.wearing === item.id ? "いま着ている" : "これを着る"}
        </button>
      ) : (
        <button
          type="button"
          disabled={left < KASANE_COST}
          onClick={() => makeKasane(item.id)}
          className="mt-1.5 h-11 w-full rounded-lg text-sm font-black text-white disabled:opacity-50"
          style={{ background: "#8a5a2b" }}
        >
          {left >= KASANE_COST ? `絹${KASANE_COST}疋で仕立てる` : `絹があと${KASANE_COST - left}疋で仕立てられる`}
        </button>
      )}
    </div>
  );
}

/** 結果画面で絹を賜ったときの札 */
export function SilkGift({ gained, left }: { gained: number; left: number }) {
  return (
    <div className="rounded-xl border-2 px-3 py-2.5 text-left" style={{ borderColor: "#c9a23f", background: "rgba(201,162,63,0.08)" }}>
      <p className="text-[11px] font-black tracking-widest" style={{ color: "#8a6a1f" }}>
        賜り物
      </p>
      <p className="text-[15px] font-black" style={SERIF}>
        絹を{gained}疋賜った
      </p>
      <p className="text-[12px] leading-relaxed">
        いま {left} 疋。{KASANE_COST}疋で襲を一つ仕立てられる。
        <Link to="/stats" className="ml-1 font-bold underline underline-offset-4">
          襲の衣箱へ ›
        </Link>
      </p>
    </div>
  );
}
