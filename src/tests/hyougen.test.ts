import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { GrammarDrill } from "@/lib/kobun/types";
import { drillFace } from "@/lib/quiz/drillFace";
import { HYOUGEN_GROUPS, HYOUGEN_SIZE, hyougenLabel, hyougenUnits, nextHyougenRange, pickHyougen } from "@/lib/quiz/hyougen";

type Row = { id: string; topic_id: string; kind: string; prompt: string; context: string | null; choices: string[]; answer: string; explanation: string; ref_heading: string; sort: number };
const rows: Row[] = JSON.parse(fs.readFileSync("public/hyougen/drills.json", "utf8"));
const units = HYOUGEN_GROUPS.flatMap((g) => g.units.map((u) => ({ ...u, group: g.label })));
const topic = (id: string) => JSON.parse(fs.readFileSync(`public/grammar/${id}.json`, "utf8")) as { title: string; category: string; sections: { heading: string; content: string }[] };

describe("表現の問題のデータ（public/hyougen/drills.json）", () => {
  it("id は重ならず、単元は範囲の表と同じ。どの単元にも1回分より多い問題がある", () => {
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    expect([...new Set(rows.map((r) => r.topic_id))].sort()).toEqual(units.map((u) => u.id).sort());
    for (const u of units) expect(rows.filter((r) => r.topic_id === u.id).length, u.id).toBeGreaterThan(HYOUGEN_SIZE);
  });
  it("選択肢は4つで重ならず、正解が入っている。例文には出典がある", () => {
    for (const r of rows) {
      expect(new Set(r.choices).size, r.id).toBe(4);
      expect(r.choices, r.id).toContain(r.answer);
      expect(r.explanation.length, r.id).toBeGreaterThan(10);
      if (r.context) expect(r.context, r.id).toMatch(/（[^（）]+(物語|記|草|集|鏡|子|勝間|寝覚)）$/);
      if (r.prompt.includes("【　】")) expect(r.context, r.id).toMatch(/【.+】/);
    }
  });
  it("説明の節の見出しと、単元の題名・まとまりの名前がそろっている", () => {
    for (const u of units) {
      const t = topic(u.id);
      expect(t.title).toBe(u.title);
      expect(t.category).toBe(u.group);
      const heads = t.sections.map((s) => s.heading);
      const used = new Set(rows.filter((r) => r.topic_id === u.id).map((r) => r.ref_heading));
      expect([...used].sort(), u.id).toEqual([...heads].sort());
    }
  });
});

describe("問いの見せ方（単語クイズと同じ形）", () => {
  const face = (prompt: string, context?: string) => drillFace({ prompt, context, topicId: "kanyou-x" });
  it("見出しと指示文に分ける", () => {
    expect(face("「たとひ〜とも」の意味は？")).toEqual({ instruction: "この表現の意味を選ぼう", heads: ["たとひ〜とも"] });
    expect(face("補助動詞「〜さす」の意味は？（「弾きさす」など）")).toEqual({ instruction: "この表現の意味を選ぼう", lead: "補助動詞", heads: ["〜さす"], note: "「弾きさす」など" });
    expect(face("「などか」「なでふ」「なんぞ」に共通する意味は？")).toEqual({ instruction: "これらの表現に共通する意味を選ぼう", heads: ["などか", "なでふ", "なんぞ"] });
    expect(face("「出家する」の意味になる表現は？")).toEqual({ instruction: "この意味になる表現を選ぼう", heads: ["出家する"] });
  });
  it("例文つきは印の指示文。形に合わない問題文はそのまま", () => {
    expect(face("【　】の語の訳は？（文末をよく見て）", "【いかで】")).toEqual({ instruction: "印のついた語の、この文での訳を選ぼう", heads: ["いかで"], note: "文末をよく見て" });
    expect(face("反語の文は？")).toEqual({ heads: [], question: "反語の文は？" });
  });
  it("全部の問題に問いが出て、【　】は残らない。問題文の（ ）も落とさない", () => {
    for (const r of rows) {
      const f = drillFace({ prompt: r.prompt, context: r.context, topicId: r.topic_id });
      const shown = [f.instruction, f.lead, ...f.heads, f.note, f.question].filter(Boolean).join("");
      expect(Boolean(f.instruction) !== Boolean(f.question), r.id).toBe(true);
      expect(shown, r.id).not.toContain("【");
      const note = /？（(.+)）$/.exec(r.prompt)?.[1];
      if (note) expect(shown, r.id).toContain(note);
      for (const q of r.prompt.match(/「[^」]+」/g) ?? []) expect(shown, r.id).toContain(q.slice(1, -1));
    }
  });
});

describe("範囲", () => {
  it("まとまり・単元を引ける。知らない値は空", () => {
    expect(hyougenUnits("kanyou")).toHaveLength(6);
    expect(hyougenUnits("hyougen-hango").map((u) => u.title)).toEqual(["反語の表現"]);
    expect(hyougenUnits("x")).toEqual([]);
    expect(hyougenUnits(null)).toEqual([]);
    expect(hyougenLabel("fukugou")).toBe("複合表現");
  });
  it("次の範囲へ", () => {
    expect(nextHyougenRange("kanyou")).toBe("fukugou");
    expect(nextHyougenRange("hyougen")).toBeNull();
    expect(nextHyougenRange("kanyou-hojo")).toBe("fukugou-bunmatsu");
    expect(nextHyougenRange("hyougen-kakari")).toBeNull();
  });
});

describe("1回分の選び方", () => {
  const now = new Date("2026-12-15T03:00:00Z");
  const D = (n: number, sort: number) => ({ id: `q${n}`, topicId: "t", kind: "imi", prompt: "", answer: "", explanation: "", sort }) as GrammarDrill;
  const bank = [D(1, 1), D(2, 2), D(3, 101), D(4, 102), D(5, 201), D(6, 202)];
  const srs = (qid: string, next: string) => ({ qid, box: 1, nextReview: next, lastReview: null });
  const ids = (l: GrammarDrill[]) => l.map((d) => d.id).sort();
  it("初めてなら、やさしい順", () => {
    expect(ids(pickHyougen(bank, { stats: [], srs: [] }, { size: 4, now }))).toEqual(["q1", "q2", "q3", "q4"]);
  });
  it("期日の来た問題が先、まだの復習は最後", () => {
    const snap = { stats: [], srs: [srs("q6", "2026-12-14T00:00:00Z"), srs("q1", "2026-12-20T00:00:00Z")] };
    const three = ids(pickHyougen(bank, snap, { size: 3, now }));
    expect(three).toEqual(expect.arrayContaining(["q2", "q6"]));
    expect(three).not.toContain("q1");
    expect(ids(pickHyougen(bank, snap, { size: 5, now }))).not.toContain("q1");
  });
  it("今出したばかりの問題は、足りないときだけ", () => {
    const ex = new Set(["q1", "q2"]);
    expect(ids(pickHyougen(bank, { stats: [], srs: [] }, { size: 4, now, exclude: ex }))).toEqual(["q3", "q4", "q5", "q6"]);
    expect(pickHyougen(bank, { stats: [], srs: [] }, { size: 6, now, exclude: ex })).toHaveLength(6);
  });
});
