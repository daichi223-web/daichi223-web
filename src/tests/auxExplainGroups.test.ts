import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { GrammarDrill } from "@/lib/kobun/types";
import type { AuxTextFile } from "@/lib/kobun/auxIndexTypes";
import { AUX_KEYS, auxKeyInfo, meikaiGroupByKey, meikaiMeaningIndex } from "@/lib/kobun/auxKeys";
import {
  auxCardThread,
  auxInfoFor,
  auxNameOf,
  displayRule,
  questionFromDrill,
  questionFromRow,
  splitChoice,
  type AuxCardQuestion,
} from "@/lib/kobun/auxCard";
import {
  AUX_EXPLAIN_HEADINGS,
  AUX_POSITION_SPLIT,
  auxExplainBalloons,
  auxExplainDefaultRows,
  auxExplainParts,
  estimateAuxBalloonPx,
  isSetsuzokuOnlySentence,
  positionOfMeaning,
  type AuxExplainBalloon,
  type AuxExplainPart,
} from "@/lib/kobun/auxExplainGroups";
import { splitSentences } from "@/lib/splitSentences";
import auxMeaningsData from "@/data/auxCardMeanings.json";

// 助動詞の意味のカードの「意味の吹き出し」の組み立て（2026-12-15 文法道場 K1。段B で今の答え合わせ auxCardThread とつないだ）

const NEUTRAL = { teacher: "sei" as const, voice: false };
/** 生徒の画面に出さない内部の言い方（「自動詞」は文法用語なので除く） */
const INTERNAL = /明快|例文集|見本|手書き|自動(?!詞)/;
/** データの内部の名前（鍵・meaning_key など） */
const INTERNAL_IDS = /jm:|meaning_?key|meaningKey|decider_?rule|decider_?type|\b[a-z]+-\d+\b/i;
const ROWS = (auxMeaningsData as { rows: { meaningKey: string; deciderRule: string }[] }).rows;

/** 吹き出しの画面に出る文字を全部 */
function visibleTexts(bs: AuxExplainBalloon[]): string[] {
  return bs.flatMap((b) => [
    b.heading,
    b.notice ?? "",
    ...b.meanings.flatMap((m) => [
      m.label,
      ...(m.body
        ? [
            m.body.decider?.summary ?? "",
            m.body.decider?.type ?? "",
            ...(m.body.decider?.cues ?? []).flatMap((c) => [c.type, c.text ?? "", c.note]),
            m.body.short?.text ?? "",
            m.body.short?.type ?? "",
            ...m.body.rules.flatMap((r) => [r.sub ?? "", r.type, ...r.lines]),
          ]
        : []),
    ]),
  ]);
}

/** 吹き出しに入った意味の番号（重なりも数える） */
function indicesOf(bs: AuxExplainBalloon[]): number[] {
  return bs.flatMap((b) => b.meanings.map((m) => m.index));
}

/** 明快の語の最初の形（見出しの語） */
function firstForm(key: string): string {
  const g = meikaiGroupByKey(auxKeyInfo(key)!.group)!;
  return Object.keys(g.auxNames)[0].split("・")[0];
}

/** 語1つ分の決まり：全部の意味がちょうど1回ずつ・この文が1つ・開く既定 */
function expectPartShape(part: AuxExplainPart, chosenIndex: number | null, tag: string) {
  const info = auxKeyInfo(part.key)!;
  const g = meikaiGroupByKey(info.group)!;
  const idx = indicesOf(part.balloons).sort((a, b) => a - b);
  expect(idx, tag).toEqual(g.meanings.map((_, k) => k));
  const all = part.balloons.flatMap((b) => b.meanings);
  expect(all.filter((m) => m.current).map((m) => m.index), tag).toEqual([info.meaningIndex]);
  for (const m of all) {
    const shouldOpen = !!m.body && (m.current || (chosenIndex !== null && chosenIndex !== info.meaningIndex && m.index === chosenIndex));
    expect(m.open, `${tag} ${m.label}`).toBe(shouldOpen);
    expect(!!m.chosen, `${tag} ${m.label}`).toBe(chosenIndex !== null && chosenIndex !== info.meaningIndex && m.index === chosenIndex);
  }
  // む・むず、らむ、けむ は文末・文中の2つ。ほかは1つ
  if (AUX_POSITION_SPLIT[g.key]) {
    expect(part.balloons.map((b) => b.side), tag).toEqual(["end", "mid"]);
    for (const b of part.balloons) expect(b.meanings.length, tag).toBeGreaterThan(0);
  } else {
    expect(part.balloons.map((b) => b.side), tag).toEqual(["all"]);
  }
}

