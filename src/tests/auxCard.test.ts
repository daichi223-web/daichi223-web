import { describe, it, expect } from "vitest";
import fs from "node:fs";
import type { GrammarDrill, KobunText, TextAnalysis } from "@/lib/kobun/types";
import type { AuxIndexRow, AuxTextFile } from "@/lib/kobun/auxIndexTypes";
import type { ChatBubble } from "@/lib/quiz/chatThread";
import { auxChainCandidates } from "@/lib/kobun/readingTest";
import { AUX_TABLE } from "@/lib/kobun/auxTable";
import { AUX_KEYS, auxKeyFor, auxKeyInfo, meikaiGroupByKey, meikaiGroupOf } from "@/lib/kobun/auxKeys";
import {
  auxCardThread,
  auxInfoFor,
  buildAuxChoices,
  choicesConflict,
  displayRule,
  drillAuxKey,
  partCorrectness,
  questionFromDrill,
  questionFromRow,
  singleMeaningLine,
  type AuxCardQuestion,
  type AuxCardThreadGroup,
} from "@/lib/kobun/auxCard";
import { auxExplainParts, type AuxExplainPart } from "@/lib/kobun/auxExplainGroups";

// 助動詞の意味のカード（文法道場 段階1 W1。設計 S1_sekkei.md 3.4・6.1）

const NEUTRAL = { teacher: "sei" as const, voice: false };
/** 生徒の画面に出さない内部の言い方（「自動詞」は文法用語なので除く） */
const INTERNAL = /明快|例文集|見本|手書き|自動(?!詞)/;

/** 吹き出しの中の文字を全部 */
function bubbleTexts(b: ChatBubble): string[] {
  switch (b.kind) {
    case "answer":
    case "verdict":
    case "text":
    case "selfJudge":
      return [b.text];
    case "senses":
    case "distinguish":
      return b.items.flatMap((it) => [it.label, it.rule ?? "", it.clue ?? "", it.type ?? ""]);
    default:
      return [JSON.stringify(b)];
  }
}
/** ChatFeedback の吹き出しと接続・活用の文 */
function threadTexts(gs: AuxCardThreadGroup[]): string[] {
  return gs.flatMap((g) => [g.lemma, ...g.bubbles.flatMap(bubbleTexts), g.info ?? ""]);
}
/** 意味の吹き出しの文（開いた中身も全部） */
function explainTexts(ps: AuxExplainPart[]): string[] {
  return ps.flatMap((p) =>
    p.balloons.flatMap((b) => [
      b.heading,
      ...b.meanings.flatMap((m) => [
        m.label,
        ...(m.body
          ? [
              m.body.short?.text ?? "",
              ...m.body.rules.flatMap((r) => [r.sub ?? "", r.type, ...r.lines]),
              m.body.decider?.summary ?? "",
              ...(m.body.decider?.cues ?? []).flatMap((c) => [c.text ?? "", c.note]),
            ]
          : []),
      ]),
    ]),
  );
}

// 教材の実データから、自動の問題の行と教材ファイルを作る（索引の生成＝W2 と同じ形の小さな写し）
function load(id: string): { text: KobunText; analysis: TextAnalysis | null } {
  const text = JSON.parse(fs.readFileSync(`public/texts-v3/${id}.json`, "utf8")) as KobunText;
  const ap = `public/analysis/${id}.json`;
  const analysis = fs.existsSync(ap) ? (JSON.parse(fs.readFileSync(ap, "utf8")) as TextAnalysis) : null;
  return { text, analysis };
}
const INDEX = JSON.parse(fs.readFileSync("src/data/textsIndex.json", "utf8")) as { id: string }[];
function autoRows(id: string): { file: AuxTextFile; rows: AuxIndexRow[] } {
  const { text, analysis } = load(id);
  const sentences: Record<string, string> = {};
  for (const s of text.sentences) sentences[s.id] = s.originalText;
  const rows: AuxIndexRow[] = [];
  for (const c of auxChainCandidates(text, analysis)) {
    const t = c.target;
    if (!t || !t.decider) continue;
    const key = auxKeyFor(t.entry, t.meaning);
    if (!key) continue;
    rows.push({
      id: `${id}:${t.tokenId}`,
      src: "auto",
      textId: id,
      sentenceId: c.sentenceId,
      span: c.span,
      spanText: c.spanText,
      parts: [{ form: t.form, key, tokenId: t.tokenId }],
      ...(t.nth ? { nth: t.nth } : {}),
      decider: { type: t.decider.type, summary: t.decider.summary, cues: (t.decider.cues ?? []).map((x) => ({ type: x.type, text: x.text, note: x.note })) },
      ...(t.grammarRefId ? { grammarRefId: t.grammarRefId } : {}),
    });
  }
  return { file: { schema: 1, textId: id, title: text.title, sentences, order: text.sentences.map((s) => s.id), rows }, rows };
}

