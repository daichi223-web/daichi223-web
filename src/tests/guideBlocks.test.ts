import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { GUIDE_SECTION_KEYS, parseGuideContent, type GuideBlock } from "@/lib/guideBlocks";

const strings = (b: GuideBlock) =>
  b.kind === "table" ? [...b.headers, ...b.rows.flat()] : b.kind === "item" ? [b.mark, b.text] : [b.text];

type Guide = { sections: Record<string, { content?: string[] }> };
const guides = fs
  .readdirSync("public/guides")
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({ f, d: JSON.parse(fs.readFileSync(`public/guides/${f}`, "utf8")) as Guide }));

describe("読解ガイドの本文", () => {
  it("番号は書いてあるとおりに出す（5. から始まっても 1. にしない）", () => {
    expect(parseGuideContent(["### 文法", "5. 掛詞: 橋\n6. 縁語: 渡す\n   - 例"])).toEqual([
      { kind: "heading", text: "文法" },
      { kind: "item", mark: "5.", text: "掛詞: 橋", depth: 0 },
      { kind: "item", mark: "6.", text: "縁語: 渡す", depth: 0 },
      { kind: "item", mark: "・", text: "例", depth: 1 },
    ]);
  });

  it("表は空欄があっても列をずらさない", () => {
    expect(parseGuideContent(["| 人物 | 読み | 説明 |\n|:--|:--|:--|\n| 作者 |  | 筆者 |"])).toEqual([
      { kind: "table", headers: ["人物", "読み", "説明"], rows: [["作者", "", "筆者"]] },
    ]);
  });

  it("vault の置き場所は出さない。文の途中の → は残す", () => {
    expect(
      parseGuideContent([
        "### 系譜",
        "> 詳細は 50-解説/藤原氏系譜・50-解説/時代別人物関係 を参照",
        "### 文法",
        "6. 同格の「の」。→ 20-文法/古文文法/助詞-格助詞",
        "- 「書きつく」→ 作者が書きつける",
      ]),
    ).toEqual([
      { kind: "heading", text: "文法" },
      { kind: "item", mark: "6.", text: "同格の「の」。", depth: 0 },
      { kind: "item", mark: "・", text: "「書きつく」→ 作者が書きつける", depth: 0 },
    ]);
  });

  it("全部のガイドで、記号も vault の置き場所も残らず、表の列がそろう", () => {
    const bad: string[] = [];
    for (const { f, d } of guides)
      for (const s of Object.values(d.sections))
        for (const b of parseGuideContent(s.content ?? [])) {
          if (b.kind === "table" && b.rows.some((r) => r.length !== b.headers.length)) bad.push(`${f} 列 ${b.headers}`);
          for (const t of strings(b)) if (/^\s*(#|>|\||- )|\||\*\*|\d0-(解説|文法)/m.test(t)) bad.push(`${f} ${t}`);
        }
    expect(bad).toEqual([]);
  });

  it("ガイドにある節は、すべて画面に出す（中身は content か items に入れる）", () => {
    const bad: string[] = [];
    for (const { f, d } of guides)
      for (const [k, s] of Object.entries(d.sections))
        if (!(GUIDE_SECTION_KEYS as readonly string[]).includes(k) || !("content" in s || "items" in s)) bad.push(`${f} ${k}`);
    expect(bad).toEqual([]);
  });

  it("本文の文字を落とさない（消すのは記号と vault の置き場所だけ）", () => {
    const only = (t: string) => t.replace(/[\s#>|:・-]/g, "");
    const bad: string[] = [];
    for (const { f, d } of guides)
      for (const s of Object.values(d.sections)) {
        // 下が置き場所だけの見出し（「### 系譜」4本）は、見出しごと出さない
        const all = (s.content ?? []).join("\n").replace(/^### .+\n.*\d0-解説\/.*(?=\n###|$(?![\s\S]))/gm, "");
        const src = all.split("\n").filter((l) => !/\d0-(解説|文法)\//.test(l) || /。→ /.test(l));
        const want = only(src.join("\n").replace(/→ \d0-(解説|文法)\/\S+/g, ""));
        const got = only(parseGuideContent(s.content ?? []).flatMap(strings).join("\n"));
        if (want !== got) bad.push(f);
      }
    expect(bad).toEqual([]);
  });
});
