import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  KASANE_COLORS,
  KASANE_COST,
  KASANE_ITEMS,
  KASANE_SEASONS,
  SILK_PER,
  dyeKasaneLoose,
  layersOf,
  makeKasane,
  missingOf,
  noteSilk,
  readKasane,
  setKasaneTarget,
  silkFor,
  silkLeft,
  targetOf,
  wearKasane,
} from "@/lib/kasane";
import { STORAGE_KEYS } from "@/lib/storageKeys";
import { KasaneChest } from "@/components/kasane/Kasane";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";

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

describe("材料", () => {
  it(`どの襲も材料は五つの衣と単の${KASANE_COST}枚`, () => {
    for (const k of KASANE_ITEMS) expect(layersOf(k)).toEqual([...k.kinu, k.hitoe]);
    expect(KASANE_COST).toBe(6);
  });
});

describe("絹（noteSilk）", () => {
  it(`正解${SILK_PER}問ごとに1疋、目標に足りない色を外の衣から。合計は減らさない`, () => {
    expect(silkFor(49)).toBe(0);
    expect(silkFor(120)).toBe(2);
    // 目標を選んでいない → 表の最初の「紅の匂」（濃き紅・紅・紅・薄き紅・薄き紅、単は紅梅）
    expect(noteSilk(120)).toEqual({ colors: ["kurenai-koki", "kurenai"], target: "kurenai-no-nioi", need: 4 });
    expect(noteSilk(120)).toBeNull();
    expect(noteSilk(60)).toBeNull();
    expect(noteSilk(260)).toEqual({ colors: ["kurenai", "kurenai-usuki", "kurenai-usuki"], target: "kurenai-no-nioi", need: 1 });
    expect(noteSilk(300)).toEqual({ colors: ["koubai"], target: "kurenai-no-nioi", need: 0 });
    const st = readKasane();
    expect(st.earned).toBe(6);
    expect(silkLeft(st)).toBe(6);
    expect(missingOf(st, "kurenai-no-nioi")).toEqual([]);
  });

  it("目標がそろったら、次の絹は表の順でほかのまだの襲に足りない色", () => {
    noteSilk(SILK_PER * 6);
    expect(noteSilk(SILK_PER * 7)?.colors).toEqual(["koubai-usuki"]);
  });

  it("目標を選ぶと、その襲に足りない色が届く。届いた絹は目標を替えても手元に残る", () => {
    expect(setKasaneTarget("fuji")).toBe(true);
    expect(noteSilk(SILK_PER * 2)).toEqual({ colors: ["usuiro-koki", "usuiro"], target: "fuji", need: 4 });
    expect(setKasaneTarget("kakitsubata")).toBe(true);
    // 杜若も薄色の匂ひて三から始まるので、届いた2疋がそのまま当たる
    expect(missingOf(readKasane(), "kakitsubata")).toEqual(["usuiro-usuki", "ao-koki", "ao-usuki", "kurenai"]);
    expect(silkLeft(readKasane())).toBe(2);
  });
});

describe("仕立てる・着る", () => {
  it("6色そろえば仕立て、絹を使う。はじめての襲はそのまま着る。目標は外れて次のまだの襲へ", () => {
    setKasaneTarget("fuji");
    noteSilk(SILK_PER * 5);
    expect(makeKasane("fuji", DAY)).toBe(false);
    noteSilk(SILK_PER * 7);
    expect(makeKasane("fuji", DAY)).toBe(true);
    let st = readKasane();
    expect(st.made).toEqual({ fuji: "2026-12-22" });
    expect(st.wearing).toBe("fuji");
    expect(st.target).toBeNull();
    expect(targetOf(st)).toBe("kurenai-no-nioi");
    // 7疋目は藤がそろったあとに届いたので、表の最初の「紅の匂」の濃き紅
    expect(st.silks).toEqual({ "kurenai-koki": 1 });
    expect(makeKasane("fuji", DAY)).toBe(false);
    expect(setKasaneTarget("fuji")).toBe(false);
    expect(wearKasane("susuki")).toBe(false);
    setKasaneTarget("shoubu");
    noteSilk(SILK_PER * 13);
    expect(makeKasane("shoubu", DAY)).toBe(true);
    st = readKasane();
    expect(st.wearing).toBe("fuji");
    expect(wearKasane("shoubu")).toBe(true);
    expect(readKasane().wearing).toBe("shoubu");
  });

  it("2026-12-22 版の記録は、使っていない絹を「まだ染めていない絹」にして、目標の色に染められる", () => {
    store.set(STORAGE_KEYS.kasane, JSON.stringify({ earned: 7, made: { fuji: "2026-12-22" }, wearing: "fuji" }));
    let st = readKasane();
    expect(st).toEqual({ earned: 7, silks: {}, loose: 2, target: null, made: { fuji: "2026-12-22" }, wearing: "fuji" });
    expect(silkLeft(st)).toBe(2);
    expect(setKasaneTarget("shoubu")).toBe(true);
    st = readKasane();
    expect(st.loose).toBe(0);
    expect(st.silks).toEqual({ "ao-koki": 1, "ao-usuki": 1 });
    expect(dyeKasaneLoose()).toBe(false);
    // 次に正解が増えたときも、合計は 7 疋から数える
    expect(noteSilk(SILK_PER * 8)?.colors).toEqual(["shiro"]);
  });

  it("壊れた値・知らない id や色・仕立てていない襲を着ている記録は捨てる", () => {
    store.set(STORAGE_KEYS.kasane, "{oops");
    expect(readKasane()).toEqual({ earned: 0, silks: {}, loose: 0, target: null, made: {}, wearing: null });
    store.set(
      STORAGE_KEYS.kasane,
      JSON.stringify({
        earned: 3.7,
        silks: { kurenai: 2.4, nazo: 3, ki: -1 },
        loose: "x",
        target: "fuji",
        made: { fuji: "2026-12-22", nazo: "x", shoubu: 1 },
        wearing: "susuki",
      }),
    );
    expect(readKasane()).toEqual({ earned: 3, silks: { kurenai: 2 }, loose: 0, target: null, made: { fuji: "2026-12-22" }, wearing: null });
  });
});

describe("衣箱（KasaneChest）", () => {
  const show = () => renderToStaticMarkup(createElement(KasaneChest));
  it("仕立てた襲が無く、絹もそろっていなければ、何も出さない。あれば、着ている襲を出す", () => {
    expect(show()).toBe("");
    store.set(STORAGE_KEYS.kasane, JSON.stringify({ earned: 3, silks: { kurenai: 3 } }));
    expect(show()).toBe("");
    store.set(STORAGE_KEYS.kasane, JSON.stringify({ earned: 7, silks: { kurenai: 1 }, made: { fuji: "2026-12-22" }, wearing: "fuji" }));
    expect(show()).toContain("藤");
    expect(show()).not.toMatch(/絹|目標|疋/);
  });
  it("6色の絹がもうそろっている人には、衣箱を出す（仕立てられる）", () => {
    noteSilk(SILK_PER * 6);
    expect(show()).toContain("襲の衣箱");
    expect(makeKasane("kurenai-no-nioi", DAY)).toBe(true);
    expect(show()).toContain("紅の匂");
  });
  it("クイズの結果画面では、絹を配らない", () => {
    expect(readFileSync("src/components/quiz/QuizResultScreen.tsx", "utf8")).not.toMatch(/noteSilk|SilkGift|賜り物/);
  });
});
