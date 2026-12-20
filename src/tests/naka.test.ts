import { describe, expect, it } from "vitest";
import { SEIRYODEN } from "@/lib/miyako/seiryoden";
import { SHISHIN, SHISHINDEN, shishinAt } from "@/lib/miyako/shishinden";

describe("内裏の建物の中", () => {
  it.each([SEIRYODEN, SHISHINDEN])("$title：id は重ならず、読みはひらがな、解説は100字まで", ({ tokoro }) => {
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
