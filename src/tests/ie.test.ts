import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BIG_FIRST,
  IE_TEXT,
  LAND,
  OJI,
  OJI_NS,
  isOji,
  addressOf,
  innAt,
  joOf,
  nextText,
  readHomes,
  tierOf,
  writeHome,
  zoneFrom,
} from "@/lib/miyako/ie";
import { plotRect } from "@/lib/miyako/ieArt";
import { CAPS, SITES, plotsFor } from "@/lib/miyako/world";
import { STAGES } from "@/lib/nobleData";
import { STORAGE_KEYS } from "@/lib/storageKeys";
import { ESTATE_PARTS, GARDEN_RUNS_KEY, restoredCount } from "@/lib/garden";
import { READTEST_CLEARED_KEY } from "@/lib/readingClear";

const CAPITALS = ["平城京", "平安京"] as const;

describe("位と、家を建てられる所", () => {
  it("位の数と条の数がそろう：八位は八条から、一位は一条まで。無位は九条", () => {
    const KAN = ["", "一", "二", "三", "四", "五", "六", "七", "八"];
    for (const s of STAGES) {
      const want = s.rank === "無位" ? 9 : KAN.findIndex((k) => k && s.rank.includes(k));
      expect([s.rank, joOf(s.n)]).toEqual([s.rank, want]);
    }
  });
  it("位が上がると選べる土地は増えるだけ。どの位でも選べる土地がある", () => {
    for (const cap of CAPITALS) {
      let before = 0;
      for (const s of STAGES) {
        const can = plotsFor(cap, s.n);
        expect(can.length).toBeGreaterThanOrEqual(Math.max(40, before));
        expect(can.every((p) => p.y >= zoneFrom(s.n))).toBe(true);
        before = can.length;
      }
    }
  });
  it("土地は名所・宮・朱雀大路に掛からず、京の中にある", () => {
    for (const cap of CAPITALS) {
      const no = SITES.filter((s) => s.cap === cap && !s.fest).flatMap((s) => [s.r, ...(s.palace ?? [])]);
      for (const p of [...plotsFor(cap, 21), ...plotsFor(cap, 21, true)]) {
        const [a, b, c, d] = plotRect(p);
        expect(CAPS[cap].areas.some((r) => a >= r[0] && b >= r[1] && c <= r[2] && d <= r[3])).toBe(true);
        expect(no.some((r) => a < r[2] && c > r[0] && b < r[3] && d > r[1])).toBe(false);
        expect(a < 16.55 && c > 15.45 && d > 8).toBe(false);
      }
    }
  });
  it("4町の土地は大路をまたがず、河原院と長屋王の家の所を選べる", () => {
    for (const cap of CAPITALS) {
      const big = plotsFor(cap, 21, true);
      for (const p of big) {
        expect(Math.floor(p.x / 4)).toBe(Math.floor((p.x + 1) / 4));
        expect(Math.floor(p.y / 4)).toBe(Math.floor((p.y + 1) / 4));
      }
      expect(big).toContainEqual(BIG_FIRST[cap]);
    }
    expect([addressOf(BIG_FIRST.平安京), innAt("平安京", BIG_FIRST.平安京)]).toEqual(["左京 六条四坊", "源融の河原院"]);
    expect([addressOf(BIG_FIRST.平城京), innAt("平城京", BIG_FIRST.平城京)]).toEqual(["左京 三条二坊", "長屋王の家"]);
  });
});

describe("住所と大路の名", () => {
  it("朱雀大路の東が左京・西が右京。坊は朱雀大路から数える", () => {
    expect(addressOf({ x: 16, y: 8 })).toBe("左京 三条一坊");
    expect(addressOf({ x: 15, y: 35 })).toBe("右京 九条一坊");
    expect(addressOf({ x: 0, y: 0 })).toBe("右京 一条四坊");
    expect(addressOf({ x: 43, y: 19 })).toBe("左京 五条七坊"); // 平城京の外京
    expect(addressOf({ x: 31, y: -1 })).toBe("左京 北辺四坊"); // 平安京の北辺
  });
  it("条の南の端が、同じ名の大路", () => {
    for (const cap of CAPITALS)
      for (const [y, name] of OJI[cap])
        if (/^[二三四五六七八九]条大路$/.test(name)) expect(addressOf({ x: 16, y: y - 1 })).toContain(name.replace("大路", ""));
  });
});

describe("大路", () => {
  it("東西・南北とも4町ごとに名前があり、都の端まで抜けが無い", () => {
    for (const cap of CAPITALS) {
      const { areas } = CAPS[cap];
      const ew = OJI[cap].map(([y]) => y),
        ns = OJI_NS[cap].map(([x]) => x);
      expect([...ew, ...ns].every(isOji)).toBe(true);
      const want = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i).filter(isOji);
      expect(ew).toEqual(want(areas[0][1], areas[0][3]));
      expect(ns).toEqual(want(0, Math.max(...areas.map((r) => r[2]))));
    }
  });
});

describe("家の段と説明", () => {
  it("五位から半町、三位から1町", () => {
    const land = (rank: string) => LAND[tierOf(STAGES.find((s) => s.rank === rank)!.n)];
    expect(["無位", "正六上", "従五下", "正四上", "従三", "正一"].map(land)).toEqual([
      "4分の1町", "4分の1町", "半町", "半町", "1町", "1町",
    ]);
  });
  it("説明は130字まで。次に変わることは、いちばん上の段だけ無い", () => {
    for (const cap of CAPITALS) for (const t of Object.values(IE_TEXT[cap])) expect(t.length).toBeLessThanOrEqual(130);
    for (const s of STAGES) expect(nextText(s.n) === null).toBe(s.n === 21);
  });
});

describe("端末に覚えること", () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it("都ごとに1つ。移ると上書きし、もう片方の都の家は残る", () => {
    writeHome("平城京", { x: 18, y: 30 });
    writeHome("平安京", { x: 30, y: 22, big: true });
    writeHome("平安京", { x: 20, y: 6, big: true });
    expect(readHomes()).toEqual({ 平城京: { x: 18, y: 30 }, 平安京: { x: 20, y: 6, big: true } });
  });
  it("壊れた控えは無いものとする", () => {
    for (const v of ["{", "null", "[]", '{"平城京":{"x":"a"}}']) {
      localStorage.setItem(STORAGE_KEYS.kyotoHome, v);
      expect(readHomes()).toEqual({});
    }
  });
  it("院のよみがえった所の数：花の咲いた教材の数で、上限は全部の所", () => {
    expect(restoredCount()).toBe(0);
    const runs: Record<string, object> = {},
      cleared: Record<string, string[]> = {};
    for (let i = 0; i < 20; i++) {
      runs[`t${i}`] = { groups: ["a", "b"] };
      cleared[`t${i}`] = i < 3 ? ["a", "b"] : ["a"];
    }
    localStorage.setItem(GARDEN_RUNS_KEY, JSON.stringify(runs));
    localStorage.setItem(READTEST_CLEARED_KEY, JSON.stringify(cleared));
    expect(restoredCount()).toBe(3);
    for (const k of Object.keys(cleared)) cleared[k] = ["a", "b"];
    localStorage.setItem(READTEST_CLEARED_KEY, JSON.stringify(cleared));
    expect(restoredCount()).toBe(ESTATE_PARTS.length);
  });
});
