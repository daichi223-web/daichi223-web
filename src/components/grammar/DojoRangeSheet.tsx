/**
 * 文法道場の範囲を選ぶシート（2026-12-14。入口の改訂 S2 の X2。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S2_sugu-mondai-sekkei.md 3.8）。
 *
 * 単語の範囲のシート（src/components/RangeBlockPicker.tsx）と同じ見た目と操作にそろえた：
 * - 見出し「範囲を選ぶ（いま 〇〇）」と ✕。下からのシート（スマホ）／中央（広い画面）。
 * - タブ「単元」：幅（1単元・分野・全部）を選ぶと区切りが並ぶ。区切りを1つ押すと決まって閉じる。「全部」はその場で決まる。
 *   「▸ 単元を「ここからここまで」で指定」を開くと、はじめ・おわりの単元の選択欄と「この範囲にする」。
 *   単元には進み（✓＝ひととおり済み、n/m＝記録のある数／候補の数）を付ける。
 * - タブ「教材（考査の前に）」：教材で絞るシートの一覧（TextScopeList）をそのまま使う。
 * - 閉じる操作は教材で絞るシートと同じ（背景・✕・Esc・下の「閉じる」）。
 * RangeBlockPicker は番号の範囲だけを扱う（区切りの文字に単元名を入れる口が無い）ので、単語の部品は変えずに見た目を写した。
 * 区切りの組み立て（sheetGroups ほか）は DOM に依存しない純関数で、src/tests/dojoQuizView.test.ts が確かめる。
 */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { TextScopeList } from "@/components/grammar/TextScopeSheet";
import { TODAY_GRAMMAR_TEXT as T } from "@/lib/kobun/todayGrammar";
import { dojoRangeCtx, fieldBlocks, rangeWidthOf, type DojoFieldBlock, type DojoRange } from "@/lib/kobun/dojoRange";
import { topicMetaFromIndex } from "@/lib/kobun/grammarTopicMeta";

// ---------------------------------------------------------------------------
// 純関数（画面から切り出した決め方）

export type SheetTab = "units" | "text";
/** シートの幅（単語の 10語・20語・50語・全部 に当たる） */
export type SheetWidth = "unit" | "field" | "all";
export type TopicProgress = Record<string, { seen: number; total: number }>;

/** 単元の分野（同梱の単元の索引から。通信しない） */
export const categoryOfTopic = (id: string): string | undefined => topicMetaFromIndex(id)?.category;
export const titleOfTopic = (id: string): string | undefined => topicMetaFromIndex(id)?.title;

/** 2つの範囲が同じか */
export function sameDojoRange(a: DojoRange, b: DojoRange): boolean {
  return dojoRangeCtx(a) === dojoRangeCtx(b);
}

/** シートを開いたときのタブ（教材の範囲なら教材のタブ） */
export function initialSheetTab(range: DojoRange, want?: SheetTab): SheetTab {
  return want ?? (range.kind === "text" ? "text" : "units");
}

/**
 * シートを開いたときの幅（単語の initialWidth と同じ考え方）：分野なら分野、それ以外（1単元・全部・はじめ〜おわり・教材）は
 * いちばん狭い1単元で、単元の一覧を最初から開いて出す。全部のときに何も並ばなかったのを、2026-12-15 先生の指示
 * 「範囲を選ぶで単元は最初から開いておいていい」でやめた。
 */
export function initialSheetWidth(range: DojoRange, fields: readonly DojoFieldBlock[]): SheetWidth {
  const w = rangeWidthOf(range, fields);
  if (w === "field") return "field";
  return "unit";
}

/** 単元の進みの印：候補が無い・まだ1つも解いていない＝なし、全部解いた＝✓、途中＝n/m */
export function progressMark(p: { seen: number; total: number } | undefined): string {
  if (!p || p.total <= 0 || p.seen <= 0) return "";
  if (p.seen >= p.total) return "✓";
  return `${p.seen}/${p.total}`;
}

export interface SheetBlock {
  key: string;
  label: string;
  /** 右に添える小さな字（分野＝単元の数か ✓、単元＝進みの印） */
  mark: string;
  range: DojoRange;
  current: boolean;
}

export interface SheetGroup {
  /** 区切りの見出し（1単元のときの分野名。無ければ出さない） */
  heading?: string;
  blocks: SheetBlock[];
}

/**
 * 幅ごとの区切りの一覧。topics は問題のある単元の並び（plan.topics。届く前は並び順の文法の単元）。
 * - 分野：分野ごとに1つ。字は分野名、印は単元の数（全部の単元がひととおり済みなら ✓）
 * - 1単元：分野の見出しの下に単元を並べる（分野の分からない単元は最後に見出し無しで）。印は progressMark
 * - 全部：区切りは無い（幅の「全部」を押した時点で決まる）
 */
