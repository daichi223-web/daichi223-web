/**
 * 助動詞の意味のカードの答え合わせの「意味の吹き出し」（2026-12-15。文法道場 K1。組み立て = src/lib/kobun/auxExplainGroups.ts）。
 *
 * 吹き出しの中に、その語（む・むず、らむ、けむ は文末・文中の側）の意味をすべて名前で並べる。
 * 「この文」「あなたの答え」の意味は最初から開き、ほかは名前と「▸」で、押すと開く（もう一度押すと閉じる）。
 * 開いた中身：短い見分け方（太字の1行）→ この文の決め手（「この文」の意味だけ）→ 「くわしく ▸」。
 * 長い見分け方（例文集の decider_rule を1文ずつの箇条）は、意味ごとの「くわしく」を押すと開く（最初は閉じる。7回目の画面確認 V6
 * 「けり の不正解で吹き出し1つが約1200px」を受けた主担当の決定）。「くわしく」のボタンも意味のトグルと同じ決まりを守る。
 * 選んだ答えがその語の意味に無いときは、見出しのすぐ下に1行（notice）。
 *
 * トグル（2026-12-15 先生の指摘「トグルを開こうとして次に行ってしまわないか？」）：
 * - ボタンは click の伝播を止める（stopPropagation）。押せる高さは 44px 以上。aria-expanded を付ける
 * - この部品は ChatFeedback の外（ChatRow）に置く。答え合わせを押すと次へ進む画面（canAdvance が true＝DrillSession・
 *   読解テスト・単語クイズ）では使わない。AuxCardSession（canAdvance が false、進むのは下の「つぎへ」だけ）で使う
 * 開いた・閉じたは部品の中で持つ。問題が変わったら、呼ぶ側が key を変えて作り直す（最初の開き方に戻す）。
 *
 * 使う所：AuxCardSession.tsx だけ（2026-12-15 K1 段B でつないだ。「くわしく」Kuwashiku の代わり）。
 */
import { useState } from "react";
import type { AuxExplainBalloon, AuxExplainBody, AuxExplainMeaning } from "@/lib/kobun/auxExplainGroups";
import { AUX_EXPLAIN_HEADINGS } from "@/lib/kobun/auxExplainGroups";
import { TODAY_GRAMMAR_TEXT as T } from "@/lib/kobun/todayGrammar";
import { DeciderTypeTag } from "@/components/kobun/DeciderTypeTag";
import { ChatRow, CHAT_AVATAR_PX } from "@/components/quiz/ChatRow";
import { FaceAvatar } from "@/components/noble/FaceAvatar";
import type { TeacherMeta } from "@/lib/teachers";

/** トグルの押せる高さ（指で押しやすい最小） */
const TOGGLE_MIN_PX = 44;

/** 意味の行頭の丸（今の意味は塗る。ChatFeedback の SenseDot と同じ見た目） */
function SenseDot({ current }: { current: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="shrink-0 mt-[0.2em] w-[1em] h-[1em] rounded-full border-2"
      style={{
        borderColor: current ? "var(--rw-primary)" : "var(--rw-ink-soft)",
        background: current ? "var(--rw-primary)" : "transparent",
      }}
    />
  );
}

/** 「この文」「あなたの答え」の印（ChatFeedback の印と同じ見た目） */
function Marks({ current, chosen }: { current?: boolean; chosen?: boolean }) {
  return (
    <>
      {current && (
        <span
          className="ml-1.5 inline-block px-1.5 py-px rounded-full text-[10px] font-black align-[0.1em]"
          style={{ background: "var(--rw-primary)", color: "var(--rw-paper)" }}
        >
          {T.markCurrent}
        </span>
      )}
      {chosen && (
        <span
          className="ml-1.5 inline-block px-1.5 py-px rounded-full text-[10px] font-black align-[0.1em] border"
          style={{ borderColor: "var(--rw-ng)", color: "var(--rw-ng)", background: "var(--rw-paper)" }}
        >
          {T.markChosen}
        </span>
      )}
    </>
  );
}