// ドリルの seed（JSON のもの）
function seedDrills(): GrammarDrill[] {
  const out: GrammarDrill[] = [];
  for (const f of fs.readdirSync("supabase/seeds")) {
    if (!f.endsWith(".json")) continue;
    const d = JSON.parse(fs.readFileSync(`supabase/seeds/${f}`, "utf8")) as unknown;
    if (!Array.isArray(d)) continue;
    for (const x of d as Record<string, unknown>[]) {
      if (typeof x.id !== "string" || typeof x.topic_id !== "string") continue;
      out.push({
        id: x.id,
        topicId: x.topic_id,
        kind: x.kind as GrammarDrill["kind"],
        prompt: String(x.prompt ?? ""),
        context: (x.context as string | null) ?? undefined,
        choices: (x.choices as string[] | null) ?? undefined,
        answer: x.answer as string | string[],
        explanation: String(x.explanation ?? ""),
        sort: (x.sort as number | null) ?? undefined,
      });
    }
  }
  return out;
}

/** 鍵の語の形（その明快の語に当たる AUX_TABLE の行の forms 全部） */
function formsOfKey(key: string): string[] {
  const info = auxKeyInfo(key)!;
  const forms = new Set<string>();
  for (const e of AUX_TABLE) if (meikaiGroupOf(e)?.key === info.group) for (const f of e.forms) forms.add(f);
  return [...forms];
}

describe("buildAuxChoices（自動の問題の選択肢を明快の名前で作る）", () => {
  it("すべての鍵と、その語のすべての形で：正解がちょうど1つ・3つ以上・重ならない・明快の同じ意味が2つ並ばない・並列が入らない", () => {
    let n = 0;
    for (const key of AUX_KEYS) {
      const info = auxKeyInfo(key)!;
      for (const form of formsOfKey(key)) {
        for (const seed of ["a", `t:${key}:${form}`]) {
          const { choices, answerIndex } = buildAuxChoices(key, form, seed);
          n++;
          const tag = `${key} ${form} ${seed} ${JSON.stringify(choices)}`;
          expect(choices.length, tag).toBeGreaterThanOrEqual(3);
          expect(choices.length, tag).toBeLessThanOrEqual(4);
          expect(new Set(choices).size, tag).toBe(choices.length);
          expect(choices.filter((c) => c === info.meaning), tag).toHaveLength(1);
          expect(choices[answerIndex], tag).toBe(info.meaning);
          expect(choicesConflict(info.group, choices), tag).toBe(false);
          expect(choices, tag).not.toContain("並列");
        }
      }
    }
    expect(n).toBeGreaterThan(300);
  });

  it("同じ種なら同じ並び。種が違えば並びが変わりうる", () => {
    const a = buildAuxChoices("jm:beshi-4", "べし", "seed-1");
    expect(buildAuxChoices("jm:beshi-4", "べし", "seed-1")).toEqual(a);
    const orders = new Set(["s1", "s2", "s3", "s4", "s5", "s6"].map((s) => buildAuxChoices("jm:beshi-4", "べし", s).choices.join("|")));
    expect(orders.size).toBeGreaterThan(1);
  });

  it("同じ形のほかの語の意味も誤答の候補になる（に＝ぬ／なり（断定））。鍵が無ければ空", () => {
    const pool = new Set<string>();
    for (let i = 0; i < 30; i++) for (const c of buildAuxChoices("jm:nu-2", "に", `s${i}`).choices) pool.add(c);
    expect(pool.has("断定") || pool.has("存在")).toBe(true);
    expect(buildAuxChoices("jm:mu-5", "む", "s")).toEqual({ choices: [], answerIndex: -1 });
  });

  it("choicesConflict：明快で1つにまとめた意味（婉曲 と 仮定）が並ぶと真", () => {
    expect(choicesConflict("む・むず", ["婉曲", "仮定", "推量", "意志"])).toBe(true);
    expect(choicesConflict("む・むず", ["仮定・婉曲", "推量", "意志", "適当・勧誘"])).toBe(false);
    expect(choicesConflict("けむ", ["過去伝聞", "婉曲", "過去推量"])).toBe(true);
    expect(choicesConflict("まじ", ["禁止", "不適当", "打消推量"])).toBe(true);
  });
});

