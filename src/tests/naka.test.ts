import { describe, expect, it } from "vitest";
import { SEIRYODEN } from "@/lib/miyako/seiryoden";
import { DAIRI } from "@/lib/miyako/dairi";
import { KOKYU, KOKYU_TOKORO } from "@/lib/miyako/kokyu";
import { SHISHIN, SHISHINDEN, shishinAt } from "@/lib/miyako/shishinden";

describe("内裏の建物の中", () => {
  it.each([SEIRYODEN, SHISHINDEN, KOKYU])("$title：id は重ならず、読みはひらがな、解説は100字まで", ({ tokoro }) => {
    expect(new Set(tokoro.map((t) => t.id)).size).toBe(tokoro.length);
    for (const t of tokoro) {
      expect(t.yomi, t.name).toMatch(/^[ぁ-ん（）]+$/);
      expect([...t.text].length, t.name).toBeLessThanOrEqual(100);
    }
  });
});

describe("紫宸殿と南庭", () => {
  const no = (id: string) => SHISHIN.find((t) => t.id === id)!;
  it("23か所。どれも絵の中にあり、名札を押すとその解説になる", () => {
    expect(SHISHIN).toHaveLength(23);
    for (const { r, fuda, name, id } of SHISHIN) {
      expect(r[0] >= 0 && r[1] >= 0 && r[2] <= SHISHINDEN.w && r[3] <= SHISHINDEN.h && r[0] < r[2] && r[1] < r[3], name).toBe(true);
      expect(shishinAt(fuda![0] + 4, fuda![1] + 4)?.id, name).toBe(id);
    }
  });
  it("桜は東（右）、橘は西（左）。門と殿舎も東西が合う", () => {
    for (const [nishi, higashi] of [["tachibana", "sakura"], ["gekka", "nikka"], ["kyosho", "giyo"], ["anpuku", "shunko"]]) expect(no(nishi).r[2]).toBeLessThan(no(higashi).r[0]);
  });
});

describe("後宮", () => {
  it("20か所。どれも絵の中にあり、名札を押すとその解説になる", () => {
    expect(KOKYU_TOKORO).toHaveLength(20);
    for (const { r, fuda, name, id } of KOKYU_TOKORO) {
      expect(r[0] >= 0 && r[1] >= 0 && r[2] <= KOKYU.w && r[3] <= KOKYU.h && r[0] < r[2] && r[1] < r[3], name).toBe(true);
      expect(KOKYU.at(fuda![0] + 4, fuda![1] + 4)?.id, name).toBe(id);
    }
  });
  it("七殿五舎がそろい、屋根の真ん中を押すとその殿舎になる。並びは地図と同じ", () => {
    const na = "弘徽殿 登華殿 貞観殿 常寧殿 承香殿 宣耀殿 麗景殿 飛香舎 凝華舎 襲芳舎 昭陽舎 淑景舎".split(" ");
    const c = na.map((n) => { const t = KOKYU_TOKORO.find((k) => k.name.startsWith(n))!, d = DAIRI.find((b) => b.name === n)!; return { n, x: t.fuda![0], y: t.fuda![1], dx: (d.px[0] + d.px[2]) / 2, dy: (d.px[1] + d.px[3]) / 2 }; });
    for (const a of c) for (const b of c) {
      if (a.dx + 60 < b.dx) expect(a.x, a.n + b.n).toBeLessThan(b.x);
      if (a.dy + 30 < b.dy) expect(a.y, a.n + b.n).toBeLessThan(b.y);
    }
  });
});
