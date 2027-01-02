import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TamawariShelf } from "@/components/tamawari/TamawariShelf";
import { TAMAWARI_ART, TAMAWARI_GROUPS, TAMAWARI_ITEMS, readTamawari, tamawariImage } from "@/lib/tamawari";
import { TAMAWARI_MUKASHI } from "@/lib/tamawariMukashi";

// 内裏のページ（別の HTML）が直接書き込む鍵。STORAGE_KEYS を通さず、約束の文字列のまま確かめる
const KEY = "kobun.tamawari.items";
let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

describe("賜り物の表", () => {
  it("場面の品9つ。id は内裏のページとの約束", () => {
    expect(TAMAWARI_ITEMS.map((t) => t.id)).toEqual(["senji", "kezurikuzu", "kaishi", "momonohana", "kawarake", "kokinshu", "kokiden-no-fumi", "takaie-no-hone", "fuji-no-kemuri"]);
    const groups = TAMAWARI_GROUPS.map((g) => g.id);
    for (const t of TAMAWARI_ITEMS) expect(groups).toContain(t.group);
  });

  it("説明の「」の中の原文は、教材の本文にそのままある", () => {
    const honbun: Record<string, string> = { senji: "e1e23236de", kezurikuzu: "3b84921e74", kaishi: "18019954e6", momonohana: "ff9c2346eb", kawarake: "b8832b8fec", kokinshu: "bb32c7b026", "kokiden-no-fumi": "f7aee682ff", "takaie-no-hone": "6f8c66024b", "fuji-no-kemuri": "067781f251" };
    for (const t of TAMAWARI_ITEMS) {
      const d = JSON.parse(readFileSync(`public/texts-v3/${honbun[t.id]}.json`, "utf8")) as { title: string; sentences: { originalText: string }[] };
      const text = d.sentences.map((s) => s.originalText).join("");
      expect(t.link).toContain(`教材「${d.title}」`);
      expect(t.how).toContain(d.title);
      const quotes = [...`${t.text}${t.link}`.matchAll(/「([^」]+)」/g)].map((m) => m[1]).filter((q) => q !== d.title);
      expect(quotes.length, t.id).toBeGreaterThan(0);
      for (const q of quotes) expect(text, `${t.id}：${q}`).toContain(q);
    }
  });
});

describe("前の品の残り31品（tamawariMukashi）", () => {
  it("31品が残っていて、どの画面からも読み込まない", () => {
    expect(TAMAWARI_MUKASHI).toHaveLength(31);
    const src = path.resolve(__dirname, "..");
    const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/^tests[\\/]/.test(f));
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((f) => /(from|import)\s*\(?\s*["'][^"']*tamawariMukashi["']/.test(readFileSync(path.join(src, f), "utf8")))).toEqual([]);
  });
});

describe("記録（readTamawari）", () => {
  it("内裏のページが書いた形を読む", () => {
    store.set(KEY, '{"kaishi":"2027-01-01"}');
    expect(readTamawari()).toEqual({ kaishi: "2027-01-01" });
  });

  it("前の31品・知らない id・壊れた値は捨てる。記録は書き換えない", () => {
    const raw = JSON.stringify({ ...Object.fromEntries(TAMAWARI_MUKASHI.map((t) => [t.id, "2026-12-21"])), nazo: "2027-01-01", senji: 3, kawarake: "2027-01-02" });
    store.set(KEY, raw);
    expect(readTamawari()).toEqual({ kawarake: "2027-01-02" });
    expect(store.get(KEY)).toBe(raw);
    for (const bad of ["{oops", "null", "[]", "3"]) {
      store.set(KEY, bad);
      expect(readTamawari()).toEqual({});
    }
  });
});

describe("棚（TamawariShelf）", () => {
  const show = () => renderToStaticMarkup(createElement(TamawariShelf));
  it("いまの品を1つも持っていなければ、何も出さない（前の品だけの人も）", () => {
    expect(show()).toBe("");
    store.set(KEY, '{"hiougi":"2026-12-21"}');
    expect(show()).toBe("");
  });

  it("持っている物だけを並べ、まだの物・全部の数は出さない", () => {
    store.set(KEY, '{"kaishi":"2027-01-01"}');
    const html = show();
    expect(html).toContain("賜り物の棚");
    expect(html).toContain("/tamawari/kaishi.webp");
    expect(html).not.toMatch(/🔒|\d\/\d|senji|kezurikuzu|momonohana|kawarake/);
  });
});

describe("絵（TAMAWARI_ART）", () => {
  it("public/tamawari の webp は、いまの品で絵のある物と、前の31品とちょうど同じ", () => {
    const files = readdirSync("public/tamawari").filter((f) => f.endsWith(".webp")).map((f) => f.replace(/\.webp$/, "")).sort();
    expect(files).toEqual([...TAMAWARI_ART, ...TAMAWARI_MUKASHI.map((t) => t.id)].sort());
  });

  it("絵の無い物は1字の丸（画像の場所を返さない）", () => {
    for (const t of TAMAWARI_ITEMS) if (!TAMAWARI_ART.has(t.id)) expect(tamawariImage(t.id)).toBeNull();
  });
});
