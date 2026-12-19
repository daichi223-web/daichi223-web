import { readFileSync, existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BASHO, DEKIGOTO, addFound, basyoReady, dekigotoNow, inSeason, readFound, tokoro } from "@/lib/miyako/dekigoto";
import { guideOf } from "@/lib/miyako/guide";
import { plotsOf } from "@/lib/miyako/world";
import { KYOTO_STAGES } from "@/lib/kyoto";
import { STORAGE_KEYS } from "@/lib/storageKeys";

const jst = (s: string) => Date.parse(`${s}+09:00`);
const no = (id: string) => KYOTO_STAGES.findIndex((s) => s.id === id) + 1;
const ids = (built: number, hour: number, day: string) =>
  dekigotoNow({ built, hour, rise: 7, set: 17, ms: jst(`${day}T12:00:00`) }).map((d) => d.id);

describe("出来事の表", () => {
  it("27件。id は重ならず、段階は平安京のもの", () => {
    expect(DEKIGOTO).toHaveLength(27);
    expect(new Set(DEKIGOTO.map((d) => d.id)).size).toBe(27);
    for (const { stage } of [...DEKIGOTO, ...BASHO]) expect(KYOTO_STAGES.find((s) => s.id === stage)?.capital).toBe("平安京");
  });
  it("解説は、出来事のあとに常識（**）が1つ。130字まで", () => {
    for (const d of DEKIGOTO) {
      expect(d.kaisetsu.split("**"), d.name).toHaveLength(3);
      expect(d.kaisetsu.length, d.name).toBeLessThanOrEqual(134);
    }
  });
  it("本文へ飛ぶ教材は、その作品の教材として索引にある", () => {
    const index = JSON.parse(readFileSync("public/texts-v3/index.json", "utf8")) as unknown;
    const rows = (Array.isArray(index) ? index : (index as { texts: unknown[] }).texts) as { id: string; source: string }[];
    const withText = DEKIGOTO.filter((d) => d.text);
    expect(withText).toHaveLength(14);
    for (const d of withText) {
      expect(existsSync(`public/texts-v3/${d.text}.json`), d.name).toBe(true);
      expect(rows.find((r) => r.id === d.text)?.source, d.name).toContain(d.src);
    }
  });
  it("名のある場所には説明がある", () => {
    for (const b of BASHO) if (b.name) expect(guideOf("平安京", b.name), b.name).toBeTruthy();
  });
  it("出来事の場所は、自分の家の土地に選べない", () => {
    for (const { id, r } of BASHO) {
      const [x, y] = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
      expect(plotsOf("平安京").some((p) => x > p.x && x < p.x + 1 && y > p.y && y < p.y + 1), id).toBe(false);
    }
  });
});

