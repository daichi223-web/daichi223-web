// ホームの宿題カードの数え方（src/components/HomeHomework.tsx の純関数）。データは作り物。
import { describe, it, expect, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ supabase: {} }));

import {
  dueLabel,
  homeworkCardProgress,
  parseMyProgress,
  pickHomeHomeworks,
  progressLine,
  shortTopicLabel,
  wordButtonLabel,
} from "../components/HomeHomework";
import type { Homework } from "../lib/homeworkRules";
import { qidsInRange } from "../lib/homeworkRules";
import slim from "../data/kobunQ.v2.slim.json";

const hw = (over: Partial<Homework> = {}): Homework => ({
  id: "h1",
  cohort: "default",
  title: "冬休みの宿題",
  grade: null,
  wordFrom: 101,
  wordTo: 103,
  topics: [],
  startDate: "2026-12-20",
  dueDate: "2026-12-25",
  note: null,
  active: true,
  ...over,
});

// JST 2026-12-21 12:00
const now = new Date("2026-12-21T03:00:00Z");
const title = (id: string) => ({ "jodoshi-ki": "き", "jodoshi-keri": "けり" } as Record<string, string>)[id] ?? id;

describe("parseMyProgress", () => {
  it("null や形の違うものは null", () => {
    expect(parseMyProgress(null)).toBeNull();
    expect(parseMyProgress("x")).toBeNull();
  });
  it("配列と数を読む", () => {
    expect(parseMyProgress({ words: ["101-1"], drills: ["d1"], topicTotals: { "jodoshi-ki": 17 } })).toEqual({
      words: ["101-1"],
      drills: ["d1"],
      topicTotals: { "jodoshi-ki": 17 },
    });
    expect(parseMyProgress({})).toEqual({ words: [], drills: [], topicTotals: {} });
  });
});

describe("pickHomeHomeworks", () => {
  it("開いているものだけを締切の近い順に3件まで", () => {
    const list = [
      hw({ id: "a", dueDate: "2026-12-28" }),
      hw({ id: "b", dueDate: "2026-12-22" }),
      hw({ id: "c", dueDate: "2026-12-20", startDate: "2026-12-19" }), // 締切を過ぎた
      hw({ id: "d", startDate: "2026-12-22" }), // まだ出していない
      hw({ id: "e", active: false }), // 取り下げ
      hw({ id: "f", dueDate: "2026-12-21" }),
      hw({ id: "g", dueDate: "2026-12-30" }),
    ];
    expect(pickHomeHomeworks(list, {}, now).map((h) => h.id)).toEqual(["f", "b", "a"]);
  });
  it("学年の決まった宿題は、学年が分かっていて違うときだけ外す", () => {
    const list = [hw({ id: "g1", grade: 1 }), hw({ id: "g2", grade: 2 }), hw({ id: "all" })];
    expect(pickHomeHomeworks(list, { grade: 1 }, now).map((h) => h.id).sort()).toEqual(["all", "g1"]);
    expect(pickHomeHomeworks(list, { grade: null }, now)).toHaveLength(3);
    expect(pickHomeHomeworks(list, { grade: 1, isTeacher: true }, now)).toHaveLength(3);
  });
});

