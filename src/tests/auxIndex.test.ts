/**
 * 助動詞の意味のカードの問題の候補の索引（public/bunpou/jodoshi/。scripts/build-aux-index.ts の生成物）の検査。
 * 2026-12-14 文法道場 段階1 W2。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 3.2・6.1（auxIndex.test.ts）・8節 J10。
 *
 * 教材データ（texts-v3・analysis・reading-tests）か助動詞のコードを直して作り直し忘れると、ここが落ちる。
 * 直し方：npm run build:aux-index
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { AUX_KEYS, auxKeyInfo } from "@/lib/kobun/auxKeys";
import { choicesConflict, questionFromRow } from "@/lib/kobun/auxCard";
import type { AuxManifest, AuxTextFile } from "@/lib/kobun/auxIndexTypes";
import { buildAuxIndex, diffAuxIndexFiles } from "../../scripts/build-aux-index";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const AUX = path.join(REPO, "public/bunpou/jodoshi");
const readJson = <T>(p: string): T => JSON.parse(fs.readFileSync(p, "utf8")) as T;
const digest = (p: string): string | null =>
  fs.existsSync(p) ? crypto.createHash("sha256").update(fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n")).digest("hex").slice(0, 16) : null;

const manifest = readJson<AuxManifest>(path.join(AUX, "index.json"));
const textIds = readJson<{ id: string }[]>(path.join(REPO, "src/data/textsIndex.json")).map((t) => t.id);
const fileOf = (id: string) => readJson<AuxTextFile>(path.join(AUX, `${id}.json`));

describe("目録 index.json", () => {
  it("形が設計どおり。教材は textsIndex の全部", () => {
    expect(manifest.schema).toBe(1);
    expect(Object.keys(manifest.texts)).toEqual(textIds);
    expect(Object.keys(manifest.inputs)).toEqual(textIds);
  });

  it("byKey の鍵は AUX_KEYS と同じ（全部）", () => {
    expect(Object.keys(manifest.byKey).sort()).toEqual([...AUX_KEYS].sort());
    for (const v of Object.values(manifest.byKey)) {
      expect(Array.isArray(v.auto) && Array.isArray(v.manual) && Array.isArray(v.drills)).toBe(true);
      for (const id of [...v.auto, ...v.manual]) expect(textIds).toContain(id);
    }
  });

  it("外した数は理由ごとの整数", () => {
    for (const [k, n] of Object.entries(manifest.excluded)) {
      expect(k).toMatch(/^(auto|manual):/);
      expect(Number.isInteger(n) && n >= 0).toBe(true);
    }
  });

  it("inputs の要約値が今の教材ファイルと同じ（教材を直して作り直し忘れたら落ちる）", () => {
    for (const id of textIds) {
      const cur = {
        texts: digest(path.join(REPO, "public/texts-v3", `${id}.json`)),
        analysis: digest(path.join(REPO, "public/analysis", `${id}.json`)),
        manual: digest(path.join(REPO, "public/reading-tests", `${id}.json`)),
      };
      expect({ id, ...manifest.inputs[id] }).toEqual({ id, ...cur });
    }
  });

  it("目録の数が教材ファイルの行と合う。byKey の教材が行の鍵と合う", () => {
    const seen: Record<string, { auto: Set<string>; manual: Set<string> }> = {};
    for (const k of AUX_KEYS) seen[k] = { auto: new Set(), manual: new Set() };
    for (const id of textIds) {
      const f = fileOf(id);
      const auto = f.rows.filter((r) => r.src === "auto").length;
      expect(manifest.texts[id]).toMatchObject({ title: f.title, auto, manual: f.rows.length - auto });
      for (const r of f.rows) for (const p of r.parts) seen[p.key][r.src].add(id);
    }
    for (const k of AUX_KEYS) {
      expect(manifest.byKey[k].auto).toEqual([...seen[k].auto].sort());
      expect(manifest.byKey[k].manual).toEqual([...seen[k].manual].sort());
    }
  });
});

describe("教材ごとのファイル <教材ID>.json", () => {
  const files = textIds.map((id) => [id, fileOf(id)] as const);

  it("118教材とも置いてあり、中の教材ID・形が合う", () => {
    expect(files).toHaveLength(textIds.length);
    for (const [id, f] of files) {
      expect(f.schema).toBe(1);
      expect(f.textId).toBe(id);
      expect(typeof f.title).toBe("string");
      expect(Object.keys(f.sentences).sort()).toEqual([...f.order].sort());
    }
  });

  it("行の鍵は全部 AUX_KEYS。id が重ならない。文と傍線が合う。前後の文が引ける", () => {
    let rows = 0;
    for (const [id, f] of files) {
      const ids = new Set<string>();
      for (const r of f.rows) {
        rows++;
        expect(ids.has(r.id)).toBe(false);
        ids.add(r.id);
        expect(r.textId).toBe(id);
        expect(r.parts.length).toBeGreaterThanOrEqual(1);
        for (const p of r.parts) expect(AUX_KEYS).toContain(p.key);
        const s = f.sentences[r.sentenceId];
        expect(s, `${r.id} の文`).toBeDefined();
        expect(s.slice(r.span[0], r.span[1])).toBe(r.spanText);
        const at = f.order.indexOf(r.sentenceId);
        expect(at).toBeGreaterThanOrEqual(0);
      }
    }
    expect(rows).toBeGreaterThan(0);
  });

  it("自動の行：1語・トークンIDつき・id は 教材ID:トークンID・決め手あり", () => {
    for (const [id, f] of files) {
      for (const r of f.rows.filter((x) => x.src === "auto")) {
        expect(r.parts).toHaveLength(1);
        expect(r.parts[0].tokenId).toBeTruthy();
        expect(r.id).toBe(`${id}:${r.parts[0].tokenId}`);
        expect(r.decider).toBeDefined();
        expect(r.decider!.summary.length).toBeGreaterThan(0);
        expect(r.prompt).toBeUndefined();
      }
    }
  });

  it("手書きの行：id は 教材ID:m問題番号・問い文と選択肢と正解あり・選択肢が明快の同じ意味で重ならない", () => {
    let n = 0;
    for (const [id, f] of files) {
      for (const r of f.rows.filter((x) => x.src === "manual")) {
        n++;
        expect(r.id).toMatch(new RegExp(`^${id}:m\\d+$`));
        expect(r.prompt).toBeTruthy();
        expect(r.choices!.length).toBeGreaterThanOrEqual(2);
        expect(r.answerIndex!).toBeGreaterThanOrEqual(0);
        expect(r.answerIndex!).toBeLessThan(r.choices!.length);
        expect(r.prompt).not.toMatch(/傍線部[①-⑳]/);
        if (r.parts.length === 1) expect(choicesConflict(auxKeyInfo(r.parts[0].key)!.group, r.choices!)).toBe(false);
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  it("全部の行が実行時に問題になる（questionFromRow が null でない）", () => {
    const bad: string[] = [];
    for (const [, f] of files) for (const r of f.rows) if (!questionFromRow(r, f, r.id)) bad.push(r.id);
    expect(bad).toEqual([]);
  });
});

describe("今の教材データから作り直した結果と、置いてあるファイルが同じ", () => {
  it("全ファイル一致（古い索引のまま公開しない。8節 J10）", () => {
    const built = buildAuxIndex(REPO);
    const names = new Set([...built.files.keys()]);
    const onDisk = fs.readdirSync(AUX).filter((f) => f.endsWith(".json"));
    expect(onDisk.sort()).toEqual([...names].sort());
    // 改行の違い（CRLF の作業ツリー）は見ない（F1 R1-5。--check と同じ比べ方）
    const diff = diffAuxIndexFiles(built.files, (name) => (fs.existsSync(path.join(AUX, name)) ? fs.readFileSync(path.join(AUX, name), "utf8") : null), onDisk);
    expect(diff, "作り直しが必要: npm run build:aux-index").toEqual([]);
  }, 120_000);

  it("比べ方：CRLF にした写しは一致、中身が1字違う・無い・余分は不一致（F1 R1-5）", () => {
    const files = new Map([
      ["index.json", '{\n "schema": 1,\n "byKey": {}\n}\n'],
      ["t1.json", '{\n "textId": "t1",\n "rows": []\n}\n'],
    ]);
    const crlf = new Map([...files].map(([n, c]) => [n, c.replace(/\n/g, "\r\n")]));
    expect(diffAuxIndexFiles(files, (n) => crlf.get(n) ?? null, [...crlf.keys()])).toEqual([]);
    const oneChar = new Map(crlf).set("t1.json", crlf.get("t1.json")!.replace("t1", "t2"));
    expect(diffAuxIndexFiles(files, (n) => oneChar.get(n) ?? null, [...oneChar.keys()])).toEqual(["違う: t1.json"]);
    expect(diffAuxIndexFiles(files, (n) => (n === "t1.json" ? null : crlf.get(n)!), ["index.json", "old.json"])).toEqual(["無い: t1.json", "余分: old.json"]);
  });
});