describe("questionFromRow・questionFromDrill", () => {
  const sample = autoRows(INDEX[0].id);

  it("自動の行から問題を作る。傍線の文字列が合わない行・鍵の無い行は null", () => {
    expect(sample.rows.length).toBeGreaterThan(0);
    const row = sample.rows[0];
    const q = questionFromRow(row, sample.file, "seed")!;
    expect(q.src).toBe("auto");
    expect(q.parts).toEqual(row.parts);
    expect(q.choices[q.answerIndex]).toBe(auxKeyInfo(row.parts[0].key)!.meaning);
    expect(q.sentence!.text.slice(q.sentence!.span[0], q.sentence!.span[1])).toBe(row.spanText);
    expect(q.prompt).toContain(`助動詞「${row.parts[0].form}」`);
    expect(questionFromRow({ ...row, spanText: row.spanText + "×" }, sample.file, "seed")).toBeNull();
    expect(questionFromRow({ ...row, parts: [{ form: "む", key: "jm:mu-5" }] }, sample.file, "seed")).toBeNull();
  });

  it("手書きの行：選択肢は書いたまま。明快の同じ意味が2つ並ぶ問題・正解が鍵と合わない問題は null", () => {
    const base = sample.rows[0];
    const manual: AuxIndexRow = {
      id: `${base.textId}:m1`,
      src: "manual",
      textId: base.textId,
      sentenceId: base.sentenceId,
      span: base.span,
      spanText: base.spanText,
      parts: [{ form: "む", key: "jm:mu-4" }],
      prompt: "傍線部の「む」の意味として最も適当なものを選べ。",
      choices: ["推量", "意志", "婉曲", "適当"],
      answerIndex: 2,
      explain: "下に体言が続く。連体形の「む」。",
    };
    const q = questionFromRow(manual, sample.file, "x")!;
    expect(q.src).toBe("manual");
    expect(q.choices).toEqual(manual.choices);
    expect(q.explain).toBe(manual.explain);
    expect(questionFromRow({ ...manual, choices: ["推量", "仮定", "婉曲", "意志"] }, sample.file, "x")).toBeNull();
    expect(questionFromRow({ ...manual, answerIndex: 0 }, sample.file, "x")).toBeNull();
  });

  it("ドリル：助動詞の単元の imi で、問う語と答えから鍵が決まるものだけ。選択肢が明快の同じ意味で重なるものは結びつけない", () => {
    const d: GrammarDrill = {
      id: "jodoshi-mu-test",
      topicId: "jodoshi-mu",
      kind: "imi",
      prompt: "「む」の意味は？",
      context: "《いざ》、かいもちひせ【む】。",
      choices: ["勧誘", "意志", "推量", "過去"],
      answer: "勧誘",
      explanation: "「いざ」と誘いかける。",
    };
    expect(drillAuxKey(d)).toBe("jm:mu-3");
    const q = questionFromDrill(d)!;
    expect(q.src).toBe("drill");
    expect(q.parts).toEqual([{ form: "む", key: "jm:mu-3" }]);
    expect(q.choices[q.answerIndex]).toBe("勧誘");
    expect(q.topicId).toBe("jodoshi-mu");
    expect(drillAuxKey({ ...d, choices: ["勧誘", "婉曲", "仮定", "推量"] })).toBeNull();
    expect(drillAuxKey({ ...d, kind: "katsuyo-fill" })).toBeNull();
    expect(drillAuxKey({ ...d, topicId: "joshi-kaku" })).toBeNull();
    expect(drillAuxKey({ ...d, answer: "過去" })).toBeNull();
  });

  it("seed のドリル：結びつくものはどれも問題にでき、鍵は一覧にあり、正解の名前が鍵の意味に当たる", () => {
    const linked = seedDrills().filter((d) => drillAuxKey(d));
    expect(linked.length).toBeGreaterThan(150);
    for (const d of linked) {
      const q = questionFromDrill(d)!;
      expect(q, d.id).not.toBeNull();
      expect(AUX_KEYS, d.id).toContain(q.parts[0].key);
    }
  });
});

