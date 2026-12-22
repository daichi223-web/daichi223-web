import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  KASANE_COLORS,
  KASANE_COST,
  KASANE_ITEMS,
  KASANE_SEASONS,
  SILK_PER,
  makeKasane,
  noteSilk,
  readKasane,
  silkFor,
  silkLeft,
  wearKasane,
} from "@/lib/kasane";
import { STORAGE_KEYS } from "@/lib/storageKeys";

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

const DAY = new Date(2026, 11, 22, 9);

describe("襲の表", () => {
  it("18種。id は重ならず、どれも見出しのまとまりに入り、五つの衣と単の色がある", () => {
    expect(KASANE_ITEMS).toHaveLength(18);
    expect(new Set(KASANE_ITEMS.map((k) => k.id)).size).toBe(18);
    const seasons = new Set(KASANE_SEASONS.map((s) => s.id));
    for (const k of KASANE_ITEMS) {
      expect(seasons.has(k.season)).toBe(true);
      expect(k.kinu).toHaveLength(5);
      for (const c of [...k.kinu, k.hitoe]) expect(KASANE_COLORS[c]).toBeTruthy();
      expect(k.quote.length).toBeGreaterThan(0);
    }
  });
});

describe("絹（noteSilk）", () => {
  it(`正解${SILK_PER}問ごとに1疋。増えた分だけ返し、合計は減らさない`, () => {
    expect(silkFor(49)).toBe(0);
    expect(silkFor(120)).toBe(2);
    expect(noteSilk(120)).toBe(2);
    expect(noteSilk(120)).toBe(0);
    expect(noteSilk(60)).toBe(0);
    expect(noteSilk(260)).toBe(3);
    expect(readKasane().earned).toBe(5);
  });
});

describe("仕立てる・着る", () => {
  it(`絹${KASANE_COST}疋で仕立て、はじめての襲はそのまま着る。足りなければ仕立てられない`, () => {
    noteSilk(SILK_PER * 7);
    expect(makeKasane("fuji", DAY)).toBe(true);
    let st = readKasane();
    expect(st.made).toEqual({ fuji: "2026-12-22" });
    expect(st.wearing).toBe("fuji");
    expect(silkLeft(st)).toBe(2);
    expect(makeKasane("fuji", DAY)).toBe(false);
    expect(makeKasane("shoubu", DAY)).toBe(false);
    noteSilk(SILK_PER * 10);
    expect(makeKasane("shoubu", DAY)).toBe(true);
    st = readKasane();
    expect(st.wearing).toBe("fuji");
    expect(wearKasane("shoubu")).toBe(true);
    expect(wearKasane("susuki")).toBe(false);
    expect(readKasane().wearing).toBe("shoubu");
  });

  it("壊れた値・知らない id・仕立てていない襲を着ている記録は捨てる", () => {
    store.set(STORAGE_KEYS.kasane, "{oops");
    expect(readKasane()).toEqual({ earned: 0, made: {}, wearing: null });
    store.set(STORAGE_KEYS.kasane, JSON.stringify({ earned: 3.7, made: { fuji: "2026-12-22", nazo: "x", shoubu: 1 }, wearing: "susuki" }));
    expect(readKasane()).toEqual({ earned: 3, made: { fuji: "2026-12-22" }, wearing: null });
  });
});
