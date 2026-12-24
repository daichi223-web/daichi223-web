import { describe, expect, it } from "vitest";
import { gyojiOf, madaSaki, SHOGATSU } from "@/lib/miyako/gyoji";
import texts from "@/data/textsV3Index.json";

const jst = (d: string) => Date.parse(`${d}T12:00:00+09:00`);
const ids = (d: string) => gyojiOf(jst(d)).map((g) => g.id);
describe("正月の行事", () => {
  it("2027年の正月（旧暦の一日は2月7日）", () => {
    const hi: Record<string, string[]> = {
      "2027-02-06": [], "2027-02-07": ["shihohai", "kazoe"], "2027-02-08": [], "2027-02-13": ["aouma"], "2027-02-14": ["nenohi"],
      "2027-02-17": ["uzue", "agatameshi"], "2027-02-19": ["agatameshi"], "2027-02-20": ["otokotoka"], "2027-02-21": ["mochigayu"], "2027-02-22": ["toka"],
      "2027-02-26": [], "2027-03-01": [], "2027-01-01": [],
    };
    for (const [d, w] of Object.entries(hi)) expect(ids(d), d).toEqual(w);
  });
  it("どの年も、子の日と卯の日は正月に1度だけ出る", () => {
    for (let y = 2027; y <= 2032; y++) {
      const all = [...Array(90)].flatMap((_, i) => gyojiOf(jst(`${y}-01-01`) + i * 86400e3).map((g) => g.id));
      for (const g of SHOGATSU) expect(all.filter((x) => x === g.id).length, `${y} ${g.id}`).toBe(g.id === "agatameshi" ? 3 : 1);
    }
  });
  it("今の暦の1月1日〜7日だけ、旧暦の正月の日を出す", () => {
    expect(madaSaki(jst("2027-01-01"))?.text).toContain("旧暦ではまだ十一月である。今年は、旧暦の正月一日が、今の暦の2月7日に当たる。");
    expect(madaSaki(jst("2028-01-07"))?.text).toContain("今の暦の1月27日に当たる。");
    for (const [y, w] of [["2030", "2月3日"], ["2031", "1月23日"], ["2032", "2月11日"]]) expect(madaSaki(jst(`${y}-01-01`))?.text, y).toContain(w);
    for (const d of ["2026-12-31", "2027-01-08", "2027-02-01", "2027-12-01"]) expect(madaSaki(jst(d)), d).toBeNull();
    // 日付は、日本時間の0時に変わる
    expect(madaSaki(Date.parse("2027-01-01T00:00:00+09:00"))?.text).toContain("今の暦の2月7日に当たる。");
    expect(madaSaki(Date.parse("2027-01-08T00:00:00+09:00"))).toBeNull();
  });
  it("つなぐ教材の名は、教材の題と同じ", () => {
    for (const y of SHOGATSU.flatMap((g) => g.yomu ?? [])) expect((texts as { id: string; title: string }[]).find((t) => t.id === y.id)?.title).toBe(y.name);
  });
});
