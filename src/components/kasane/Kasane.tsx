/**
 * 襲の衣箱（宮仕えの道。lib/kasane）。
 * KasaneFigure＝着ている襲を、五つの衣と単の6枚が重なって見える絵で描く。絵は Codex の依頼23（色の無い白〜灰の濃淡の絵を衣1枚ごとに分けたもの、
 * public/kasane/kasane-1〜6.webp。作り方 assets-src/kasane/build.py）に、表の色を乗算で付けて 6→1 の順に重ねる（同じ絵で18種・25色を出す）。
 * 絹1疋も同じく kinu.webp に色を乗算する。小さい見本（KasaneSwatch・一覧の30px）は白どうしの境目が見えにくいので色の帯のまま。
 * KasaneChest＝学習履歴と都の地図の「わが家」の札に置く衣箱（目標を選ぶ・仕立てる・着る）。SilkGift＝結果画面で絹を賜ったときの札。
 * 材料は襲ごとの6色の絹（五衣と単）。目標の襲に足りない色が、正解50問ごとに1疋ずつ届く（lib/kasane の noteSilk）。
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
  dyeKasaneLoose,
  kasaneItem,
  layersFilled,
  layersOf,
  makeKasane,
  missingOf,
  readKasane,
  setKasaneTarget,
  silkLeft,
  targetOf,
  wearKasane,
  type KasaneColor,
  type KasaneId,
  type KasaneItem,
  type KasaneState,
  type SilkGain,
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

/** 絹1疋（巻いた反物の絵に色を乗算）。無いときは点線の枠 */
function SilkChip({ color, filled = true, size = 22 }: { color: KasaneColor; filled?: boolean; size?: number }) {
  if (!filled) {
    return <span aria-hidden className="inline-block shrink-0 rounded" style={{ width: size, height: size, border: `1.5px dashed ${EDGE}` }} />;
  }
  return (
    <span aria-hidden className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <Tinted src={KINU_SRC} color={KASANE_COLORS[color].hex} />
    </span>
  );
}