describe("partCorrectness", () => {
  const q: AuxCardQuestion = {
    id: "t:m1",
    src: "manual",
    parts: [
      { form: "たら", key: "jm:tari-2" },
      { form: "む", key: "jm:mu-1" },
    ],
    prompt: "傍線部の「たら」「む」の意味の組み合わせとして最も適当なものを選べ。",
    choices: ["完了・推量", "存続・意志", "完了・意志", "存続・推量"],
    answerIndex: 0,
    topicId: "jodoshi-tari",
  };
  it("1語の問題は正解の番号か。組み合わせの問題は語ごとに判定する", () => {
    expect(partCorrectness(q, 0)).toEqual([true, true]);
    expect(partCorrectness(q, 2)).toEqual([true, false]);
    expect(partCorrectness(q, 3)).toEqual([false, true]);
    expect(partCorrectness(q, 1)).toEqual([false, false]);
    const one: AuxCardQuestion = { ...q, parts: [q.parts[1]], choices: ["推量", "意志", "仮定・婉曲"], answerIndex: 0 };
    expect(partCorrectness(one, 0)).toEqual([true]);
    expect(partCorrectness(one, 1)).toEqual([false]);
  });
});

describe("displayRule（くわしくに出す長い見分け方）", () => {
  it("内部の言い方を含む文だけを外し、ほかはそのまま", () => {
    expect(displayRule("Aである。明快古典文法はこれを別立てにする。")).toBe("Aである。");
    expect(displayRule("Aである。Bである。")).toBe("Aである。Bである。");
  });
});

