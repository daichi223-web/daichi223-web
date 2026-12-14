import { describe, it, expect } from "vitest";
import { hiddenDrillIdsOf, reconcileReviewCards, reviewAvoidDrillIds } from "@/lib/kobun/reviewBatch";
import type { AuxCardQuestion } from "@/lib/kobun/auxCard";
import type { GrammarDrill } from "@/lib/kobun/types";

const drill = (id: string) => ({ id }) as unknown as GrammarDrill;
const drillCard = (id: string, key: string) => ({ id, src: "drill", parts: [{ form: "x", key }] }) as unknown as AuxCardQuestion;
const textCard = (id: string, key: string) => ({ id, src: "auto", parts: [{ form: "x", key }] }) as unknown as AuxCardQuestion;

describe("復習の1回ぶんの振り分け（ドリルの段とカードの段）", () => {
  it("重ならなければそのまま（作り直さない）", async () => {
    let calls = 0;
    const got = await reconcileReviewCards({
      drills: [drill("d1")],
      keys: ["jm:a"],
      build: async () => (calls++, [drillCard("d9", "jm:a")]),
      seed: "s",
    });
    expect(calls).toBe(1);
    expect(got.drills.map((d) => d.id)).toEqual(["d1"]);
    expect(got.cards.map((c) => c.id)).toEqual(["d9"]);
    expect(got.deferredDrillIds).toEqual([]);
  });

  it("重なったら種を変えて作り直し、別の出どころで作れればそれを使う（ドリルは外さない）", async () => {
    const seeds: string[] = [];
    const got = await reconcileReviewCards({
      drills: [drill("d1")],
      keys: ["jm:a"],
      build: async (_k, seed) => (seeds.push(seed), seed === "s" ? [drillCard("d1", "jm:a")] : [textCard("t1", "jm:a")]),
      seed: "s",
    });
    expect(seeds).toEqual(["s", "s-2"]);
    expect(got.cards.map((c) => c.id)).toEqual(["t1"]);
    expect(got.drills.map((d) => d.id)).toEqual(["d1"]);
    expect(got.deferredDrillIds).toEqual([]);
  });

  it("作り直しても重なる鍵は、その鍵を落とさずカードで出し、ドリルをドリルの段から外す", async () => {
    const got = await reconcileReviewCards({
      drills: [drill("d1"), drill("d2")],
      keys: ["jm:a", "jm:b"],
      build: async (keys) => keys.map((k) => (k === "jm:a" ? drillCard("d1", k) : textCard("t2", k))),
      seed: "s",
    });
    expect(got.cards.map((c) => c.id).sort()).toEqual(["d1", "t2"]);
    expect(got.drills.map((d) => d.id)).toEqual(["d2"]);
    expect(got.deferredDrillIds).toEqual(["d1"]);
    // 同じ問題は2回出ない
    const all = [...got.drills.map((d) => d.id), ...got.cards.map((c) => c.id)];
    expect(new Set(all).size).toBe(all.length);
  });

  it("材料のある鍵は必ず1問出る（数が合う：ドリル＋カード＝入力のドリル＋鍵－外したドリル）", async () => {
    const drills = [drill("d1"), drill("d2"), drill("d3")];
    const keys = ["jm:a", "jm:b"];
    const got = await reconcileReviewCards({
      drills,
      keys,
      build: async (ks) => ks.map((k) => drillCard(k === "jm:a" ? "d1" : "d3", k)),
      seed: "s",
      retries: 1,
    });
    expect(got.cards).toHaveLength(keys.length);
    expect(got.drills.length + got.cards.length).toBe(drills.length + keys.length - got.deferredDrillIds.length);
    expect(got.deferredDrillIds.sort()).toEqual(["d1", "d3"]);
  });

  it("鍵が無ければ作らない（ドリルだけの復習はそのまま）", async () => {
    let calls = 0;
    const got = await reconcileReviewCards({ drills: [drill("d1")], keys: [], build: async () => (calls++, []), seed: "s" });
    expect(calls).toBe(0);
    expect(got).toEqual({ drills: [drill("d1")], cards: [], deferredDrillIds: [] });
  });

  it("ドリルが無く鍵だけでも成り立つ", async () => {
    const got = await reconcileReviewCards({ drills: [], keys: ["jm:a"], build: async (k) => k.map((x) => drillCard("d1", x)), seed: "s" });
    expect(got.cards.map((c) => c.id)).toEqual(["d1"]);
    expect(got.deferredDrillIds).toEqual([]);
  });
});

describe("カードに使わないドリル・同じ画面で出さないドリル（F1 N1）", () => {
  it("使わないドリル＝期日のドリル全部＋この画面で出したもの＋今回のドリルの段", () => {
    const got = reviewAvoidDrillIds({ dueDrillIds: ["d1", "d2", "d9"], shownIds: new Set(["d5", "jm:a"]), drills: [drill("d1"), drill("d7")] });
    expect([...got].sort()).toEqual(["d1", "d2", "d5", "d7", "d9", "jm:a"]);
  });

  it("同じ画面で出さないドリル＝ドリルの段から外したもの＋カードの出どころにしたドリル（教材の文のカードは入れない）", () => {
    expect(hiddenDrillIdsOf({ cards: [drillCard("d1", "jm:a"), textCard("t1", "jm:b"), drillCard("d3", "jm:c")], deferredDrillIds: ["d1"] }).sort()).toEqual(["d1", "d3"]);
    expect(hiddenDrillIdsOf({ cards: [], deferredDrillIds: [] })).toEqual([]);
  });
});
