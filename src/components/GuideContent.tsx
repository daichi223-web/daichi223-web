// 読解ガイドの本文（見出し・表・番号・箇条書き）。分け方は lib/guideBlocks.ts
import { useMemo } from "react";
import { parseGuideContent, type GuideBlock } from "@/lib/guideBlocks";

/** 3列までは表。4列以上はスマホの幅に入らないので、1行を1枚にして「列の名前：中身」で並べる */
function GuideTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  if (headers.length > 3)
    return (
      <div className="rounded-xl border-2 border-rw-ink bg-rw-paper overflow-hidden divide-y divide-rw-rule">
        {rows.map((row, i) => (
          <div key={i} className="px-3 py-2.5">
            <div className="font-bold text-rw-ink">{row[0]}</div>
            <dl className="mt-1 grid grid-cols-[6.5em_1fr] gap-x-2 gap-y-1 text-[13px]">
              {headers.slice(1).map((h, j) => (
                <div key={j} className="contents">
                  <dt className="text-rw-ink-soft">{h}</dt>
                  <dd className="text-rw-ink/80">{row[j + 1]}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    );
  return (
    <div className="overflow-hidden rounded-xl border-2 border-rw-ink bg-rw-paper">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-rw-primary-soft text-rw-primary">
            {headers.map((h, i) => (
              <th key={i} className="text-left px-2.5 py-2 font-black text-[11px]">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-rw-rule align-top">
              {row.map((c, j) => (
                <td key={j} className={`px-2.5 py-2 ${j ? "text-rw-ink/80" : "font-bold text-rw-ink min-w-[5.5em]"}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Block({ b }: { b: GuideBlock }) {
  if (b.kind === "heading") return <h3 className="pt-2 text-[15px] font-black text-rw-ink">{b.text}</h3>;
  if (b.kind === "table") return <GuideTable headers={b.headers} rows={b.rows} />;
  if (b.kind === "item")
    return (
      <div className={`flex gap-1.5 ${b.depth ? "pl-5" : ""}`}>
        <span className="shrink-0 font-bold text-rw-ink-soft">{b.mark}</span>
        <p className="flex-1 min-w-0 whitespace-pre-wrap">{b.text}</p>
      </div>
    );
  return <p>{b.text}</p>;
}

export function GuideContent({ content }: { content: string[] }) {
  const blocks = useMemo(() => parseGuideContent(content), [content]);
  return (
    <div className="space-y-3 text-sm text-rw-ink/80" style={{ lineHeight: 1.8 }}>
      {blocks.map((b, i) => (
        <Block key={i} b={b} />
      ))}
    </div>
  );
}
