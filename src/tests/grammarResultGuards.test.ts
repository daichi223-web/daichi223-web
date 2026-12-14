/**
 * 文法道場の復習・今日の文法の画面の判定（F1 のレビュー R1 の直し。2026-12-14）。
 * R1-1：鍵を出せなかった（目録・教材が読めない）ときは「今日の分の復習はなし」にせず「読み込めませんでした」にする。
 * R1-3：保存に失敗した鍵は、結果の「進んだ意味」と、今日の分を終えた印の「一段上がった数」に数えない。
 * 画面の部品は描かず、画面が使う純関数だけを確かめる（本番 DB には接続しない）。
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: { from: () => ({}) } }));

import type { AuxCardQuestion } from "@/lib/kobun/auxCard";
import { auxGrowthCounts, auxGrowthLine, advancedRows, localDateStamp, type AuxSrsLike } from "@/lib/kobun/todayGrammar";
import { savedGrowthOfAux, withdrawPromoted } from "@/components/grammar/AuxCardSession";
import { auxCardsMissing, reviewLoadPhase } from "@/pages/GrammarDojoReview";

const card = (...keys: string[]) => ({ parts: keys.map((key) => ({ key })) }) as unknown as AuxCardQuestion;
const drill = { id: "d1" } as never;

describe("R1-1：復習の画面の段（読み込んだあと）", () => {
  it("問題が無く、鍵を出せなかったときは error（「読み込めませんでした」）。鍵を出せたなら empty（「今日の分の復習はなし」）", () => {
    expect(reviewLoadPhase({ drills: [], cards: [], auxFailed: true })).toBe("error");
    expect(reviewLoadPhase({ drills: [], cards: [], auxFailed: false })).toBe("empty");
  });

  it("ドリルがあれば、鍵を出せなくてもドリルだけで始められる（ready。画面は「読み込めませんでした」も出す）", () => {
    expect(reviewLoadPhase({ drills: [drill], cards: [], auxFailed: true })).toBe("ready");
    expect(reviewLoadPhase({ drills: [], cards: [card("jm:a")], auxFailed: false })).toBe("ready");
  });

  it("期日の鍵のうち、どのカードにも入らない鍵があれば「出せなかった」（組み合わせのカードは2つの鍵を含む）", () => {
    expect(auxCardsMissing(["jm:a", "jm:b"], [card("jm:a"), card("jm:b")])).toBe(false);
    expect(auxCardsMissing(["jm:a", "jm:b"], [card("jm:b", "jm:a")])).toBe(false);
    expect(auxCardsMissing(["jm:a", "jm:b"], [card("jm:a")])).toBe(true);
    expect(auxCardsMissing(["jm:a"], [])).toBe(true);
    expect(auxCardsMissing([], [])).toBe(false);
  });
});

describe("R1-3：保存に失敗した鍵は「進んだ」に数えない", () => {
  const NOW = new Date("2026-12-14T09:00:00+09:00");
  const srs: Record<string, AuxSrsLike> = {
    "jm:a": { box: 2, next_review: "2026-12-13T09:00:00+09:00", last_review: "2026-12-10T09:00:00+09:00" },
    "jm:b": { box: 3, next_review: "2026-12-13T09:00:00+09:00", last_review: "2026-12-10T09:00:00+09:00" },
  };
  // jm:a・jm:b は正解（一段上がる）、jm:c ははじめての意味
  const answers = [
    { keys: ["jm:a"], partOk: [true], first: [true] },
    { keys: ["jm:b", "jm:c"], partOk: [true, true], first: [true, true] },
  ];

  it("失敗が無ければ、今までの growthOfAux と同じ（2つ一段上へ・1つはじめて）", () => {
    const rows = savedGrowthOfAux(answers, srs, new Set(), NOW);
    expect(auxGrowthCounts(rows)).toEqual({ promoted: 2, started: 1 });
    expect(advancedRows(rows).map((r) => r.key)).toEqual(["jm:a", "jm:b", "jm:c"]);
  });

  it("jm:b の保存に失敗したら、jm:b を「一段上へ」にも「進んだ意味」にも出さない（ほかはそのまま）", () => {
    const rows = savedGrowthOfAux(answers, srs, new Set(["jm:b"]), NOW);
    expect(auxGrowthCounts(rows)).toEqual({ promoted: 1, started: 1 });
    expect(advancedRows(rows).map((r) => r.key)).toEqual(["jm:a", "jm:c"]);
    expect(auxGrowthLine(rows)).not.toBeNull();
  });

  it("全部失敗したら、進みの行は出ない", () => {
    const rows = savedGrowthOfAux(answers, srs, new Set(["jm:a", "jm:b", "jm:c"]), NOW);
    expect(rows).toEqual([]);
    expect(auxGrowthLine(rows)).toBeNull();
  });

  it("今日の分を終えた印：あとで届いた失敗の分を「一段上がった数」から引く（今日の印だけ・0 より下げない）", () => {
    const today = { date: localDateStamp(NOW), n: 8, promoted: 2 };
    expect(withdrawPromoted(today, 1, NOW)).toEqual({ ...today, promoted: 1 });
    expect(withdrawPromoted(today, 5, NOW)).toEqual({ ...today, promoted: 0 });
    expect(withdrawPromoted(today, 0, NOW)).toBe(today);
    const yesterday = { date: "2026-12-13", n: 8, promoted: 2 };
    expect(withdrawPromoted(yesterday, 1, NOW)).toBe(yesterday);
    expect(withdrawPromoted(null, 1, NOW)).toBeNull();
  });
});