describe("いつ起こるか", () => {
  const all = KYOTO_STAGES.length;
  it("平城京のあいだは起こらない。遷都すると、建物の要らないものから", () => {
    expect(ids(no("heijo-toin"), 12, "2027-01-20")).toEqual([]);
    expect(ids(no("heian-sento"), 12, "2027-01-20")).toEqual(["bodaiko", "ryoshu", "mushimezuru", "kinobori", "kyukon"]);
    expect(ids(no("heian-sento"), 20, "2027-01-20")).toEqual([
      "nekomata", "kazan-shukke", "tosa", "kazan-yumi", "ryoshu", "kyukon", "katatagae", "tsuiji", "haiin", "monogatari", "jimoku",
    ]);
  });
  it("昼と夜、季節で変わる。どれも1年のうちに必ず出る", () => {
    const hiru = ["mushimezuru", "oeyama", "inu-seimei", "kinobori", "kyukon"];
    expect(ids(all, 12, "2027-01-20")).toEqual(["bodaiko", "keisha", "okinamaro", "koroho", "ryoshu", ...hiru, "yukinari"]);
    expect(ids(all, 12, "2027-05-10")).toEqual(["bodaiko", "keisha", "okinamaro", "kuruma-arasoi", "ryoshu", ...hiru, "motosuke", "yukinari"]);
    const seen = new Set(["2027-01-20", "2027-02-10", "2027-04-10", "2027-05-10"].flatMap((d) => [...ids(all, 12, d), ...ids(all, 20, d)]));
    expect(seen.size).toBe(27);
  });
  it("日の出は昼、日の入りは夜", () => {
    expect(ids(all, 7, "2027-07-01")).toContain("bodaiko");
    expect(ids(all, 17, "2027-07-01")).not.toContain("bodaiko");
    expect(ids(all, 6.99, "2027-07-01")).toContain("tosa");
  });
  it("季節の境目は日本時間", () => {
    expect(inSeason("冬", jst("2026-11-30T23:59:00"))).toBe(false);
    expect(inSeason("冬", jst("2026-12-01T00:00:00"))).toBe(true);
    expect(inSeason("冬", jst("2027-02-28T23:59:00"))).toBe(true);
    expect(inSeason("冬", jst("2027-03-01T00:00:00"))).toBe(false);
    expect(inSeason("年の初め", jst("2026-12-31T23:59:00"))).toBe(false);
    expect(inSeason("年の初め", jst("2027-01-01T00:00:00"))).toBe(true);
    expect(inSeason("年の初め", jst("2027-03-01T00:00:00"))).toBe(false);
    expect(inSeason("梅のころ", jst("2027-01-31T23:59:00"))).toBe(false);
    expect(inSeason("梅のころ", jst("2027-02-01T00:00:00"))).toBe(true);
    expect(inSeason("桜のころ", jst("2027-04-15T23:59:00"))).toBe(true);
    expect(inSeason("桜のころ", jst("2027-04-16T00:00:00"))).toBe(false);
    expect(inSeason("春", jst("2027-02-28T23:59:00"))).toBe(false);
    expect(inSeason("春", jst("2027-03-01T00:00:00"))).toBe(true);
    expect(inSeason("春", jst("2027-06-01T00:00:00"))).toBe(false);
    expect(inSeason("葵祭の前", jst("2027-04-30T23:59:00"))).toBe(false);
    expect(inSeason("葵祭の前", jst("2027-05-01T00:00:00"))).toBe(true);
    expect(inSeason("葵祭の前", jst("2027-05-14T23:59:00"))).toBe(true);
    expect(inSeason("葵祭の前", jst("2027-05-15T00:00:00"))).toBe(false);
  });
  it("知らない段階は、いつまでもできない", () => expect(basyoReady("nai", 99)).toBe(false));
  it("歩く人は、はじめの所から進み、着いたらはじめに戻る", () => {
    const y = { e: "kuge", at: [0, 0], to: [10, 20], sec: 10 } as const;
    expect(tokoro(y, 0)).toEqual([0, 0]);
    expect(tokoro(y, 5)).toEqual([5, 10]);
    expect(tokoro(y, 10)).toEqual([0, 0]);
    expect(tokoro({ e: "kuge", at: [3, 4] }, 99)).toEqual([3, 4]);
  });
});

describe("図鑑の記録（端末）", () => {
  const box = new Map<string, string>();
  beforeEach(() => {
    box.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) });
  });
  it("見つけると増え、二度は数えない。並びは図鑑の順", () => {
    expect(readFound()).toEqual([]);
    addFound("ryoshu", []);
    addFound("ryoshu", ["ryoshu"]);
    addFound("bodaiko", ["ryoshu"]);
    expect(readFound()).toEqual(["bodaiko", "ryoshu"]);
  });
  it("知らない id・こわれた記録は数えない", () => {
    expect(addFound("nai", [])).toEqual([]);
    for (const v of ["こわれた", "{}", "null", '["nai",3]']) {
      box.set(STORAGE_KEYS.kyotoDekigoto, v);
      expect(readFound()).toEqual([]);
    }
  });
  it("保存できない端末でも、開いている間は増える", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("no"); },
      setItem: () => { throw new Error("no"); },
    });
    expect(addFound("tosa", addFound("bodaiko", []))).toEqual(["bodaiko", "tosa"]);
  });
});