/**
 * 押すと開閉するボタンの共通の決まり（伝播を止める・44px 以上・aria-expanded）。
 * 答え合わせを押すと次へ進む仕組みの中に置かれても、次へ進まないように伝播を止める。
 */
function toggleProps(open: boolean, onToggle: () => void) {
  return {
    type: "button" as const,
    "aria-expanded": open,
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onToggle();
    },
    style: { minHeight: TOGGLE_MIN_PX },
  };
}

/**
 * 開いた中身：短い見分け方 → この文の決め手（「この文」の意味だけ）。長い見分け方は「くわしく」を開いたときだけ（最後）。
 * 決め手は枠と小見出しの行をやめ、小見出しを要約文の頭に置いて1かたまりにした（吹き出しを短くするため。V6 のあと）。
 */
function MeaningBody({ body, detail }: { body: AuxExplainBody; detail: boolean }) {
  return (
    <div className="mt-0.5 mb-1 ml-[1.5em] space-y-1">
      {body.short && (
        <p className="text-[12.5px] leading-snug font-black">
          <DeciderTypeTag type={body.short.type} strong />
          {body.short.text}
        </p>
      )}
      {body.decider && (
        <div className="border-l-2 border-rw-rule pl-2 text-[12px] leading-snug">
          <p>
            <span className="mr-1 text-[10.5px] font-black text-rw-ink-soft tracking-wider">{AUX_EXPLAIN_HEADINGS.decider}</span>
            <DeciderTypeTag type={body.decider.type} strong />
            {body.decider.summary}
          </p>
          {body.decider.cues.map((c, i) => (
            <p key={i} className="mt-0.5">
              <DeciderTypeTag type={c.type} strong />
              {c.text ? <span className="font-bold">「{c.text}」</span> : null}
              {c.note}
            </p>
          ))}
        </div>
      )}
      {detail &&
        body.rules.map((b, i) => (
          <div key={i}>
            {b.sub && <p className="text-[11px] font-bold text-rw-ink-soft">{b.sub}</p>}
            <ul className="list-disc pl-[1.2em] space-y-0.5 text-[12px] leading-relaxed">
              {b.lines.map((s, j) => (
                <li key={j}>{s}</li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}

/**
 * 意味1つの行（中身があればトグルのボタン、無ければ名前だけ）。
 * 開いた意味で長い見分け方があれば、同じ行の右端に「くわしく ▸」のボタン（意味のボタンとは別。入れ子にしない）。
 * 行を増やさずに置くため（V6 のあと）。「くわしく」は意味ごとに別々に開閉し、意味を閉じても覚えている。
 */
function MeaningRow({ m, open, onToggle }: { m: AuxExplainMeaning; open: boolean; onToggle: () => void }) {
  const [detail, setDetail] = useState(false);
  const name = (
    <span className={`text-[13px] ${m.current ? "font-black" : "font-bold"}`}>
      {m.label}
      <Marks current={m.current} chosen={m.chosen} />
    </span>
  );
  if (!m.body) {
    return (
      <li className="flex items-start gap-2 py-1">
        <SenseDot current={m.current} />
        {name}
      </li>
    );
  }
  const hasDetail = m.body.rules.length > 0;
  return (
    <li>
      <div className="flex items-stretch gap-1">
        <button
          {...toggleProps(open, onToggle)}
          className="flex-1 min-w-0 flex items-center gap-2 text-left text-rw-ink rounded-lg hover:bg-rw-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-rw-primary"
        >
          <SenseDot current={m.current} />
          <span className="flex-1 min-w-0">{name}</span>
          <span aria-hidden className="shrink-0 w-4 text-center text-[12px] text-rw-ink-soft">
            {open ? "▾" : "▸"}
          </span>
        </button>
        {open && hasDetail && (
          <button
            {...toggleProps(detail, () => setDetail((v) => !v))}
            className="shrink-0 inline-flex items-center gap-0.5 px-2 rounded-lg border border-rw-rule text-[11px] font-black text-rw-ink-soft hover:bg-rw-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-rw-primary"
          >
            {T.kuwashiku}
            <span aria-hidden className="text-[10px]">
              {detail ? "▾" : "▸"}
            </span>
          </button>
        )}
      </div>
      {open && <MeaningBody body={m.body} detail={detail} />}
    </li>
  );
}

/**
 * 文末・文中の見出し（2026-12-15 先生の指示「文中のむ、文末のむなど、意味の判定に効く観点はもっと目立つ表示にする」）：
 * 「文末」「文中」を色の札で大きく、続けて語と注。この文の「む」がある側の吹き出しには「この文はこちら」。
 */
function SideHeading({ balloon }: { balloon: AuxExplainBalloon }) {
  const word = balloon.side === "end" ? "文末" : "文中";
  const rest = balloon.heading.startsWith(`${word}の`) ? balloon.heading.slice(word.length + 1) : balloon.heading;
  const here = balloon.meanings.some((m) => m.current);
  return (
    <div className="flex items-center flex-wrap gap-x-1.5 gap-y-1">
      <span
        className="px-2.5 py-1 rounded-md text-[15px] font-black leading-none"
        style={{ background: here ? "var(--rw-primary)" : "var(--rw-ink)", color: "var(--rw-paper)" }}
      >
        {word}
      </span>
      <span className="text-[15px] font-black text-rw-ink leading-snug">{rest}</span>
      {here && (
        <span className="text-[11px] font-black leading-none px-1.5 py-[3px] rounded-full border-2" style={{ borderColor: "var(--rw-primary)", color: "var(--rw-primary)" }}>
          {T.sideHere}
        </span>
      )}
    </div>
  );
}

/** 吹き出し1つ */
function Balloon({ balloon }: { balloon: AuxExplainBalloon }) {
  const [open, setOpen] = useState<Set<number>>(() => new Set(balloon.meanings.filter((m) => m.open).map((m) => m.index)));
  const toggle = (k: number) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  return (
    <div>
      {balloon.side === "all" ? (
        <p className="text-[11px] font-black text-rw-ink-soft tracking-wider">{balloon.heading}</p>
      ) : (
        <SideHeading balloon={balloon} />
      )}
      {balloon.notice && (
        <p className="mt-0.5 text-[12px] font-bold leading-snug" style={{ color: "var(--rw-ng)" }}>
          {balloon.notice}
        </p>
      )}
      {!balloon.headingOnly && (
        <ul className="mt-0.5">
          {balloon.meanings.map((m) => (
            <MeaningRow key={m.index} m={m} open={open.has(m.index)} onToggle={() => toggle(m.index)} />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * 語1つ分の意味の吹き出し（む・むず、らむ、けむ は2つ、ほかは1つ）。先生の吹き出しの見た目（ChatRow）。
 * 下に「つぎへ」が来るときは、呼ぶ側で間をあける。
 */
export function AuxMeaningGroups({
  balloons,
  teacher,
  teacherSrc,
}: {
  balloons: AuxExplainBalloon[];
  teacher: TeacherMeta;
  teacherSrc: string;
}) {
  if (!balloons.length) return null;
  return (
    <div className="mt-2.5 flex flex-col gap-2.5">
      {balloons.map((b, i) => (
        <ChatRow
          key={`${b.side}-${i}`}
          side="teacher"
          name={teacher.name}
          avatar={<FaceAvatar src={teacherSrc} size={CHAT_AVATAR_PX} alt={teacher.name} className="mt-4" />}
        >
          <Balloon balloon={b} />
        </ChatRow>
      ))}
    </div>
  );
}

export default AuxMeaningGroups;
