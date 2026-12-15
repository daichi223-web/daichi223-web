import { describe, it, expect } from "vitest";
import {
  KYOTO_STAGES,
  KYOTO_EACH_THRESHOLDS,
  entryYearOf,
  kyotoLine,
  kyotoView,
  peopleNeeded,
  totalNeeded,
  type KyotoTally,
} from "@/lib/kyoto";

const tally = (members: number, total: number, atLeast: Record<number, number>): KyotoTally => ({ members, total, atLeast });

describe("京都の段階の表", () => {
  it("段階は前ほど軽く、後ろほど重い（1人平均と1人の問題数）", () => {
    for (let i = 1; i < KYOTO_STAGES.length; i++) {
      expect(KYOTO_STAGES[i].avg).toBeGreaterThan(KYOTO_STAGES[i - 1].avg);
      expect(KYOTO_STAGES[i].each).toBeGreaterThanOrEqual(KYOTO_STAGES[i - 1].each);
      expect(KYOTO_STAGES[i].share).toBeGreaterThan(0);
      expect(KYOTO_STAGES[i].share).toBeLessThanOrEqual(1);
    }
    expect(new Set(KYOTO_STAGES.map((s) => s.id)).size).toBe(KYOTO_STAGES.length);
  });
  it("サーバーが人数を返す線は each を重複なく小さい順に", () => {
    expect(KYOTO_EACH_THRESHOLDS).toEqual([...new Set(KYOTO_STAGES.map((s) => s.each))].sort((a, b) => a - b));
  });
  it("人数と合計は登録者数の割合", () => {
    const suzaku = KYOTO_STAGES.find((s) => s.id === "suzaku")!;
    expect(peopleNeeded(suzaku, 331)).toBe(166); // 331 × 0.5 の切り上げ
    expect(peopleNeeded(suzaku, 29)).toBe(15);
    expect(peopleNeeded(suzaku, 1)).toBe(1);
    expect(totalNeeded(suzaku, 331)).toBe(331 * 30);
    expect(totalNeeded(suzaku, 0)).toBe(30);
  });
});

describe("京都の今", () => {
  it("2026-12-15 の本番の1年に近い数：6つ建って神泉苑を造っている", () => {
    // 登録331人・累計79,815問。150問以上の人数は本番では読んでいない（100問以上178人・200問以上119人の間）ので仮に150人
    const t = tally(331, 79815, { 5: 278, 10: 268, 20: 255, 30: 243, 50: 215, 100: 178, 150: 150, 250: 100, 400: 60 });
    const v = kyotoView(t);
    expect(v.built).toBe(6);
    expect(v.current?.id).toBe("shinsenen");
    expect(v.lackTotal).toBe(331 * 250 - 79815);
    expect(v.lackPeople).toBe(166 - 150);
    expect(kyotoLine(v)).toEqual({ head: "神泉苑を造っている", lack: "あと 2,935問・あと 16人が150問ずつ" });
  });
  it("問題数がそろっても人数が足りなければ建たない（人数だけ残る）", () => {
    const v = kyotoView(tally(10, 1000, { 5: 2, 10: 2 }));
    expect(v.built).toBe(0);
    expect(v.lackTotal).toBe(0);
    expect(v.lackPeople).toBe(1);
    expect(kyotoLine(v).lack).toBe("あと 1人が5問ずつ");
  });
  it("前の段階ができるまで後ろは建たない", () => {
    // 人数が5問の線だけ足りず、ほかは十分
    const all: Record<number, number> = {};
    for (const k of KYOTO_EACH_THRESHOLDS) all[k] = 100;
    all[5] = 0;
    expect(kyotoView(tally(100, 10_000_000, all)).built).toBe(0);
  });
  it("全部建ったら current は null、一言は最後の段階", () => {
    const all: Record<number, number> = {};
    for (const k of KYOTO_EACH_THRESHOLDS) all[k] = 100;
    const v = kyotoView(tally(100, 100 * 3000, all));
    expect(v.built).toBe(KYOTO_STAGES.length);
    expect(v.current).toBeNull();
    expect(kyotoLine(v)).toEqual({ head: KYOTO_STAGES[KYOTO_STAGES.length - 1].done, lack: null });
  });
});

describe("入学年度", () => {
  const jst = (s: string) => Date.parse(`${s}T00:00:00+09:00`);
  it("4月はじまりの年度 − 学年 + 1", () => {
    expect(entryYearOf(1, jst("2026-12-15"))).toBe(2026);
    expect(entryYearOf(2, jst("2027-04-01"))).toBe(2026);
    expect(entryYearOf(1, jst("2027-03-31"))).toBe(2026);
    expect(entryYearOf(3, jst("2029-03-31"))).toBe(2026);
    expect(entryYearOf(1, jst("2027-04-01"))).toBe(2027);
  });
});
