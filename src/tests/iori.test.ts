import { afterEach, describe, expect, it, vi } from "vitest";
import { KYOTO_STAGES } from "@/lib/kyoto";
import { P } from "@/lib/miyako/art";
import { IORI, MY_IORI, ioriOf, readIori, writeIori } from "@/lib/miyako/iori";
import { kisetsuOf } from "@/lib/miyako/iorie";
import { CAPS, makeWorld } from "@/lib/miyako/world";
import { IORI_NAKA } from "@/lib/miyako/yamazato";

const jst = (d: string) => Date.parse(`${d}+09:00`);
describe("山里の庵", () => {
  afterEach(() => void vi.unstubAllGlobals());
  it("5か所。地図の近くの、都の外にあり、方角が札と合う", () => {
    expect(IORI).toHaveLength(5);
    const [, b, c, d] = CAPS["平安京"].bounds;
    for (const { p, name, muki, yomi } of IORI) {
      expect(p[0] >= -10 && p[0] <= c && p[1] >= b && p[1] <= d, name).toBe(true);
      expect(p[0] > 32 || p[0] < 0 || p[1] > 36 || p[1] < -2, name).toBe(true);
      if (muki.includes("東")) expect(p[0], name).toBeGreaterThan(16);
      if (muki.includes("西")) expect(p[0], name).toBeLessThan(16);
      if (muki.includes("南")) expect(p[1], name).toBeGreaterThan(36);
      if (muki.includes("北")) expect(p[1], name).toBeLessThan(0);
      expect(yomi).toMatch(/^[ぁ-ん]+$/);
    }
  });
  it.each(IORI.map((i) => [i.name, i] as const))("%sに住むと、庵が雲に隠れず、その札は消えてほかの4か所の札が残る", (_, i) => {
    // 絵は描かない（テストの環境に canvas が無いので、何もしない物を渡す）
    const g: unknown = new Proxy(() => g, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : g), set: () => true });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => g }) });
    const w = makeWorld({ capital: "平安京", built: KYOTO_STAGES.length, wood: 0, men: 0, stock: 0, iori: i.id });
    const [x, y] = P(...i.p);
    for (const c of w.clouds) expect(Math.abs(c.p[0] - x) < c.w / 2 + 60 && Math.abs(c.p[1] - y) < c.w * 0.2 + 60).toBe(false);
    expect(w.labels.filter((l) => l.t === MY_IORI)).toHaveLength(1);
    expect(w.labels.filter((l) => l.sub).map((l) => l.t)).toEqual(IORI.filter((o) => o !== i).map((o) => o.name));
  });
  describe("覚える", () => {
    it("選んだ所を覚え、都へ戻ると消える。知らない所は無しにする", () => {
      const m = new Map<string, string>();
      vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) });
      expect(readIori()).toBeNull();
      writeIori("hino");
      expect(readIori()).toBe("hino");
      writeIori(null);
      expect(m.size).toBe(0);
      writeIori("nai");
      expect(readIori()).toBeNull();
      expect(ioriOf(null)).toBeUndefined();
    });
  });
});
describe("庵の中", () => {
  it("季節は日本時間の月で決まる", () => {
    expect(["2027-02-28T23:59", "2027-03-01T00:00", "2027-05-31T23:59", "2027-06-01T00:00", "2027-09-01T00:00", "2027-11-30T23:59", "2027-12-01T00:00"].map((d) => kisetsuOf(jst(d)))).toEqual(["冬", "春", "春", "夏", "秋", "秋", "冬"]);
  });
  it("5か所とも、絵と元の本文がある", () => {
    expect(Object.keys(IORI_NAKA).sort()).toEqual(IORI.map((i) => i.id).sort());
    for (const { hon, name } of IORI) expect(hon.every(Boolean), name).toBe(true);
  });
  it.each(IORI.flatMap((i) => (["春", "夏", "秋", "冬"] as const).map((k) => [i.name, k, i.id] as const)))("%sの%s：絵の中にあり、名札を押すとその解説になる。解説は100字まで", (_, k, iori) => {
    const n = IORI_NAKA[iori](k, false), l = n.tokoro;
    expect(l.length).toBeGreaterThanOrEqual(10);
    expect(new Set(l.map((t) => t.id)).size).toBe(l.length);
    expect(new Set(l.map((t) => t.name)).size).toBe(l.length);
    for (const { r, fuda, name, id, yomi, text } of l) {
      expect(r[0] >= 0 && r[1] >= 0 && r[2] <= n.w && r[3] <= n.h && r[0] < r[2] && r[1] < r[3], name).toBe(true);
      expect(n.at(fuda![0] + 4, fuda![1] + 4)?.id, name).toBe(id);
      expect(n.at((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)?.id, name).toBe(id);
      expect(yomi, name).toMatch(/^[ぁ-ん]+$/);
      expect([...text].length, name).toBeLessThanOrEqual(100);
    }
  });
});
