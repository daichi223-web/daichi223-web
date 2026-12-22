import { readdirSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DAYS_STEPS,
  FIELD_ITEMS,
  GRAMMAR_CLEAR_STEPS,
  TAMAWARI_GROUPS,
  TOTAL_CORRECT_STEPS,
  grantProgressItems,
  reachedItems,
  STREAK_STEPS,
  TAMAWARI_ART,
  TAMAWARI_ITEMS,
  grammarFieldItems,
  grantTamawari,
  noteWordAnswerForTamawari,
  readTamawari,
  readWordStreak,
  resetTamawariCountedForTest,
  type TamawariId,
} from "@/lib/tamawari";
import { STORAGE_KEYS } from "@/lib/storageKeys";

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  resetTamawariCountedForTest();
});

const DAY = new Date(2026, 11, 21, 9);

describe("賜り物の表", () => {
  it("32点（賜り物10・竹取の五つの宝5・作中の物17）。id は重ならず、どの物にも条件がちょうど1つある", () => {
    expect(TAMAWARI_ITEMS).toHaveLength(32);
    const ids = TAMAWARI_ITEMS.map((t) => t.id);
    expect(new Set(ids).size).toBe(32);
    const count = (g: string) => TAMAWARI_ITEMS.filter((t) => t.group === g).length;
    expect(TAMAWARI_GROUPS.map((g) => count(g.id))).toEqual([10, 5, 17]);
    const used: TamawariId[] = [
      ...STREAK_STEPS.map((s) => s.id),
      ...Object.values(FIELD_ITEMS),
      "roku-onzo",
      "onshi-onzo",
      ...TOTAL_CORRECT_STEPS.map((s) => s.id),
      ...GRAMMAR_CLEAR_STEPS.map((s) => s.id),
      ...DAYS_STEPS.map((s) => s.id),
    ];
    expect(used).toHaveLength(32);
    expect(new Set(used).size).toBe(32);
    for (const id of used) expect(ids).toContain(id);
  });

  it("段の数は小さい順", () => {
    for (const steps of [STREAK_STEPS, TOTAL_CORRECT_STEPS, GRAMMAR_CLEAR_STEPS, DAYS_STEPS]) {
      const ns = steps.map((s) => s.n);
      expect([...ns].sort((a, b) => a - b)).toEqual(ns);
    }
  });
});

describe("記録（grantTamawari・readTamawari）", () => {
  it("持っていない物だけ記録し、新しくもらった物を返す。日付は変えない", () => {
    expect(grantTamawari(["hiougi"], DAY)).toEqual(["hiougi"]);
    expect(grantTamawari(["hiougi", "shaku", "shaku"], new Date(2026, 11, 22))).toEqual(["shaku"]);
    expect(readTamawari()).toEqual({ hiougi: "2026-12-21", shaku: "2026-12-22" });
  });

  it("壊れた値・知らない id は捨てる", () => {
    store.set(STORAGE_KEYS.tamawariItems, "{oops");
    expect(readTamawari()).toEqual({});
    store.set(STORAGE_KEYS.tamawariItems, JSON.stringify({ hiougi: "2026-12-21", nazo: "2026-12-21", shaku: 3 }));
    expect(readTamawari()).toEqual({ hiougi: "2026-12-21" });
  });
});

describe("単語の連続正解（noteWordAnswerForTamawari）", () => {
  const answer = (ok: boolean) => noteWordAnswerForTamawari({}, ok, DAY);

  it("クイズをまたいで数え、10・30・50 で賜る。間違えたら0", () => {
    const got: TamawariId[] = [];
    for (let i = 0; i < 9; i++) got.push(...answer(true));
    expect(got).toEqual([]);
    expect(answer(true)).toEqual(["hiougi"]);
    expect(readWordStreak()).toBe(10);
    answer(false);
    expect(readWordStreak()).toBe(0);
    for (let i = 0; i < 29; i++) answer(true);
    expect(answer(true)).toEqual(["yokobue"]);
    for (let i = 0; i < 19; i++) answer(true);
    expect(answer(true)).toEqual(["biwa"]);
  });

  it("同じ問題は1回だけ数え、描き直しでも同じ結果を返す", () => {
    store.set(STORAGE_KEYS.tamawariWordStreak, "9");
    const q = {};
    expect(noteWordAnswerForTamawari(q, true, DAY)).toEqual(["hiougi"]);
    expect(noteWordAnswerForTamawari(q, true, DAY)).toEqual(["hiougi"]);
    expect(readWordStreak()).toBe(10);
  });

  it("もう持っている物は2度は出さない", () => {
    grantTamawari(["hiougi"], DAY);
    store.set(STORAGE_KEYS.tamawariWordStreak, "9");
    expect(answer(true)).toEqual([]);
  });
});

describe("文法の分野（grammarFieldItems）", () => {
  const topics = ["a1", "a2", "b1", "c1", "x1"];
  const cat: Record<string, string> = { a1: "用言", a2: "用言", b1: "助動詞", c1: "助詞", x1: "単語" };
  it("問題のある単元がすべてクリアの分野だけ。問題の無い単元は数えない・単元の無い分野は出さない", () => {
    const has = (id: string) => id !== "a2";
    const clear = new Set(["a1", "c1"]);
    expect(grammarFieldItems(topics, (id) => cat[id], has, (id) => clear.has(id))).toEqual(["suzuribako", "takimono"]);
    expect(grammarFieldItems(topics, (id) => cat[id], () => true, (id) => clear.has(id))).toEqual(["takimono"]);
  });
});

describe("これまでの正解数・続けて学んだ日数（grantProgressItems）", () => {
  it("届いた段の物をすべて。前の段も取りこぼさない", () => {
    expect(reachedItems(TOTAL_CORRECT_STEPS, 49)).toEqual([]);
    expect(reachedItems(TOTAL_CORRECT_STEPS, 600)).toEqual(["michinoku-gami", "yasumasa-fue", "atsukane-hichiriki", "ougi-no-hone"]);
    expect(grantProgressItems({ totalCorrect: 300, longestDays: 7 }, DAY)).toEqual([
      "michinoku-gami",
      "yasumasa-fue",
      "atsukane-hichiriki",
      "suzume-fuseko",
      "michitsuna-taka",
    ]);
    expect(grantProgressItems({ totalCorrect: 300, longestDays: 7 }, DAY)).toEqual([]);
  });
});

describe("絵（TAMAWARI_ART）", () => {
  it("public/tamawari の webp と、絵のある物の表がちょうど同じ", () => {
    const files = readdirSync("public/tamawari").filter((f) => f.endsWith(".webp")).map((f) => f.replace(/\.webp$/, "")).sort();
    expect(files).toEqual([...TAMAWARI_ART].sort());
    const ids = new Set(TAMAWARI_ITEMS.map((t) => t.id));
    for (const id of TAMAWARI_ART) expect(ids.has(id)).toBe(true);
  });
});