describe("auxInfoFor（接続・活用）", () => {
  it("たり（断定）は null（今のデータは完了の値なので「連用形」を返さない）", () => {
    expect(auxInfoFor("jm:taridan-1", "たり")).toBeNull();
    expect(auxInfoFor("jm:tari-1", "たり")).toContain("連用形");
  });
  it("なり（断定）の接続の文に「伝聞推定」が入らない。なり（伝聞推定）に「(断定)」が入らない", () => {
    const dan = auxInfoFor("jm:nari-1", "なり")!;
    expect(dan).toContain("体言");
    expect(dan).not.toContain("伝聞推定");
    const den = auxInfoFor("jm:nari-3", "なり")!;
    expect(den).toContain("ラ変連体形");
    expect(den).not.toContain("(断定)");
  });
  // F1 B2（V1 の画面の確かめ）：「終止形ラ変連体形 (伝聞推定)」と1語に見え、意味の印が残っていた
  it("なり：その意味の部分だけを取り出し、印の括弧を外す。活用形の名前のあとに区切りの「・」を入れる（語は足さない）", () => {
    expect(auxInfoFor("jm:nari-1", "なり")).toBe("「なり」の接続：体言・連体形\n活用：形容動詞ナリ活用型");
    expect(auxInfoFor("jm:nari-2", "なり")).toBe("「なり」の接続：体言・連体形\n活用：形容動詞ナリ活用型");
    expect(auxInfoFor("jm:nari-3", "なり")).toBe("「なり」の接続：終止形・ラ変連体形");
    expect(auxInfoFor("jm:nari-4", "なり")).toBe("「なり」の接続：終止形・ラ変連体形");
  });
  it("意味の印「(〜)」がカードの接続・活用の文に残らない。ほかの語の文はデータのまま（括弧の中の注は外さない）", () => {
    const all = AUX_KEYS.flatMap((k) => {
      const g = meikaiGroupByKey(auxKeyInfo(k)!.group)!;
      return Object.keys(g.auxNames).map((n) => auxInfoFor(k, n)).filter((s): s is string => !!s);
    });
    expect(all.length).toBeGreaterThan(0);
    for (const s of all) expect(s).not.toMatch(/\((断定|伝聞推定|完了|存在|伝聞|推定)\)/);
    expect(auxInfoFor("jm:beshi-1", "べし")).toBe("「べし」の接続：終止形 (ラ変は連体形)\n活用：形容詞ク活用型");
    expect(auxInfoFor("jm:ri-2", "り")).toBe("「り」の接続：サ変未然・四段已然 (サ未四已)\n活用：ラ変型");
    expect(auxInfoFor("jm:gotoshi-1", "ごとし")).toBe("「ごとし」の接続：体言・連体形 (に「の」「が」を介して)\n活用：形容詞ク活用型");
  });
  it("その鍵の語でなければ null", () => {
    expect(auxInfoFor("jm:mu-1", "べし")).toBeNull();
    expect(auxInfoFor("jm:ru-1", "らる")).toContain("らる");
  });
});

