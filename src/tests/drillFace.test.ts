import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { drillFace } from "@/lib/quiz/drillFace";

// 文法のドリルの問いを、単語クイズと同じ「指示文・見出し」に分ける（2026-12-16）
describe("文法の問いの見せ方", () => {
  const face = (prompt: string, context?: string) => drillFace({ prompt, context, topicId: "shikibetsu-ni" });
  it("見出しと指示文に分ける", () => {
    expect(face("「散りにけり」と「見るに涙落つ」。完了の「に」はどちら？")).toEqual({ instruction: "完了の「に」はどちら？", heads: ["散りにけり", "見るに涙落つ"] });
    expect(face("この文の「けり」の意味は？", "x")).toEqual({ instruction: "この語の、この文での意味を選ぼう", heads: ["けり"] });
    expect(face("この「なき」（形容詞）の活用形は？", "x")).toEqual({ instruction: "この語の、この文での活用形を選ぼう", heads: ["なき"], note: "形容詞" });
    expect(face("「花なむ咲く」の「なむ」の正体は？")).toEqual({ instruction: "「なむ」の正体を選ぼう", heads: ["花なむ咲く"] });
    expect(face("この「ね」は打消「ず」の何形？", "x")).toEqual({ instruction: "打消「ず」の何形かを選ぼう", heads: ["ね"] });
    expect(face("傍線部の助動詞「らむ」の文法的意味として最も適当なものを選べ。", "x")).toEqual({ instruction: "この語の、この文での文法的意味を選ぼう", lead: "助動詞", heads: ["らむ"] });
    expect(face("傍線部「思ひ出でられけむ」の中の二つ目の助動詞「られ」の文法的意味として最も適当なものを選べ。", "x"))
      .toEqual({ instruction: "この中の二つ目の助動詞「られ」の文法的意味を選ぼう", heads: ["思ひ出でられけむ"] });
    expect(face("【　】（過去「き」を含む文節）はどう訳すか。", "【ありし】人")).toEqual({ instruction: "印のついた部分の訳を選ぼう", heads: ["ありし"], note: "過去「き」を含む文節" });
  });
  it("形に合わない問題文はそのまま", () => {
    expect(face("四段活用の未然形は何段の音になる？")).toEqual({ heads: [], question: "四段活用の未然形は何段の音になる？" });
  });
  it("seeds の全部の問題で、問いが出て、「 」の中身を落とさない", () => {
    let n = 0;
    for (const f of fs.readdirSync("supabase/seeds").filter((x) => /^grammar-.*\.json$/.test(x))) {
      const d = JSON.parse(fs.readFileSync(`supabase/seeds/${f}`, "utf8"));
      for (const r of (Array.isArray(d) ? d : d.drills ?? []) as { prompt?: string; context?: string; topic_id?: string }[]) {
        if (!r.prompt) continue;
        n++;
        const x = drillFace({ prompt: r.prompt, context: r.context, topicId: r.topic_id });
        const shown = [x.instruction, x.lead, ...x.heads, x.note, x.question].filter(Boolean).join("");
        expect(Boolean(x.instruction) !== Boolean(x.question), r.prompt).toBe(true);
        for (const q of r.prompt.match(/「[^」]+」/g) ?? []) expect(shown, r.prompt).toContain(q.slice(1, -1));
      }
    }
    expect(n).toBeGreaterThan(1000);
  });
});
