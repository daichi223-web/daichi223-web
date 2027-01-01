/**
 * 賜り物の棚（都の地図の「わが家」の札の中。lib/tamawari）。
 * 持っている物だけを並べ、1つも無ければ何も出さない（生徒はまだ、もらえる場面のある内裏のページを開けないので、
 * まだの物・条件・全部の数は見せない）。
 * ふだんは閉じて、もらった物を小さく1列に並べる（札が地図を覆わないように）。開くと段ごとに並べ、押すと説明。
 */
import { useMemo, useState } from "react";
import { readTamawari, tamawariItem, TAMAWARI_GROUPS, TAMAWARI_ITEMS, type TamawariId } from "@/lib/tamawari";
import { TamawariPicture } from "./TamawariPicture";

export function TamawariShelf() {
  const rec = useMemo(() => readTamawari(), []);
  const [open, setOpen] = useState<TamawariId | null>(null);
  const [shown, setShown] = useState(false);
  const owned = TAMAWARI_ITEMS.filter((t) => rec[t.id]);
  if (owned.length === 0) return null;
  return (
    <div className="mt-2.5 border-t border-rw-rule pt-2" data-testid="tamawari-shelf">
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-expanded={shown}
        className="flex min-h-[44px] w-full items-center gap-2 text-left"
      >
        <span className="shrink-0 text-[12px] font-black text-rw-ink-soft">賜り物の棚</span>
        {!shown && (
          <span className="flex min-w-0 flex-1 gap-0.5 overflow-hidden" aria-hidden>
            {owned.slice(0, 8).map((t) => (
              <TamawariPicture key={t.id} id={t.id} size={26} />
            ))}
          </span>
        )}
        <span className="ml-auto shrink-0 text-[12px] font-black underline underline-offset-4">{shown ? "閉じる" : "見る"}</span>
      </button>
      {shown && TAMAWARI_GROUPS.map((g) => {
        const list = owned.filter((t) => t.group === g.id);
        if (list.length === 0) return null;
        return (
          <div key={g.id} className="mt-1">
            <p className="text-[11px] font-bold text-rw-ink-soft">{g.label}</p>
            <div className="grid grid-cols-5 gap-1">
              {list.map((t) => {
                const on = open === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setOpen(on ? null : t.id)}
                    aria-label={t.name}
                    aria-pressed={on}
                    className="flex h-11 items-center justify-center rounded-lg"
                    style={{
                      background: on ? "rgba(201,162,63,0.18)" : "transparent",
                      outline: on ? "2px solid #c9a23f" : "none",
                    }}
                  >
                    <TamawariPicture id={t.id} size={36} />
                  </button>
                );
              })}
            </div>
            {open && list.some((t) => t.id === open) && <ItemNote id={open} date={rec[open]} />}
          </div>
        );
      })}
    </div>
  );
}

/** 押した物の説明（その物の段のすぐ下に出す） */
function ItemNote({ id, date }: { id: TamawariId; date: string | undefined }) {
  const item = tamawariItem(id);
  return (
    <div className="mt-1 rounded-lg bg-rw-bg px-2.5 py-2 text-[13px] leading-relaxed">
      <p className="font-black">
        {item.name}（{item.yomi}）
        <span className="ml-1 text-[11px] font-bold text-rw-ink-soft">{date} に賜った</span>
      </p>
      <p className="mt-0.5">{item.text}</p>
      {item.link && <p className="mt-0.5 text-rw-ink-soft">{item.link}</p>}
    </div>
  );
}