/** 襲の材料の6枚（五衣を上から、最後が単）。手元の絹が当たっている所は色、足りない所は点線 */
function Recipe({ item, state }: { item: KasaneItem; state: KasaneState }) {
  const made = !!state.made[item.id];
  const filled = made ? layersOf(item).map(() => true) : layersFilled(state, item.id);
  return (
    <ol className="mt-1 grid grid-cols-6 gap-1" aria-label={`${item.name}の材料`}>
      {layersOf(item).map((c, i) => (
        <li key={i} className="flex flex-col items-center gap-0.5">
          <SilkChip color={c} filled={filled[i]} size={36} />
          <span className={`text-center text-[9px] leading-tight ${filled[i] ? "font-bold" : "text-rw-ink-soft"}`}>
            {i < 5 ? `衣${i + 1}` : "単"}
            <br />
            {KASANE_COLORS[c].name}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** 襲の衣箱。ふだんは閉じて、着ている襲・目標・絹の数だけを1行で出す */
export function KasaneChest({ className = "" }: { className?: string }) {
  const state = useKasane();
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState<KasaneId | null>(null);
  const left = silkLeft(state);
  const madeCount = Object.keys(state.made).length;
  const wearing = state.wearing ? kasaneItem(state.wearing) : null;
  const targetId = targetOf(state);
  const target = targetId ? kasaneItem(targetId) : null;
  const targetGot = targetId ? KASANE_COST - missingOf(state, targetId).length : 0;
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
                正解{SILK_PER}問ごとに、目標の襲に足りない色の絹が1疋届く。五つの衣と単の{KASANE_COST}色がそろうと仕立てられる。
              </p>
            </div>
          </div>
          {target && (
            <div className="mt-1.5 rounded-lg border px-2.5 py-2" style={{ borderColor: GOLD }} data-testid="kasane-target">
              <p className="flex items-center gap-1.5 text-[13px] font-black" style={SERIF}>
                <span className="rounded px-1 text-[10px] font-black text-white" style={{ background: GOLD }}>
                  目標
                </span>
                {target.name}
                <span className="ml-auto text-[12px] font-bold text-rw-ink-soft">
                  {targetGot}/{KASANE_COST}
                </span>
              </p>
              <Recipe item={target} state={state} />
              {targetGot >= KASANE_COST ? (
                <button
                  type="button"
                  onClick={() => makeKasane(target.id)}
                  className="mt-1.5 h-11 w-full rounded-lg text-sm font-black text-white"
                  style={{ background: BROWN }}
                >
                  {target.name}を仕立てる
                </button>
              ) : (
                <p className="mt-1 text-[11px] text-rw-ink-soft">
                  あと{KASANE_COST - targetGot}疋。目標は下の一覧から替えられる（届いた絹は手元に残る）。
                </p>
              )}
            </div>
          )}
          {state.loose > 0 && (
            <div className="mt-1.5 flex items-center gap-2 rounded-lg bg-rw-bg px-2.5 py-1.5 text-[12px]">
              <span className="min-w-0">まだ染めていない絹 {state.loose}疋</span>
              <button
                type="button"
                onClick={() => dyeKasaneLoose()}
                className="ml-auto h-9 shrink-0 rounded-lg px-2.5 text-[12px] font-black text-white"
                style={{ background: BROWN }}
              >
                目標の色に染める
              </button>
            </div>
          )}
          {KASANE_SEASONS.map((s) => {
            const list = KASANE_ITEMS.filter((k) => k.season === s.id);
            return (
              <div key={s.id} className="mt-1.5">
                <p className="text-[11px] font-bold text-rw-ink-soft">{s.label}</p>
                <div className="grid grid-cols-5 gap-1">
                  {list.map((k) => {
                    const have = !!state.made[k.id];
                    const on = open === k.id;
                    const ready = !have && missingOf(state, k.id).length === 0;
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
                          outline: on ? `2px solid ${GOLD}` : state.wearing === k.id ? `2px solid ${EDGE}` : "none",
                        }}
                      >
                        <KasaneSwatch id={k.id} size={30} />
                        <span className={`text-[10px] leading-none ${have ? "font-black" : "text-rw-ink-soft"}`}>{k.name}</span>
                        {(have || ready) && (
                          <span
                            aria-hidden
                            className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-black text-white"
                            style={{ background: have ? "#8a6a1f" : BROWN }}
                          >
                            {have ? "✓" : "◎"}
                          </span>
                        )}
                        {targetId === k.id && (
                          <span aria-hidden className="absolute left-0.5 top-0.5 rounded px-0.5 text-[8px] font-black text-white" style={{ background: GOLD }}>
                            目標
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {item && item.season === s.id && <KasaneNote item={item} state={state} isTarget={targetId === item.id} />}
              </div>
            );
          })}
          <p className="mt-2 text-[11px] leading-relaxed text-rw-ink-soft">
            ✓は仕立てた襲、◎は絹がそろって仕立てられる襲。重ね方は{KASANE_SOURCE}による（見本の上がいちばん外の衣、下が単）。色合いはおおよその見本。
          </p>
        </div>
      )}
    </div>
  );
}

function KasaneNote({ item, state, isTarget }: { item: KasaneItem; state: KasaneState; isTarget: boolean }) {
  const have = state.made[item.id];
  const missing = have ? 0 : missingOf(state, item.id).length;
  const season = KASANE_SEASONS.find((s) => s.id === item.season);
  return (
    <div className="mt-1 rounded-lg bg-rw-bg px-2.5 py-2 text-[13px] leading-relaxed">
      <div className="flex items-start gap-2.5">
        <KasaneFigure id={item.id} size={76} />
        <div className="min-w-0">
          <p className="font-black" style={SERIF}>
            {item.name}（{item.yomi}）
          </p>
          <p className="text-[11px] font-bold text-rw-ink-soft">
            {have ? `${have} に仕立てた` : missing === 0 ? "絹がそろった" : `絹 ${KASANE_COST - missing}/${KASANE_COST}`}
          </p>
        </div>
      </div>
      <Recipe item={item} state={state} />
      <p className="mt-1 text-[12px] text-rw-ink-soft">
        {season?.book}「{item.name}。{item.quote}」（{KASANE_SOURCE}）
      </p>
      {have ? (
        <button
          type="button"
          disabled={state.wearing === item.id}
          onClick={() => wearKasane(item.id)}
          className="mt-1.5 h-11 w-full rounded-lg text-sm font-black text-white disabled:opacity-50"
          style={{ background: BROWN }}
        >
          {state.wearing === item.id ? "いま着ている" : "これを着る"}
        </button>
      ) : missing === 0 ? (
        <button
          type="button"
          onClick={() => makeKasane(item.id)}
          className="mt-1.5 h-11 w-full rounded-lg text-sm font-black text-white"
          style={{ background: BROWN }}
        >
          仕立てる
        </button>
      ) : (
        <button
          type="button"
          disabled={isTarget}
          onClick={() => setKasaneTarget(item.id)}
          className="mt-1.5 h-11 w-full rounded-lg text-sm font-black text-white disabled:opacity-50"
          style={{ background: BROWN }}
        >
          {isTarget ? `いまの目標（あと${missing}疋）` : `目標にする（あと${missing}疋）`}
        </button>
      )}
    </div>
  );
}

/** 賜った絹の色の名（同じ色はまとめて「紅2」） */
function colorList(colors: readonly KasaneColor[]): string {
  const n = new Map<KasaneColor, number>();
  for (const c of colors) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n].map(([c, k]) => `${KASANE_COLORS[c].name}${k > 1 ? k : ""}`).join("・");
}

/** 結果画面で絹を賜ったときの札 */
export function SilkGift({ gain }: { gain: SilkGain }) {
  const target = gain.target ? kasaneItem(gain.target) : null;
  const one = gain.colors.length === 1;
  return (
    <div className="rounded-xl border-2 px-3 py-2.5 text-left" style={{ borderColor: GOLD, background: "rgba(201,162,63,0.08)" }}>
      <p className="text-[11px] font-black tracking-widest" style={{ color: "#8a6a1f" }}>
        賜り物
      </p>
      <p className="flex flex-wrap items-center gap-1.5 text-[15px] font-black" style={SERIF}>
        <span className="flex gap-0.5">
          {gain.colors.slice(0, 12).map((c, i) => (
            <SilkChip key={i} color={c} size={28} />
          ))}
        </span>
        {one ? `${KASANE_COLORS[gain.colors[0]].name}の絹を賜った` : `絹を${gain.colors.length}疋賜った（${colorList(gain.colors)}）`}
      </p>
      <p className="text-[12px] leading-relaxed">
        {target
          ? gain.need > 0
            ? `目標の${target.name}まで、あと${gain.need}疋。`
            : `${target.name}の絹がそろった。衣箱で仕立てられる。`
          : "襲はすべて仕立てた。"}
        <Link to="/stats" className="ml-1 font-bold underline underline-offset-4">
          襲の衣箱へ ›
        </Link>
      </p>
    </div>
  );
}