export function sheetGroups(
  width: SheetWidth,
  topics: readonly string[],
  current: DojoRange,
  opts?: { progress?: TopicProgress; categoryOf?: (id: string) => string | undefined; titleOf?: (id: string) => string | undefined },
): SheetGroup[] {
  const categoryOf = opts?.categoryOf ?? categoryOfTopic;
  const titleOf = opts?.titleOf ?? titleOfTopic;
  const progress = opts?.progress;
  const fields = fieldBlocks(topics, categoryOf);
  if (width === "all") return [];
  if (width === "field") {
    return [
      {
        blocks: fields.map((f) => {
          const inField = topics.filter((t) => categoryOf(t) === f.label);
          const done = !!progress && inField.length > 0 && inField.every((t) => progressMark(progress[t]) === "✓");
          const range: DojoRange = { kind: "units", from: f.from, to: f.to };
          return { key: `f:${f.label}`, label: f.label, mark: done ? "✓" : String(inField.length), range, current: sameDojoRange(range, current) };
        }),
      },
    ];
  }
  const unitBlock = (t: string): SheetBlock => {
    const range: DojoRange = { kind: "units", from: t, to: t };
    return { key: `u:${t}`, label: titleOf(t) || t, mark: progressMark(progress?.[t]), range, current: sameDojoRange(range, current) };
  };
  const groups: SheetGroup[] = fields.map((f) => ({ heading: f.label, blocks: topics.filter((t) => categoryOf(t) === f.label).map(unitBlock) }));
  const rest = topics.filter((t) => !categoryOf(t));
  if (rest.length) groups.push({ blocks: rest.map(unitBlock) });
  return groups.filter((g) => g.blocks.length > 0);
}

/** 「ここからここまで」の範囲（並びの後ろの単元をはじめに選んだときは入れ替える）。知らない単元なら null */
export function customDojoRange(from: string, to: string, topics: readonly string[]): DojoRange | null {
  const a = topics.indexOf(from);
  const b = topics.indexOf(to);
  if (a < 0 || b < 0) return null;
  return a <= b ? { kind: "units", from, to } : { kind: "units", from: to, to: from };
}

/** 「ここからここまで」の選択欄の始めの値（今の範囲が単元の範囲ならその両端、ほかは最初と最後の単元） */
export function initialCustomEnds(range: DojoRange, topics: readonly string[]): { from: string; to: string } {
  const first = topics[0] ?? "";
  const last = topics[topics.length - 1] ?? "";
  if (range.kind === "units" && topics.includes(range.from) && topics.includes(range.to)) return { from: range.from, to: range.to };
  return { from: first, to: last };
}

// ---------------------------------------------------------------------------
// 画面

export interface DojoRangeSheetProps {
  open: boolean;
  initialTab?: SheetTab;
  range: DojoRange;
  /** いまの範囲の表示名（見出しの「いま 〇〇」） */
  label: string;
  /** 問題のある単元の並び（plan.topics。届く前は DOJO_RANGE_TOPICS） */
  topics: readonly string[];
  progress?: TopicProgress;
  /** 範囲を選んだ（教材のときは題名も渡す）。閉じるのはシートが行う */
  onPick: (r: DojoRange, textTitle?: string) => void;
  onClose: () => void;
}

const PILL = "px-3 py-1 rounded-full border-2 text-[12px] font-bold";
const pillStyle = (active: boolean) => ({
  borderColor: active ? "var(--rw-primary)" : "var(--rw-rule)",
  background: active ? "var(--rw-primary-soft)" : "transparent",
  color: active ? "var(--rw-primary)" : "var(--rw-ink-soft)",
});
const blockStyle = (cur: boolean) => ({
  borderColor: cur ? "var(--rw-primary)" : "var(--rw-rule)",
  background: cur ? "var(--rw-primary)" : "var(--rw-bg)",
  color: cur ? "#fff" : "var(--rw-ink)",
});
const SELECT = "flex-1 min-w-0 px-2 py-1.5 rounded-lg border-2 border-rw-rule bg-rw-bg text-rw-ink text-[13px] font-bold";

