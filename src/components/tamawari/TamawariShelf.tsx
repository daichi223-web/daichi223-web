/**
 * 賜り物の棚（都の地図の「わが家」の札の中。lib/tamawari）。
 * ふだんは閉じて、もらった物を小さく1列に並べる（札が地図を覆わないように）。
 * 開くと段（賜り物／竹取の五つの宝／作中の物）ごとに並べ、もらった物は絵、まだの物は🔒と条件。押すと説明。
 */
import { useMemo, useState } from "react";
import { readTamawari, tamawariItem, TAMAWARI_GROUPS, TAMAWARI_ITEMS, type TamawariId } from "@/lib/tamawari";
import { TamawariPicture } from "./TamawariGift";

export function TamawariShelf() {
  const rec = useMemo(() => readTamawari(), []);
  const [open, setOpen] = useState<TamawariId | null>(null);
  const [shown, setShown] = useState(false);
  const owned = TAMAWARI_ITEMS.filter((t) => rec[t.id]);
  const got = TAMAWARI_ITEMS.filter((t) => rec[t.id]).length;
  const item = open ? tamawariItem(open) : null;
  return (
    <div className="mt-2.5 border-t border-rw-rule pt-2" data-testid="tamawari-shelf">
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-expanded={shown}
        className="flex min-h-[44px] w-full items-center gap-2 text-left"
      >
        <span className="shrink-0 text-[12px] font-black text-rw-ink-soft">
          賜り物の棚　{got}/{TAMAWARI_ITEMS.length}
        </span>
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
        const list = TAMAWARI_ITEMS.filter((t) => t.group === g.id);
        return (
          <div key={g.id} className="mt-1">
            <p className="text-[11px] font-bold text-rw-ink-soft">
              {g.label}　{list.filter((t) => rec[t.id]).length}/{list.length}
            </p>
            <div className="grid grid-cols-5 gap-1">
              {list.map((t) => {
                const have = !!rec[t.id];
                const on = open === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setOpen(on ? null : t.id)}
                    aria-label={have ? t.name : `${t.name}（まだ）`}
                    aria-pressed={on}
                    className="flex h-11 items-center justify-center rounded-lg"
                    style={{
                      background: on ? "rgba(201,162,63,0.18)" : "transparent",
                      outline: on ? "2px solid #c9a23f" : "none",
                    }}
                  >
                    {have ? (
                      <TamawariPicture id={t.id} size={36} />
                    ) : (
                      <span className="text-base opacity-40" aria-hidden>
                        🔒
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {item && item.group === g.id && <ItemNote id={item.id} date={rec[item.id]} />}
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
        <span className="ml-1 text-[11px] font-bold text-rw-ink-soft">{date ? `${date} に賜った` : "まだ"}</span>
      </p>
      {date ? (
        <>
          <p className="mt-0.5">{item.text}</p>
          {item.link && <p className="mt-0.5 text-rw-ink-soft">{item.link}</p>}
        </>
      ) : (
        <p className="mt-0.5">{item.how}と賜る。</p>
      )}
    </div>
  );
}