// 教材の索引（public/bunpou/jodoshi。scripts/build-aux-index.ts の生成物）の行を全部
const AUX_DIR = "public/bunpou/jodoshi";
function indexFiles(): AuxTextFile[] {
  return fs
    .readdirSync(AUX_DIR)
    .filter((f) => f.endsWith(".json") && f !== "index.json")
    .map((f) => JSON.parse(fs.readFileSync(path.join(AUX_DIR, f), "utf8")) as AuxTextFile);
}

// ドリルの seed（JSON のもの。auxCard.test.ts と同じ読み方）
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

/** 1問の意味の吹き出しを確かめる：語の並びが auxCardThread と同じ・名前と「この文」「あなたの答え」・決め手・内部の言い方 */
function checkQuestion(q: AuxCardQuestion, chosen: number, tag: string) {
  const parts = auxExplainParts(q, chosen);
  const thread = auxCardThread(q, chosen, NEUTRAL);
  expect(parts.map((p) => p.key), tag).toEqual(thread.map((g) => g.key));
  // 「あなたの答え」：選んだ選択肢を語ごとに分け、明快の意味に当てる（正解なら無し。今までの「意味の一覧」と同じ決め方）
  const picked = chosen === q.answerIndex ? null : splitChoice(q.choices[chosen] ?? "", q.parts.length);
  parts.forEach((p, i) => {
    const info = auxKeyInfo(p.key)!;
    const g = meikaiGroupByKey(info.group)!;
    const ch = picked ? meikaiMeaningIndex(g, picked[i]) : null;
    const wantChosen = ch !== null && ch !== info.meaningIndex ? ch : null;
    const flat = p.balloons.flatMap((b) => b.meanings).sort((a, b) => a.index - b.index);
    // 明快の名前・数・並び（文末・文中で分かれるので番号順に直して比べる）と印
    expect(
      flat.map((m) => ({ label: m.label, current: m.current, ...(m.chosen ? { chosen: true } : {}) })),
      tag,
    ).toEqual(g.meanings.map((m, k) => ({ label: m.name, current: k === info.meaningIndex, ...(k === wantChosen ? { chosen: true } : {}) })));
    const chosenIdx = flat.find((m) => m.chosen)?.index ?? null;
    expectPartShape(p, chosenIdx, tag);
    // この文の決め手は最初の語の「この文」の意味の開いた中身の先頭
    const cur = flat.find((m) => m.current)!;
    if (i === 0 && q.decider) expect(cur.body?.decider, tag).toEqual(q.decider);
    else expect(cur.body?.decider, tag).toBeUndefined();
    for (const m of flat) if (!m.current) expect(m.body?.decider, tag).toBeUndefined();
    // 選んだ答えがその語の意味に無いときだけ、最初の吹き出しの見出しの下に1行（語と答えは問題に合わせる）
    const other = picked && ch === null && picked[i] ? picked[i] : null;
    expect(
      p.balloons.map((b) => b.notice ?? null),
      tag,
    ).toEqual(p.balloons.map((_, k) => (k === 0 && other ? AUX_EXPLAIN_HEADINGS.notMeaning(other, auxNameOf(g, q.parts[i].form)) : null)));
    const texts = visibleTexts(p.balloons);
    const joined = texts.join("\n");
    expect(INTERNAL.test(joined), `${tag}: ${joined.match(INTERNAL)?.[0]}`).toBe(false);
    expect(INTERNAL_IDS.test(joined), `${tag}: ${joined.match(INTERNAL_IDS)?.[0]}`).toBe(false);
  });
}

