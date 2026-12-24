import { describe, expect, it } from "vitest";
import { HOGAKU, hogaku, kanshi, kyureki, tenichi, tomaru, tsukiNoNa } from "@/lib/miyako/koyomi";
import { plotsOf, SITES } from "@/lib/miyako/world";

const jst = (d: string) => Date.parse(`${d}T12:00:00+09:00`);
const hi = (d: string) => {
  const k = kyureki(jst(d));
  return k && `${k.tsuki}${k.hi}`;
};
describe("旧暦", () => {
  it("朔の日（国立天文台の暦要項）に一日になる", () => {
    for (const d of ["2026-11-09", "2026-12-09", "2027-02-07", "2027-03-08", "2027-04-07", "2027-05-06", "2027-06-05", "2027-07-04", "2027-08-02", "2027-09-01", "2027-09-30", "2027-10-29", "2027-11-28", "2027-12-28"])
      expect(kyureki(jst(d))?.day, d).toBe(1);
  });
  it("日本の旧正月（中国の暦より1日おそい年）と閏月", () => {
    expect(hi("2027-02-06")).toBe("十二月三十日");
    expect(hi("2027-02-07")).toBe("正月一日");
    expect(hi("2028-06-23")).toBe("閏五月一日");
    expect(hi("2031-04-22")).toBe("閏三月一日");
    expect(hi("2032-11-03")).toBe("十月一日");
    expect(kyureki(jst("2026-10-10"))).toBeNull();
    expect(kyureki(jst("2040-01-01"))).toBeNull();
  });
  it("2028年から先も、国立天文台の伝統的七夕・中秋の名月と、正月一日の日が合う", () => {
    expect(hi("2028-08-26")).toBe("七月七日");
    expect(hi("2029-09-22")).toBe("八月十五日");
    for (const d of ["2028-01-27", "2029-02-13", "2030-02-03", "2031-01-23", "2032-02-11"]) expect(hi(d), d).toBe("正月一日");
  });
  it("表の全部の日が、日本と同じ UTC+9 で朔を決める暦（Node の dangi 暦）と、月・日・閏月まで合う", () => {
    const f = new Intl.DateTimeFormat("en-u-ca-dangi", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" });
    let n = 0;
    for (let t = jst("2026-10-11"); ; t += 86400e3, n++) {
      const k = kyureki(t);
      if (!k) break;
      const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value]));
      expect(`${k.month}${k.uruu ? "bis" : ""}/${k.day}`, new Date(t).toISOString().slice(0, 10)).toBe(`${p.month}/${p.day}`);
    }
    expect(n).toBeGreaterThan(2300);
    // 表の次の日も一日＝最後の月の大小も合っている
    expect(f.formatToParts(jst("2026-10-11") + n * 86400e3).find((x) => x.type === "day")?.value).toBe("1");
  });
  it("日付は日本時間の0時に変わる", () => {
    expect(kyureki(Date.parse("2026-12-19T23:59:00+09:00"))?.hi).toBe("十一日");
    expect(kyureki(Date.parse("2026-12-20T00:00:00+09:00"))).toMatchObject({ hi: "十二日", name: "霜月", kisetsu: "冬" });
  });
});
describe("干支と天一神", () => {
  it("干支", () => {
    expect(kanshi(jst("2000-01-01")).name).toBe("戊午");
    expect(kanshi(jst("1960-12-06")).name).toBe("戊辰");
    expect(kanshi(jst("2026-12-18"))).toEqual({ name: "丙寅", yomi: "ひのえ とら" });
  });
  it("めぐる方角と残りの日数。60日でひとめぐりし、16日は天にいる", () => {
    const f = (d: string) => { const t = tenichi(jst(d)); return `${t.muki === null ? "天" : HOGAKU[t.muki]}${t.ato}`; };
    expect(["2026-12-17", "2026-12-18", "2026-12-22", "2026-12-23", "2026-12-29", "2027-01-03", "2027-01-09", "2027-01-14", "2027-01-29", "2027-01-30"].map(f))
      .toEqual(["東南1", "南5", "南1", "西南6", "西5", "西北6", "北5", "天16", "天1", "東北6"]);
    const n = [...Array(60)].map((_, i) => tenichi(jst("2026-12-18") + i * 86400e3).muki);
    expect(n.filter((m) => m === null).length).toBe(16);
  });
});
describe("方違え", () => {
  it("方角（地図は上が北、右が東）", () => {
    expect([[0, -5], [5, -5], [5, 0], [5, 5], [0, 5], [-5, 5], [-5, 0], [-5, -5]].map((p) => HOGAKU[hogaku([0, 0], p as [number, number])])).toEqual(HOGAKU);
  });
  it("泊まる家は、家からも塞がらず、そこから行き先へも塞がらない", () => {
    const saki = SITES.filter((s) => s.cap === "平安京" && !s.far).map((s) => [(s.r[0] + s.r[2]) / 2, (s.r[1] + s.r[3]) / 2] as [number, number]);
    let n = 0;
    for (const q of plotsOf("平安京").filter((_, i) => i % 9 === 0))
      for (const d of saki) {
        const ie: [number, number] = [q.x + 0.5, q.y + 0.5], m = hogaku(ie, d), p = tomaru(ie, d, m);
        expect(p, `${ie} ${d}`).not.toBeNull();
        expect(hogaku(ie, p!)).not.toBe(m);
        expect(hogaku(p!, d)).not.toBe(m);
        n++;
      }
    expect(n).toBeGreaterThan(500);
  });
});
it("月の名はどの日にもある", () => {
  for (let d = 1; d <= 30; d++) expect(tsukiNoNa(d).text.length).toBeGreaterThan(8);
  expect(tsukiNoNa(16).name).toContain("十六夜");
});
