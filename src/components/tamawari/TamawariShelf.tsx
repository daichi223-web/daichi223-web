/**
 * 賜り物の棚（都の地図の「わが家」の札の中。lib/tamawari）。
 * 10の物を並べ、もらった物は絵、まだの物は🔒と条件。押すと説明。
 */
import { useMemo, useState } from "react";
import { readTamawari, tamawariItem, TAMAWARI_ITEMS, type TamawariId } from "@/lib/tamawari";
import { TamawariPicture } from "./TamawariGift";

export function TamawariShelf() {
  const rec = useMemo(() => readTamawari(), []);
  const [open, setOpen] = useState<TamawariId | null>(null);
  const got = TAMAWARI_ITEMS.filter((t) => rec[t.id]).length;
  const item = open ? tamawariItem(open) : null;
  return (
    <div className="mt-2.5 border-t border-rw-rule pt-2" data-testid="tamawari-shelf">
      <p className="text-[12px] font-black text-rw-ink-soft">
        賜り物の棚　{got}/{TAMAWARI_ITEMS.length}
      </p>
      <div className="mt-1 grid grid-cols-5 gap-1">
        {TAMAWARI_ITEMS.map((t) => {
          const have = !!rec[t.id];
          const on = open === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setOpen(on ? null : t.id)}
              aria-label={have ? t.name : `${t.name}（まだ）`}
              aria-pressed={on}
              className="flex h-14 items-center justify-center rounded-lg"
              style={{
                background: on ? "rgba(201,162,63,0.18)" : "transparent",
                outline: on ? "2px solid #c9a23f" : "none",
              }}
            >
              {have ? (
                <TamawariPicture id={t.id} size={44} />
              ) : (
                <span className="text-lg opacity-40" aria-hidden>
                  🔒
                </span>
              )}
            </button>
          );
        })}
      </div>
      {item && (
        <div className="mt-1.5 rounded-lg bg-rw-bg px-2.5 py-2 text-[13px] leading-relaxed">
          <p className="font-black">
            {item.name}（{item.yomi}）
            {rec[item.id] ? (
              <span className="ml-1 text-[11px] font-bold text-rw-ink-soft">{rec[item.id]} に賜った</span>
            ) : (
              <span className="ml-1 text-[11px] font-bold text-rw-ink-soft">まだ</span>
            )}
          </p>
          {rec[item.id] ? (
            <>
              <p className="mt-0.5">{item.text}</p>
              {item.link && <p className="mt-0.5 text-rw-ink-soft">{item.link}</p>}
            </>
          ) : (
            <p className="mt-0.5">{item.how}と賜る。</p>
          )}
        </div>
      )}
    </div>
  );
}