describe("auxCardThread（答え合わせ）", () => {
  const drillQ = questionFromDrill({
    id: "jodoshi-mu-test2",
    topicId: "jodoshi-mu",
    kind: "imi",
    prompt: "「む」の意味は？",
    context: "《われ》、明日は都へ上ら【む】。",
    choices: ["意志", "推量", "勧誘", "過去"],
    answer: "意志",
    explanation: "主語が一人称なので意志。",
  })!;

  it("判定の一言は中立の口調で「正解。」「正しくは「〜」。」", () => {
    const ok = auxCardThread(drillQ, drillQ.answerIndex, NEUTRAL)[0].bubbles;
    expect(ok[0]).toEqual({ side: "me", kind: "answer", text: "意志" });
    expect(ok[1]).toEqual({ side: "teacher", kind: "verdict", text: "正解。", verdict: "ok" });
    const ng = auxCardThread(drillQ, 1, NEUTRAL)[0].bubbles;
    expect(ng[1]).toEqual({ side: "teacher", kind: "verdict", text: "正しくは「意志」。", verdict: "ng" });
  });

  it("ドリルの問題はドリルの explanation が入る。意味の一覧・見分け方は ChatFeedback に入れず、意味の吹き出し（auxExplainParts）に全部の意味", () => {
    const gs = auxCardThread(drillQ, 1, NEUTRAL);
    expect(gs[0].bubbles.some((b) => b.kind === "text" && b.text === "主語が一人称なので意志。")).toBe(true);
    // 2026-12-15 K1：意味の一覧（senses）・短い見分け方（distinguish）の吹き出しは出さない
    expect(gs[0].bubbles.some((b) => b.kind === "senses" || b.kind === "distinguish")).toBe(false);
    // 意味の吹き出し：む・むず は文末・文中の2つ。明快の名前・数（4つ）。「この文」と「あなたの答え」だけ開く
    const ex = auxExplainParts(drillQ, 1);
    expect(ex.map((p) => p.key)).toEqual(gs.map((g) => g.key));
    expect(ex[0].balloons.map((b) => b.meanings.map((m) => [m.label, m.current, !!m.chosen, m.open]))).toEqual([
      [
        ["推量", false, true, true],
        ["意志", true, false, true],
        ["適当・勧誘", false, false, false],
      ],
      [["仮定・婉曲", false, false, false]],
    ]);
    expect(ex[0].balloons[1].meanings[0].body!.rules).toHaveLength(2);
    const okEx = auxExplainParts(drillQ, drillQ.answerIndex);
    expect(okEx[0].balloons.flatMap((b) => b.meanings).filter((m) => m.open).map((m) => m.label)).toEqual(["意志"]);
  });

  it("意味が1つの語は、ChatFeedback に意味の吹き出しを入れず、意味の吹き出しの見出しが今の1文", () => {
    const q: AuxCardQuestion = { id: "t:ki", src: "drill", parts: [{ form: "し", key: "jm:ki-1" }], prompt: "?", choices: ["過去", "完了", "存続"], answerIndex: 0, topicId: "jodoshi-jisei" };
    const gs = auxCardThread(q, 0, NEUTRAL);
    expect(gs[0].bubbles.some((b) => b.kind === "senses")).toBe(false);
    expect(gs[0].bubbles.some((b) => b.kind === "text" && b.text === singleMeaningLine("き", "過去"))).toBe(false);
    expect(auxExplainParts(q, 0)[0].balloons[0].heading).toBe(singleMeaningLine("き", "過去"));
    expect(singleMeaningLine("き", "過去")).toBe("「き」の意味は「過去」の1つ。");
  });

  it("たり（断定）の問題では接続・活用を出さない", () => {
    const q: AuxCardQuestion = { id: "t:taridan", src: "drill", parts: [{ form: "たり", key: "jm:taridan-1" }], prompt: "?", choices: ["断定", "完了", "存続"], answerIndex: 0, topicId: "jodoshi-dantei" };
    const gs = auxCardThread(q, 0, NEUTRAL);
    expect(gs[0].info).toBeUndefined();
    expect([...threadTexts(gs), ...explainTexts(auxExplainParts(q, 0))].join("\n")).not.toContain("連用形");
  });

  it("全教材の自動の問題：内部の言い方が無い。ChatFeedback の吹き出しに決め手の要約文（＝・＋・→ を含む文）が入らない", () => {
    let n = 0;
    for (const { id } of INDEX) {
      const { file, rows } = autoRows(id);
      for (const row of rows) {
        const q = questionFromRow(row, file, row.id);
        if (!q) continue;
        n++;
        for (const chosen of [q.answerIndex, (q.answerIndex + 1) % q.choices.length]) {
          const gs = auxCardThread(q, chosen, NEUTRAL);
          const ex = auxExplainParts(q, chosen);
          const all = [...threadTexts(gs), ...explainTexts(ex)].join("\n");
          expect(INTERNAL.test(all), `${row.id}: ${all.match(INTERNAL)?.[0]}`).toBe(false);
          const shown = threadTexts(gs);
          for (const t of shown) expect(/[＝＋→]/.test(t), `${row.id}: ${t}`).toBe(false);
          if (row.decider?.summary) expect(shown.some((t) => t.includes(row.decider!.summary)), row.id).toBe(false);
          // 決め手の要約は意味の吹き出しの「この文」の開いた中身に入る（画面は最後に出す）
          const cur = ex[0].balloons.flatMap((b) => b.meanings).find((m) => m.current);
          expect(cur?.body?.decider?.summary).toBe(row.decider?.summary);
        }
      }
    }
    expect(n).toBeGreaterThan(3000);
  });

  it("seed のドリルの問題：内部の言い方が無い", () => {
    for (const d of seedDrills()) {
      const q = questionFromDrill(d);
      if (!q) continue;
      const chosen = (q.answerIndex + 1) % q.choices.length;
      const gs = auxCardThread(q, chosen, NEUTRAL);
      const all = [...threadTexts(gs), ...explainTexts(auxExplainParts(q, chosen))].join("\n");
      expect(INTERNAL.test(all), `${d.id}: ${all.match(INTERNAL)?.[0]}`).toBe(false);
    }
  });
});
