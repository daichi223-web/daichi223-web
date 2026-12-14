// 単元・分野・全部の範囲のカードで、この画面で答えた鍵が2語目にある組み合わせの先生の問題を後回しにする
// （2026-12-15 F2 の6回目の確認 ② の残り。todayGrammar.ts の AuxQuestionDeps.deferKeys・todayGrammarData.ts の buildTodaySession）。
// 実物の索引（public/bunpou/jodoshi）の「ちごのそらね」を使う：
//   chigo-no-sorane:m18 … 先生の問題・組み合わせ（1語目 jm:tari-2・2語目 jm:keri-2）。s13
//   chigo-no-sorane:s6-t3 … 教材の文（jm:tari-2 だけ）。s6（m18 と傍線は重ならない）
import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { AuxTextFile } from "@/lib/kobun/auxIndexTypes";
import type { TodayGrammarPlan } from "@/lib/kobun/todayGrammar";

const AUX = path.join(process.cwd(), "public/bunpou/jodoshi");
const TEXT = "chigo-no-sorane";

vi.mock("@/lib/kobun/dojoData", async (orig) => {
  const nfs = await import("node:fs");
  const npath = await import("node:path");
  const manifest = JSON.parse(nfs.readFileSync(npath.join(process.cwd(), "public/bunpou/jodoshi/index.json"), "utf8"));
  return {
    ...(await orig<typeof import("@/lib/kobun/dojoData")>()),
    // ドリルは無い（索引も空）＝出どころは先生の問題と教材の文だけ。公開中は ちごのそらね だけ
    fetchDrillIndex: vi.fn(async () => []),
    loadAuxManifest: vi.fn(async () => manifest),
    publishedAuxTexts: vi.fn(async () => new Set(["chigo-no-sorane"])),
    fetchDrillsByIdsOrThrow: vi.fn(async () => []),
    fetchDrillsForTopics: vi.fn(async () => []),
  };
});
vi.mock("@/lib/learningSnapshot", async (orig) => ({
  ...(await orig<typeof import("@/lib/learningSnapshot")>()),
  loadLearningSnapshot: async () => ({ stats: [], srs: [] }),
}));
vi.mock("@/lib/fetchJson", async () => {
  const nfs = await import("node:fs");
  const npath = await import("node:path");
  return {
    fetchJsonAsset: async (p: string) => {
      const file = npath.join(process.cwd(), "public", decodeURIComponent(p.replace(/^\//, "")));
      if (!nfs.existsSync(file)) return { ok: false, kind: "not-found", status: 404 };
      return { ok: true, data: JSON.parse(nfs.readFileSync(file, "utf8")) };
    },
  };
});

import { assembleAuxQuestions, type AuxSources } from "@/lib/kobun/todayGrammar";
import { buildTodaySession } from "@/lib/kobun/todayGrammarData";

const TARI = "jm:tari-2";
const KERI_PAST = "jm:keri-2";
const file = JSON.parse(fs.readFileSync(path.join(AUX, `${TEXT}.json`), "utf8")) as AuxTextFile;

function build(sources: AuxSources, deferKeys?: ReadonlySet<string>, seed = "s1") {
  return assembleAuxQuestions([TARI], {}, {
    sourcesOf: () => sources,
    drillById: new Map(),
    loadText: async (id) => (id === TEXT ? file : null),
    seed,
    ...(deferKeys ? { deferKeys } : {}),
  });
}
const ids = async (p: ReturnType<typeof build>) => (await p).map((q) => q.id);

describe("カードを作るとき、後回しにする鍵（deferKeys）", () => {
  const both: AuxSources = { drills: [], manual: [TEXT], auto: [TEXT] };

  it("前提：実物の索引の2つの行（変わったらこのテストの見本を選び直す）", () => {
    const m18 = file.rows.find((r) => r.id === `${TEXT}:m18`)!;
    expect(m18.parts.map((p) => p.key)).toEqual([TARI, KERI_PAST]);
    expect(file.rows.find((r) => r.id === `${TEXT}:s6-t3`)!.parts.map((p) => p.key)).toEqual([TARI]);
  });

  it("渡さない・空なら今までどおり：記録なしの鍵は先生の問題（組み合わせ）から", async () => {
    for (const seed of ["s1", "s2", "s3"]) {
      expect(await ids(build(both, undefined, seed))).toEqual([`${TEXT}:m18`]);
      expect(await ids(build(both, new Set(), seed))).toEqual([`${TEXT}:m18`]);
    }
  });

  it("2語目の鍵（けり・過去）を答えていたら、組み合わせの問題を後回しにして教材の文から", async () => {
    for (const seed of ["s1", "s2", "s3"]) {
      expect(await ids(build(both, new Set([KERI_PAST]), seed))).toEqual([`${TEXT}:s6-t3`]);
    }
  });

  it("ほかの出どころで作れないときだけ、後回しにした組み合わせの問題を使う（鍵の問題は必ず1問）", async () => {
    expect(await ids(build({ drills: [], manual: [TEXT], auto: [] }, new Set([KERI_PAST])))).toEqual([`${TEXT}:m18`]);
  });

  it("作る鍵そのものが後回しの鍵に入っていても、その鍵の問題は選べる（見るのは別の語の鍵だけ）", async () => {
    expect(await ids(build(both, new Set([TARI])))).toEqual([`${TEXT}:m18`]);
  });
});

describe("buildTodaySession に answered を渡す（単元・分野・全部の範囲の回）", () => {
  const plan = {
    items: [{ kind: "aux", key: TARI, group: "tari", topicId: "jodoshi-tari", order: 0 }],
  } as unknown as TodayGrammarPlan;

  it("渡さなければ今までどおり組み合わせの問題、けり（過去）を答えていたら教材の文", async () => {
    const a = await buildTodaySession(plan);
    expect(a.cards.map((c) => c.id)).toEqual([`${TEXT}:m18`]);
    const b = await buildTodaySession(plan, { answered: new Set([KERI_PAST]) });
    expect(b.cards.map((c) => c.id)).toEqual([`${TEXT}:s6-t3`]);
  });
});

