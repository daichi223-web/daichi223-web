import { describe, expect, it } from "vitest";
import { HEYA, SEIRYO_H, SEIRYO_W, heyaAt, mannaka } from "@/lib/miyako/seiryoden";

describe("清涼殿の中", () => {
  it("25か所。id は重ならない", () => {
    expect(HEYA).toHaveLength(25);
    expect(new Set(HEYA.map((h) => h.id)).size).toBe(25);
  });
  it("読みはひらがな、解説は100字まで", () => {
    for (const h of HEYA) {
      expect(h.yomi, h.name).toMatch(/^[ぁ-ん]+$/);
      expect([...h.text].length, h.name).toBeLessThanOrEqual(100);
    }
  });
  it("どの部屋も絵の中にあり、真ん中を押すとその部屋の解説になる", () => {
    for (const h of HEYA) {
      const [x, y] = mannaka(h);
      expect(x > 0 && x < SEIRYO_W && y > 0 && y < SEIRYO_H, h.name).toBe(true);
      expect(heyaAt(x, y)?.id, h.name).toBe(h.id);
    }
  });
  it("建物の外の何も無い所では、解説は出ない", () => expect(heyaAt(2, 660)).toBeUndefined());
});