export function DojoRangeSheet({ open, initialTab, range, label, topics, progress, onPick, onClose }: DojoRangeSheetProps) {
  const fields = useMemo(() => fieldBlocks(topics, categoryOfTopic), [topics]);
  const [tab, setTab] = useState<SheetTab>(() => initialSheetTab(range, initialTab));
  const [width, setWidth] = useState<SheetWidth>(() => initialSheetWidth(range, fields));
  const [fine, setFine] = useState(false);
  const [ends, setEnds] = useState(() => initialCustomEnds(range, topics));

  // 開いたときの範囲でタブ・幅・選択欄を決め直す。Esc で閉じる
  useEffect(() => {
    if (!open) return;
    setTab(initialSheetTab(range, initialTab));
    setWidth(initialSheetWidth(range, fields));
    setEnds(initialCustomEnds(range, topics));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // 開いたときの値で決める
  }, [open]);

  const groups = useMemo(() => sheetGroups(width, topics, range, { progress }), [width, topics, range, progress]);

  if (!open) return null;

  const pick = (r: DojoRange, textTitle?: string) => {
    onPick(r, textTitle);
    onClose();
  };
  const custom = customDojoRange(ends.from, ends.to, topics);
  const widths: { w: SheetWidth; text: string }[] = [
    { w: "unit", text: T.widthUnit },
    { w: "field", text: T.widthField },
    { w: "all", text: T.widthAll },
  ];

  return createPortal(
    <div className="quiz-big fixed inset-0 z-[70] flex items-end justify-center sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label={T.sheetTitle(label)}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="relative w-full max-w-md bg-rw-paper rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[85vh] flex flex-col animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2 border-b border-rw-rule">
          <span className="text-[13px] font-black text-rw-ink min-w-0 truncate">{T.sheetTitle(label)}</span>
          <button type="button" onClick={onClose} className="shrink-0 w-8 h-8 rounded-full bg-rw-rule/40 text-rw-ink-soft" aria-label={T.sheetClose}>
            ✕
          </button>
        </div>

        <div className="flex gap-2 px-4 pt-3" role="tablist">
          {(["units", "text"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={PILL} style={pillStyle(tab === t)}>
              {t === "units" ? T.tabUnits : T.tabText}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
          {tab === "text" ? (
            <TextScopeList current={range.kind === "text" ? range.textId : null} onPick={(s) => pick({ kind: "text", textId: s.textId }, s.title)} />
          ) : (
            <div className="space-y-3">
              <div>
                <div className="text-[11px] font-bold text-rw-ink-soft mb-1">{T.widthHead}</div>
                <div className="flex gap-2 flex-wrap" role="group" aria-label={T.widthHead}>
                  {widths.map(({ w, text }) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => (w === "all" ? pick({ kind: "all" }) : setWidth(w))}
                      aria-pressed={w === width}
                      className={PILL}
                      style={pillStyle(w === width)}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>

              {groups.map((g, gi) => (
                <div key={g.heading ?? `g${gi}`}>
                  {g.heading && <div className="text-[11px] font-black text-rw-ink-soft tracking-wider mb-1">{g.heading}</div>}
                  <div className={`grid ${width === "field" ? "grid-cols-3" : "grid-cols-2"} gap-1.5`} role="group" aria-label={g.heading ?? T.widthHead}>
                    {g.blocks.map((b) => (
                      <button
                        key={b.key}
                        type="button"
                        onClick={() => pick(b.range)}
                        aria-pressed={b.current}
                        className="flex items-center justify-between gap-1 py-2 px-2 rounded-lg border-2 text-[12px] font-bold text-left leading-snug"
                        style={blockStyle(b.current)}
                      >
                        <span className="min-w-0">{b.label}</span>
                        {b.mark && <span className="shrink-0 text-[10px] font-black opacity-80">{b.mark}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <div className="pt-1 border-t border-rw-rule">
                <button type="button" onClick={() => setFine((v) => !v)} className="text-[12px] font-bold text-rw-ink-soft py-1" aria-expanded={fine}>
                  {fine ? "▾" : "▸"} {T.customToggle}
                </button>
                {fine && (
                  <div className="mt-1 space-y-2">
                    {(["from", "to"] as const).map((end) => (
                      <label key={end} className="flex items-center gap-2">
                        <span className="w-12 shrink-0 text-[11px] font-bold text-rw-ink-soft">{end === "from" ? T.customFrom : T.customTo}</span>
                        <select value={ends[end]} onChange={(e) => setEnds((v) => ({ ...v, [end]: e.target.value }))} className={SELECT}>
                          {topics.map((t) => (
                            <option key={t} value={t}>
                              {titleOfTopic(t) || t}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                    <button
                      type="button"
                      disabled={!custom}
                      onClick={() => custom && pick(custom)}
                      className="w-full py-2 rounded-full border-2 border-rw-primary text-rw-primary text-[13px] font-black disabled:opacity-40"
                    >
                      {T.customApply}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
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

export default DojoRangeSheet;
