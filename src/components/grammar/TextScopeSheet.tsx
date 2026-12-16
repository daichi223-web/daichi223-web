/**
 * 教材で絞るシート（2026-12-14。文法道場 段階1 W5。設計 = S1_sekkei.md 1.4 (f)・1.8）。
 * 公開中の教材（listTextScopes）を作品ごとに並べ、前に選んだ教材（readLastText）を先頭に置く。見た目は範囲を選ぶシート（RangeBlockPicker）と同じ形。
 *
 * 2026-12-14 入口の改訂 S2 の X2（設計 S2_sugu-mondai-sekkei.md 3.8・5.2）：
 * - 中身の一覧を TextScopeList として書き出した（問題の画面の範囲のシート DojoRangeSheet の「教材（考査の前に）」のタブが使う）。
 * - 教材を押したときの動きは onPick で受ける。onPick を渡さないときは、問題の画面 `/read/grammar?text=<教材ID>` へ行く
 *   （問題の画面が、出せる教材なら範囲をその教材にして覚え、出せなければ範囲を変えずに「出せる問題がありませんでした」を出す）。
 *   前は `/read/grammar/today?text=` だった（今もその経路は `/read/grammar` へ移る）。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { listTextScopes, loadAuxManifest, readLastText } from "@/lib/kobun/todayGrammarData";
import { DOJO_HOME_TEXT as T, groupTextScopes, type TextScope as Scope } from "@/lib/kobun/dojoHomeView";
import { DOJO_QUIZ_PATH } from "@/lib/kobun/dojoRange";

const ROW_CLASS = "w-full text-left flex items-center gap-3 bg-rw-paper border-2 rounded-xl px-3.5 py-2.5 hover:border-rw-ink transition-colors";

function RowInner({ s }: { s: Scope }) {
  return (
    <>
      <span className="flex-1 min-w-0 text-sm font-extrabold leading-snug text-rw-ink">{s.title}</span>
      <span className="text-[11px] font-bold text-rw-ink-soft whitespace-nowrap flex-shrink-0">{T.sheetCount(s.count)}</span>
      <span className="text-rw-ink-soft text-sm flex-shrink-0">▸</span>
    </>
  );
}

/** 押すと onPick（問題の画面の範囲のシートなど） */
function ScopeRow({ s, current, onPick }: { s: Scope; current: boolean; onPick: (s: Scope) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(s)}
      aria-pressed={current}
      className={ROW_CLASS}
      style={{ borderColor: current ? "var(--rw-primary)" : "var(--rw-rule)" }}
    >
      <RowInner s={s} />
    </button>
  );
}

/** 押すと問題の画面へ（onPick を渡さないとき） */
function ScopeLink({ s, onClose }: { s: Scope; onClose: () => void }) {
  return (
    <Link to={`${DOJO_QUIZ_PATH}?text=${encodeURIComponent(s.textId)}`} onClick={onClose} className={ROW_CLASS} style={{ borderColor: "var(--rw-rule)" }}>
      <RowInner s={s} />
    </Link>
  );
}

/**
 * 公開中の教材の一覧（読み込み・失敗・空も含む）。出たときに読む（目録は覚えてあるので、2回目からは通信しない）。
 * onPick を渡すと行はボタン（押すと onPick）。渡さないと行は問題の画面へのリンク（押すと onClose も呼ぶ）。
 * current＝いま範囲になっている教材（枠を主の色にする）。
 */
export function TextScopeList({ onPick, onClose, current }: { onPick?: (s: Scope) => void; onClose?: () => void; current?: string | null }) {
  const [list, setList] = useState<Scope[] | null>(null);
  // 目録の教材の並び（作品のまとまりを目録の順に並べる。listTextScopes は前に選んだ教材を先頭へ移して返すため。F2 の V-2）
  const [order, setOrder] = useState<string[] | undefined>(undefined);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    // 目録は listTextScopes の中でも読んで覚えてあるので、ここで重ねて通信はしない
    Promise.all([listTextScopes(), loadAuxManifest().then((m) => Object.keys(m.texts)).catch(() => undefined)])
      .then(([l, o]) => {
        if (cancelled) return;
        setOrder(o);
        setList(l);
      })
      .catch((e) => {
        console.warn("[dojo] text scopes load failed:", e);
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retry = useCallback(() => {
    setList(null);
    setReloadKey((k) => k + 1);
  }, []);

  const grouped = useMemo(() => (list ? groupTextScopes(list, readLastText(), order) : null), [list, order]);
  const close = onClose ?? (() => {});
  const row = (s: Scope) =>
    onPick ? <ScopeRow key={s.textId} s={s} current={s.textId === current} onPick={onPick} /> : <ScopeLink key={s.textId} s={s} onClose={close} />;

  if (error) {
    return (
      <div className="text-center py-6">
        <p className="text-sm font-black text-rw-ink">{T.loadError}</p>
        <p className="text-xs text-rw-ink-soft mt-1">{T.loadErrorSub}</p>
        <button type="button" onClick={retry} className="mt-4 px-4 py-2.5 border-2 border-rw-ink rounded-xl text-[14px] font-black text-rw-ink">
          {T.retry}
        </button>
      </div>
    );
  }
  if (!grouped) return <p className="text-sm text-rw-ink-soft py-6 text-center">{T.loading}</p>;
  if (!grouped.last && grouped.groups.length === 0) return <p className="text-sm font-black text-rw-ink py-6 text-center">{T.sheetEmpty}</p>;
  return (
    <div className="space-y-4">
      {grouped.last && (
        <section>
          <h3 className="text-[11px] font-black text-rw-ink-soft tracking-wider mb-1.5">{T.sheetLast}</h3>
          {row(grouped.last)}
        </section>
      )}
      {grouped.groups.map((g) => (
        <section key={g.source ?? ""}>
          {g.source && <h3 className="text-[11px] font-black text-rw-ink-soft tracking-wider mb-1.5">{g.source}</h3>}
          <div className="flex flex-col gap-1.5">{g.items.map(row)}</div>
        </section>
      ))}
    </div>
  );
}

/**
 * 教材で絞るシート（一覧の画面の「📚 教材で絞る」が開く）。
 * onPick を渡すと、教材を押したときに onPick（そのあと閉じる）。渡さないと問題の画面 `/read/grammar?text=<教材ID>` へ行く。
 */
export function TextScopeSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick?: (s: Scope) => void }) {
  // Esc で閉じる
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const pick = onPick
    ? (s: Scope) => {
        onPick(s);
        onClose();
      }
    : undefined;
  return createPortal(
    <div className="quiz-big fixed inset-0 z-[70] flex items-end justify-center sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label={T.sheetTitle}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="relative w-full max-w-md bg-rw-paper rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[85vh] flex flex-col animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-rw-rule">
          <span className="text-[13px] font-black text-rw-ink">{T.sheetTitle}</span>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-rw-rule/40 text-rw-ink-soft" aria-label={T.sheetClose}>
            ✕
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 bg-rw-bg">
          <TextScopeList onPick={pick} onClose={onClose} />
        </div>

        <div className="px-4 pt-2 pb-4 border-t border-rw-rule">
          <button
            type="button"
            onClick={onClose}
            className="block w-full text-center font-bold py-3 px-4 rounded-full bg-rw-paper text-rw-ink border-2 border-rw-rule hover:bg-rw-primary-soft transition-colors"
          >
            {T.sheetClose}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default TextScopeSheet;