describe("auxExplainBalloons：56鍵すべて", () => {
  it("鍵は56個。どの鍵・どの「あなたの答え」でも、その語の意味がちょうど1つの吹き出しに1回ずつ入る", () => {
    expect(AUX_KEYS).toHaveLength(56);
    let n = 0;
    for (const key of AUX_KEYS) {
      const info = auxKeyInfo(key)!;
      const g = meikaiGroupByKey(info.group)!;
      for (const chosen of [null, ...g.meanings.map((_, k) => k)]) {
        for (const infoShown of [true, false]) {
          const balloons = auxExplainBalloons(key, firstForm(key), chosen, { infoShown });
          expectPartShape({ key, group: g.key, balloons }, chosen, `${key} chosen=${chosen}`);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(56 * 2 * 2);
  });

  it("中身のある意味は短い見分け方か長い見分け方を持つ。例文集に行の無い意味（並列・ず・き など）は名前だけ", () => {
    for (const key of AUX_KEYS) {
      const g = meikaiGroupByKey(auxKeyInfo(key)!.group)!;
      const bs = auxExplainBalloons(key, firstForm(key), null, { infoShown: false });
      for (const m of bs.flatMap((b) => b.meanings)) {
        const hasRows = g.meanings[m.index].from.length > 0;
        expect(!!m.body, `${key} ${m.label}`).toBe(hasRows);
        if (m.body) expect(!!m.body.short || m.body.rules.length > 0, `${key} ${m.label}`).toBe(true);
      }
    }
  });

  it("長い見分け方は decider_rule を1文ずつにしたもの（接続の文を外さないとき、つなぐと元の文に戻る）", () => {
    for (const key of AUX_KEYS) {
      const info = auxKeyInfo(key)!;
      const g = meikaiGroupByKey(info.group)!;
      const bs = auxExplainBalloons(key, firstForm(key), null, { infoShown: false });
      for (const m of bs.flatMap((b) => b.meanings)) {
        if (!m.body) continue;
        const own = g.meanings[m.index].from.filter((f) => f.jodoshi === info.jodoshi);
        const from = own.length ? own : g.meanings[m.index].from;
        const want = from.map((f) => displayRule(ROWS.find((r) => r.meaningKey === f.key)!.deciderRule).replace(/\s/g, ""));
        expect(m.body.rules.map((r) => r.lines.join("").replace(/\s/g, "")), `${key} ${m.label}`).toEqual(want);
        // 明快で1つにまとめた意味（む の 仮定・婉曲）は2行で、行ごとの名前を付ける
        if (from.length > 1) expect(m.body.rules.every((r) => !!r.sub), key).toBe(true);
        else expect(m.body.rules.every((r) => r.sub === undefined), key).toBe(true);
      }
    }
  });
});

describe("文末・文中に分ける3語（む・むず、らむ、けむ）", () => {
  const EXPECT: Record<string, { end: string[]; mid: string[] }> = {
    "む・むず": { end: ["推量", "意志", "適当・勧誘"], mid: ["仮定・婉曲"] },
    らむ: { end: ["現在推量", "原因推量"], mid: ["伝聞・婉曲"] },
    けむ: { end: ["過去推量", "過去の原因推量"], mid: ["過去の伝聞・婉曲"] },
  };

  it("分ける語は3つだけ。意味の振り分けは決めたとおり", () => {
    expect(Object.keys(AUX_POSITION_SPLIT).sort()).toEqual(Object.keys(EXPECT).sort());
    for (const [gk, want] of Object.entries(EXPECT)) {
      const g = meikaiGroupByKey(gk)!;
      expect(g.meanings.filter((_, k) => positionOfMeaning(g, k) === "end").map((m) => m.name), gk).toEqual(want.end);
      expect(g.meanings.filter((_, k) => positionOfMeaning(g, k) === "mid").map((m) => m.name), gk).toEqual(want.mid);
    }
  });

  it("正解と答えがどちらの側にあっても、吹き出しは常に2つ（文末→文中の順）", () => {
    for (const gk of Object.keys(EXPECT)) {
      const g = meikaiGroupByKey(gk)!;
      const keys = AUX_KEYS.filter((k) => auxKeyInfo(k)!.group === gk);
      expect(keys.length).toBe(g.meanings.length);
      for (const key of keys) {
        for (const chosen of [null, ...g.meanings.map((_, k) => k)]) {
          const bs = auxExplainBalloons(key, firstForm(key), chosen, { infoShown: true });
          expect(bs.map((b) => b.side), `${key} ${chosen}`).toEqual(["end", "mid"]);
          expect(bs.map((b) => b.meanings.map((m) => m.label)), `${key} ${chosen}`).toEqual([EXPECT[gk].end, EXPECT[gk].mid]);
        }
      }
    }
  });

  it("見出しは見出しだけで、語は問題の語に合わせる（む／むず／ん）", () => {
    const mu = auxExplainBalloons("jm:mu-1", "む", null, { infoShown: true });
    expect(mu.map((b) => b.heading)).toEqual(["文末の「む」", "文中の「む」（下に語が続く）"]);
    expect(auxExplainBalloons("jm:mu-4", "むず", null, { infoShown: true }).map((b) => b.heading)).toEqual([
      "文末の「むず」",
      "文中の「むず」（下に語が続く）",
    ]);
    expect(auxExplainBalloons("jm:mu-2", "ん", null, { infoShown: true })[0].heading).toBe("文末の「む」");
    expect(auxExplainBalloons("jm:ramu-3", "らん", null, { infoShown: true })[1].heading).toBe(AUX_EXPLAIN_HEADINGS.mid("らむ"));
    expect(auxExplainBalloons("jm:kemu-1", "けむ", null, { infoShown: true })[0].heading).toBe(AUX_EXPLAIN_HEADINGS.end("けむ"));
  });

  it("「この文」は文中、「あなたの答え」は文末：両方の吹き出しで、その意味だけが開く", () => {
    const bs = auxExplainBalloons("jm:mu-4", "む", 0, { infoShown: true });
    expect(bs[0].meanings.map((m) => [m.label, m.open, !!m.chosen])).toEqual([
      ["推量", true, true],
      ["意志", false, false],
      ["適当・勧誘", false, false],
    ]);
    expect(bs[1].meanings.map((m) => [m.label, m.open, m.current])).toEqual([["仮定・婉曲", true, true]]);
    // 仮定・婉曲は例文集の2行（婉曲・仮定）。短い文は1つにまとめた文
    expect(bs[1].meanings[0].body!.rules).toHaveLength(2);
    expect(bs[1].meanings[0].body!.short?.text).toBeTruthy();
  });
});

describe("ほかの語は吹き出し1つ", () => {
  it("じ：見出しは今の意味の一覧と同じ言い方。正解なら「この文」だけ開く", () => {
    const bs = auxExplainBalloons("jm:ji-1", "じ", null, { infoShown: true });
    expect(bs).toHaveLength(1);
    expect(bs[0].heading).toBe("「じ」の意味（全部で2つ）");
    expect(bs[0].meanings.map((m) => [m.label, m.open])).toEqual([
      ["打消推量", true],
      ["打消意志", false],
    ]);
  });

  it("意味が1つの語（き）は今の1文が見出しで、中身が無ければ見出しだけ", () => {
    const bs = auxExplainBalloons("jm:ki-1", "き", null, { infoShown: true });
    expect(bs).toEqual([
      {
        side: "all",
        heading: "「き」の意味は「過去」の1つ。",
        headingOnly: true,
        meanings: [{ label: "過去", index: 0, current: true, open: false, body: null }],
      },
    ]);
    // 自動の問題で決め手があれば、その意味を開ける
    const withDecider = auxExplainBalloons("jm:ki-1", "し", null, { infoShown: true, decider: { type: "文脈", summary: "s", cues: [] } });
    expect(withDecider[0].headingOnly).toBe(false);
    expect(withDecider[0].meanings[0].open).toBe(true);
  });

  it("つ・ぬ の 並列 は名前だけ（開く中身が無い）", () => {
    const bs = auxExplainBalloons("jm:nu-2", "ぬ", null, { infoShown: true });
    const heiretsu = bs[0].meanings.find((m) => m.label === "並列")!;
    expect(heiretsu.body).toBeNull();
    expect(heiretsu.open).toBe(false);
  });
});

describe("接続だけを述べる文", () => {
  it("外すのは接続・活用の吹き出しに出る中身だけを述べる4文（すべての decider_rule を1文ずつ見る）", () => {
    const hits = ROWS.flatMap((r) => splitSentences(displayRule(r.deciderRule)).filter(isSetsuzokuOnlySentence).map((s) => `${r.meaningKey} ${s}`));
    expect(hits.sort()).toEqual(
      [
        "tari-1 完了の助動詞「たり」は活用語の連用形に接続する。",
        "kemu-1 けむは活用語の連用形に接続する。",
        "kemu-3 接続は連用形。",
        "ji-2 接続は未然形。",
      ].sort(),
    );
    // 括弧の注のある文（吹き出しに出ない中身）・読点のある文・接続で見分ける文は外さない
    expect(isSetsuzokuOnlySentence("接続は未然形（終止形接続の「まじ」と識別する）。")).toBe(false);
    expect(isSetsuzokuOnlySentence("終止形（ラ変型は連体形・撥音便無表記）接続。")).toBe(false);
    expect(isSetsuzokuOnlySentence("接続は連用形で、係助詞の結びにより連体形「けむ」となる。")).toBe(false);
    expect(isSetsuzokuOnlySentence("まず接続で助動詞「り」を確定する。")).toBe(false);
    expect(isSetsuzokuOnlySentence("「つ」は連用形接続の助動詞（活用：て・て・つ・つる・つれ・てよ）。")).toBe(false);
  });

  it("外す4文の語は、どれも接続・活用の吹き出しが出る", () => {
    for (const [key, name] of [
      ["jm:tari-1", "たり"],
      ["jm:kemu-1", "けむ"],
      ["jm:kemu-3", "けむ"],
      ["jm:ji-2", "じ"],
    ] as const) {
      expect(auxInfoFor(key, name), key).toContain("接続：");
    }
  });

  it("接続・活用の吹き出しが出るときだけ外す。ほかの文は残る", () => {
    const lines = (key: string, form: string, infoShown: boolean) =>
      auxExplainBalloons(key, form, null, { infoShown }).flatMap((b) => b.meanings).find((m) => m.current)!.body!.rules.flatMap((r) => r.lines);
    expect(lines("jm:ji-2", "じ", true)).not.toContain("接続は未然形。");
    expect(lines("jm:ji-2", "じ", false)).toContain("接続は未然形。");
    expect(lines("jm:ji-2", "じ", true)).toHaveLength(3);
    // 1文目（短い文に無い中身がある）は外さない。識別の一言のある接続の文も外さない
    expect(lines("jm:ji-1", "じ", true)[0]).toMatch(/^主語が三人称/);
    expect(lines("jm:ji-1", "じ", true)).toContain("接続は未然形（終止形接続の「まじ」と識別する）。");
    // 吹き出しに出ない中身（撥音便無表記）を含む接続の文も外さない
    expect(lines("jm:meri-1", "めり", true)).toContain("終止形（ラ変型は連体形・撥音便無表記）接続。");
    expect(lines("jm:kemu-2", "けむ", true)).toContain("接続は連用形で、係助詞の結びにより連体形「けむ」となる。");
  });

  it("auxExplainParts は、接続・活用の吹き出しが出ない語（たり（断定））では何も外さない", () => {
    const q: AuxCardQuestion = { id: "t:taridan", src: "drill", parts: [{ form: "たり", key: "jm:taridan-1" }], prompt: "?", choices: ["断定", "完了", "存続"], answerIndex: 0, topicId: "jodoshi-dantei" };
    expect(auxInfoFor("jm:taridan-1", "たり")).toBeNull();
    const parts = auxExplainParts(q, 0);
    expect(parts).toHaveLength(1);
    expect(parts[0].balloons[0].headingOnly).toBe(true);
    const tari = auxExplainParts({ ...q, parts: [{ form: "たり", key: "jm:tari-1" }], choices: ["存続", "完了", "断定"], topicId: "jodoshi-tari" }, 0);
    const lines = tari[0].balloons[0].meanings.find((m) => m.current)!.body!.rules.flatMap((r) => r.lines);
    expect(lines).not.toContain("完了の助動詞「たり」は活用語の連用形に接続する。");
  });
});

describe("auxExplainParts：今の答え合わせと同じ語・同じ印", () => {
  it("組み合わせの問題：語ごとに吹き出しを組み、「あなたの答え」は語ごと。決め手は最初の語だけ", () => {
    const q: AuxCardQuestion = {
      id: "t:m1",
      src: "manual",
      parts: [
        { form: "たら", key: "jm:tari-2" },
        { form: "む", key: "jm:mu-1" },
      ],
      prompt: "?",
      choices: ["完了・推量", "存続・意志", "完了・意志", "存続・推量"],
      answerIndex: 0,
      topicId: "jodoshi-tari",
    };
    const parts = auxExplainParts(q, 2);
    expect(parts.map((p) => p.balloons.length)).toEqual([1, 2]);
    expect(parts[0].balloons.flatMap((b) => b.meanings).some((m) => m.chosen)).toBe(false);
    expect(parts[1].balloons[0].meanings.find((m) => m.chosen)?.label).toBe("意志");
    checkQuestion(q, 2, "combo");
    checkQuestion(q, 1, "combo");
  });

  it("全教材の自動の問題・手書きの問題：組み立てが落ちず、明快の名前と「この文」「あなたの答え」の印が合い、内部の言い方が出ない", () => {
    let auto = 0;
    let manual = 0;
    for (const file of indexFiles()) {
      for (const row of file.rows) {
        const q = questionFromRow(row, file, row.id);
        if (!q) continue;
        if (q.src === "auto") auto++;
        else manual++;
        for (const chosen of new Set([q.answerIndex, (q.answerIndex + 1) % q.choices.length])) checkQuestion(q, chosen, row.id);
      }
    }
    expect(auto).toBeGreaterThan(3000);
    expect(manual).toBeGreaterThan(50);
  });

  it("seed のドリルの問題：組み立てが落ちず、内部の言い方が出ない", () => {
    let n = 0;
    for (const d of seedDrills()) {
      const q = questionFromDrill(d);
      if (!q) continue;
      n++;
      for (const chosen of new Set([q.answerIndex, (q.answerIndex + 1) % q.choices.length])) checkQuestion(q, chosen, d.id);
    }
    expect(n).toBeGreaterThan(150);
  });
});

describe("選んだ答えがその語の意味に無いとき（見出しの下の1行）", () => {
  const q = (key: string, form: string, choices: string[], topicId: string): AuxCardQuestion => ({
    id: `t:${key}`,
    src: "manual",
    parts: [{ form, key }],
    prompt: "?",
    choices,
    answerIndex: 0,
    topicId,
  });

  it("文は決めたとおり（下書き・教員未確認の定数）", () => {
    expect(AUX_EXPLAIN_HEADINGS.notMeaning("完了", "けり")).toBe("あなたの答え〈完了〉は「けり」の意味にはありません。");
  });

  it("けり の問題で「完了」：吹き出しの見出しのすぐ下に1行。「あなたの答え」の印はどの意味にも付かない", () => {
    const parts = auxExplainParts(q("jm:keri-2", "けり", ["過去", "完了", "詠嘆", "推量"], "jodoshi-keri"), 1);
    expect(parts).toHaveLength(1);
    expect(parts[0].balloons).toHaveLength(1);
    expect(parts[0].balloons[0].notice).toBe("あなたの答え〈完了〉は「けり」の意味にはありません。");
    expect(parts[0].balloons[0].meanings.some((m) => m.chosen)).toBe(false);
    expect(auxExplainDefaultRows(parts[0].balloons[0]).slice(0, 2).map((r) => r.kind)).toEqual(["heading", "notice"]);
  });

  it("らむ の問題で「過去推量」：吹き出しが2つの語は、文末の吹き出し（1つめ）にだけ出す", () => {
    for (const key of ["jm:ramu-1", "jm:ramu-3"]) {
      const parts = auxExplainParts(q(key, "らむ", ["現在推量", "過去推量", "推定", "伝聞・婉曲"], "jodoshi-ramu"), 1);
      expect(parts[0].balloons.map((b) => b.side), key).toEqual(["end", "mid"]);
      expect(parts[0].balloons.map((b) => b.notice ?? null), key).toEqual(["あなたの答え〈過去推量〉は「らむ」の意味にはありません。", null]);
    }
  });

  it("正解したとき・答えがその語の意味に当たるときは出さない", () => {
    const k = q("jm:keri-2", "けり", ["過去", "完了", "詠嘆", "推量"], "jodoshi-keri");
    expect(auxExplainParts(k, 0)[0].balloons[0].notice).toBeUndefined();
    const p = auxExplainParts(k, 2)[0].balloons[0];
    expect(p.notice).toBeUndefined();
    expect(p.meanings.find((m) => m.chosen)?.label).toBe("詠嘆");
  });
});

describe("最初に見えるもの（意味の中の「くわしく」を閉じた既定の状態）", () => {
  /** 全教材の自動・手書きの問題とドリルの問題で、どの選択肢を選んでも出る吹き出しを全部 */
  function allBalloons(): { tag: string; b: AuxExplainBalloon; n: number }[] {
    const out: { tag: string; b: AuxExplainBalloon; n: number }[] = [];
    const qs: AuxCardQuestion[] = [];
    for (const file of indexFiles())
      for (const row of file.rows) {
        const q = questionFromRow(row, file, row.id);
        if (q) qs.push(q);
      }
    for (const d of seedDrills()) {
      const q = questionFromDrill(d);
      if (q) qs.push(q);
    }
    for (const q of qs)
      for (let c = 0; c < q.choices.length; c++)
        for (const p of auxExplainParts(q, c))
          for (const b of p.balloons) out.push({ tag: `${q.id} 選択${c} ${b.heading}`, b, n: meikaiGroupByKey(auxKeyInfo(p.key)!.group)!.meanings.length });
    return out;
  }
  const ALL = allBalloons();

  it("長い見分け方（例文集の文）は既定では見えない。開いた意味に長い見分け方があれば、その意味の行に「くわしく」がある", () => {
    expect(ALL.length).toBeGreaterThan(15000);
    for (const { tag, b } of ALL) {
      const rows = auxExplainDefaultRows(b);
      const shown = new Set(rows.map((r) => r.text));
      for (const m of b.meanings) {
        for (const r of m.body?.rules ?? []) for (const line of r.lines) expect(shown.has(line), `${tag} ${line}`).toBe(false);
        const row = rows.find((r) => r.kind === "meaning" && r.text === m.label);
        expect(!!row?.detail, `${tag} ${m.label}`).toBe(m.open && !!m.body && m.body.rules.length > 0);
      }
      // 開いた意味に見えるのは、短い見分け方と（「この文」の意味だけ）この文の決め手まで
      const kinds = rows.filter((r) => r.kind !== "heading" && r.kind !== "notice" && r.kind !== "meaning").map((r) => r.kind);
      const opened = b.meanings.filter((m) => m.open && m.body);
      expect(kinds.filter((k) => k === "short").length, tag).toBe(opened.filter((m) => m.body!.short).length);
      expect(kinds.filter((k) => k === "decider").length, tag).toBe(opened.filter((m) => m.body!.decider).length);
    }
  });

  it("行数の上限：2つの意味が開いても、吹き出し1つの文字の行は22行まで（390px の幅の見積もり）", () => {
    let maxLines = 0;
    for (const { tag, b } of ALL) {
      const { textLines } = estimateAuxBalloonPx(b);
      expect(textLines, tag).toBeLessThanOrEqual(22);
      maxLines = Math.max(maxLines, textLines);
    }
    expect(maxLines).toBeGreaterThan(10);
  });

  it("高さの見積もり：意味が2つ以下の語は 440px まで、3つ以下は 460px まで、全部で 600px まで。420px 以下が94%以上（超えるのは意味の多い べし など）", () => {
    let within = 0;
    for (const { tag, b, n } of ALL) {
      const { px } = estimateAuxBalloonPx(b);
      const cap = n <= 2 ? 440 : n <= 3 ? 460 : 600;
      expect(px, tag).toBeLessThanOrEqual(cap);
      if (px <= 420) within++;
    }
    expect(within / ALL.length).toBeGreaterThanOrEqual(0.94);
  });

  it("けり の不正解（7回目の画面確認で約1200pxだった形）：2つの意味が開いても 420px 以下", () => {
    const keri = ALL.filter(({ b }) => /「けり」/.test(b.heading));
    expect(keri.length).toBeGreaterThan(100);
    for (const { tag, b } of keri) {
      if (b.meanings.filter((m) => m.open).length < 2 && !b.notice) continue;
      expect(estimateAuxBalloonPx(b).px, tag).toBeLessThanOrEqual(420);
    }
  });
});