describe("homeworkCardProgress", () => {
  const range = ["101-1", "101-2", "102-1", "103-1"];

  it("単語：範囲の意味のうち正解した数と、まだの qid（データの並び）", () => {
    const p = homeworkCardProgress(hw(), range, { words: ["101-2", "103-1", "103-1"], drills: [], topicTotals: {} }, null, title);
    expect(p.parts).toEqual([{ kind: "word", label: "単語", done: 2, total: 4, remaining: ["101-1", "102-1"] }]);
    expect(p.complete).toBe(false);
    expect(progressLine(p)).toBe("単語 2/4");
  });

  it("範囲の外の qid は数えない", () => {
    const p = homeworkCardProgress(hw(), range, { words: ["999-1"], drills: [], topicTotals: {} }, null, title);
    expect(p.parts[0]).toMatchObject({ done: 0, total: 4 });
  });

  it("単元が1つなら、対応表なしで返った問題をその単元に数える", () => {
    const p = homeworkCardProgress(
      hw({ wordFrom: null, wordTo: null, topics: ["jodoshi-ki"] }),
      [],
      { words: [], drills: ["k1", "k2", "k2"], topicTotals: { "jodoshi-ki": 17 } },
      null,
      title,
    );
    expect(progressLine(p)).toBe("き 2/17");
  });

  it("単元が2つ以上なら、対応表で単元ごとに分ける", () => {
    const map = new Map([
      ["k1", "jodoshi-ki"],
      ["k2", "jodoshi-ki"],
      ["r1", "jodoshi-keri"],
    ]);
    const p = homeworkCardProgress(
      hw({ topics: ["jodoshi-ki", "jodoshi-keri"] }),
      range,
      { words: range, drills: ["k1", "k2", "r1"], topicTotals: { "jodoshi-ki": 2, "jodoshi-keri": 3 } },
      map,
      title,
    );
    expect(progressLine(p)).toBe("単語 4/4・き 2/2・けり 1/3");
    expect(p.complete).toBe(false);
  });

  it("対応表が読めなかったときは文法をまとめて出す", () => {
    const p = homeworkCardProgress(
      hw({ wordFrom: null, wordTo: null, topics: ["jodoshi-ki", "jodoshi-keri"] }),
      [],
      { words: [], drills: ["k1", "r1"], topicTotals: { "jodoshi-ki": 2, "jodoshi-keri": 3 } },
      null,
      title,
    );
    expect(progressLine(p)).toBe("文法 2/5");
  });

  it("正解が無ければ対応表なしで単元ごとに 0", () => {
    const p = homeworkCardProgress(
      hw({ wordFrom: null, wordTo: null, topics: ["jodoshi-ki", "jodoshi-keri"] }),
      [],
      { words: [], drills: [], topicTotals: { "jodoshi-ki": 2, "jodoshi-keri": 3 } },
      null,
      title,
    );
    expect(progressLine(p)).toBe("き 0/2・けり 0/3");
  });

  it("すべて正解したら済み。問題の無い単元と意味の無い範囲は外す", () => {
    const p = homeworkCardProgress(
      hw({ topics: ["jodoshi-ki", "nai-tangen"] }),
      range,
      { words: range, drills: ["k1", "k2"], topicTotals: { "jodoshi-ki": 2 } },
      new Map([
        ["k1", "jodoshi-ki"],
        ["k2", "jodoshi-ki"],
      ]),
      title,
    );
    expect(progressLine(p)).toBe("単語 4/4・き 2/2");
    expect(p.complete).toBe(true);
  });

  it("数えるものが何も無ければ部分なし・済みにしない", () => {
    const p = homeworkCardProgress(hw({ topics: ["nai"] }), [], { words: [], drills: [], topicTotals: {} }, null, title);
    expect(p.parts).toEqual([]);
    expect(p.complete).toBe(false);
  });
});

describe("表示の小さな関数", () => {
  it("締切", () => {
    expect(dueLabel("2026-12-21", now)).toBe("今日が締切");
    expect(dueLabel("2026-12-24", now)).toBe("あと3日");
  });
  it("単元の短い名前", () => {
    expect(shortTopicLabel("助動詞「き」", "jodoshi-ki")).toBe("き");
    expect(shortTopicLabel("四段活用", "x")).toBe("四段活用");
    expect(shortTopicLabel(undefined, "x")).toBe("x");
  });
});

describe("実データの範囲", () => {
  it("101〜150 の意味は 93（決定事項の例）", () => {
    const qids = (slim as unknown as { qid: string }[]).map((q) => q.qid);
    expect(qidsInRange(qids, 101, 150)).toHaveLength(93);
  });
});

describe("wordButtonLabel（1回に出すのはいつもの問題数まで）", () => {
  it("残りが問題数より多ければ「残りから N問」", () => {
    expect(wordButtonLabel(24, 10)).toBe("単語の残りから10問 ▶");
    expect(wordButtonLabel(24, 20)).toBe("単語の残りから20問 ▶");
  });
  it("残りが問題数以下なら残りの数", () => {
    expect(wordButtonLabel(10, 10)).toBe("単語の残り10問を解く ▶");
    expect(wordButtonLabel(3)).toBe("単語の残り3問を解く ▶");
  });
  it("問題数が変な値なら10", () => {
    expect(wordButtonLabel(24, 0)).toBe("単語の残りから10問 ▶");
    expect(wordButtonLabel(24, Number.NaN)).toBe("単語の残りから10問 ▶");
  });
});
