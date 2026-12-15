import { describe, it, expect } from "vitest";
import { pickHomeCohort } from "@/lib/ranking";
import {
  KYOTO_STAGES,
  KYOTO_EACH_THRESHOLDS,
  kyotoCapital,
  entryYearOf,
  gradeOfEntryYear,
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
    const suzaku = KYOTO_STAGES.find((s) => s.id === "heijo-suzaku")!;
    expect(peopleNeeded(suzaku, 331)).toBe(166); // 331 × 0.5 の切り上げ
    expect(peopleNeeded(suzaku, 29)).toBe(15);
    expect(peopleNeeded(suzaku, 1)).toBe(1);
    expect(totalNeeded(suzaku, 331)).toBe(331 * 25);
    expect(totalNeeded(suzaku, 0)).toBe(25);
  });
});

describe("京都の今", () => {
  it("2026-12-15 の本番の1年：平城京の7つが建って唐招提寺を造っている", () => {
    // 登録331人・累計79,821問・100問以上178人・150問以上140人（本番の集計）。20・80問以上は読んでいないので間の仮の値
    const t = tally(331, 79821, { 5: 278, 10: 268, 20: 255, 30: 243, 50: 215, 80: 190, 100: 178, 150: 140, 200: 119, 250: 96 });
    const v = kyotoView(t);
    expect(v.built).toBe(7);
    expect(v.current?.id).toBe("toshodaiji");
    expect(kyotoCapital(v)).toBe("平城京");
    expect(v.lackTotal).toBe(331 * 260 - 79821);
    expect(v.lackPeople).toBe(166 - 140);
    expect(kyotoLine(v)).toEqual({ head: "唐招提寺を造っている", lack: "あと 6,239問・あと 26人が150問ずつ" });
  });
  it("平城京が全部できたら平安遷都に入る（都が平安京に変わる）", () => {
    const all: Record<number, number> = {};
    for (const k of KYOTO_EACH_THRESHOLDS) all[k] = 0;
    for (const k of [5, 10, 20, 30, 50, 80, 100, 150]) all[k] = 100;
    const v = kyotoView(tally(100, 100 * 300, all));
    expect(v.built).toBe(8);
    expect(v.last?.id).toBe("toshodaiji");
    expect(v.current?.id).toBe("heian-sento");
    expect(kyotoCapital(v)).toBe("平安京");
    expect(kyotoLine(v).head).toBe("平安京への遷都を進めている");
  });
  it("段階は平城京が先で、そのあと平安京だけ", () => {
    const caps = KYOTO_STAGES.map((s) => s.capital);
    const firstHeian = caps.indexOf("平安京");
    expect(caps.slice(0, firstHeian).every((c) => c === "平城京")).toBe(true);
    expect(caps.slice(firstHeian).every((c) => c === "平安京")).toBe(true);
    expect(KYOTO_STAGES[0].id).toBe("heijo-sento");
    expect(KYOTO_STAGES[firstHeian].id).toBe("heian-sento");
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

describe("代の今の学年", () => {
  const jst = (s: string) => Date.parse(`${s}T00:00:00+09:00`);
  it("入学年度から今の学年（entryYearOf の逆）", () => {
    expect(gradeOfEntryYear(2026, jst("2026-12-15"))).toBe(1);
    expect(gradeOfEntryYear(2025, jst("2026-12-15"))).toBe(2);
    expect(gradeOfEntryYear(2026, jst("2027-04-01"))).toBe(2);
    for (const g of [1, 2, 3]) expect(gradeOfEntryYear(entryYearOf(g, jst("2027-01-10")), jst("2027-01-10"))).toBe(g);
  });
});

describe("先生がホームで見る代", () => {
  const c = (entryYear: number, grade: number) => ({ entryYear, grade, kyoto: { members: 1, total: 0, atLeast: {} } });
  const list = [c(2026, 1), c(2025, 2), c(2024, 3)];
  it("選んだ代 → 先生の登録の学年 → いちばん下の学年", () => {
    expect(pickHomeCohort(list, 2024, 1)?.grade).toBe(3);
    expect(pickHomeCohort(list, null, 2)?.grade).toBe(2);
    expect(pickHomeCohort(list, 2019, null)?.grade).toBe(1);
    expect(pickHomeCohort([], null, 1)).toBeNull();
  });
});
