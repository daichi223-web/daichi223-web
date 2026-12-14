import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
// @ts-expect-error scripts は型定義の無い mjs（poemGuides.test.ts と同じ）
import { buildJson, sameIgnoringEol } from "../../scripts/build-aux-card-data.mjs";
import cardMeanings from "@/data/auxCardMeanings.json";
import shortDeciders from "@/data/auxShortDeciders.json";
import meikai from "@/data/auxMeikai.json";

// 助動詞の意味のカードのデータ（文法道場 段階1 W1。設計 S1_sekkei.md 3.6・6.1）
//   auxCardMeanings.json＝例文集の seed の生成物、auxShortDeciders.json＝短い見分け方（AI の下書き）、auxMeikai.json＝明快の名前の対応表

type Row = { meaningKey: string; jodoshi: string; meaning: string; deciderRule: string; deciderType: string; sort: number };
const ROWS = (cardMeanings as { rows: Row[] }).rows;
const BY_KEY = new Map(ROWS.map((r) => [r.meaningKey, r]));
const SHORT = shortDeciders as unknown as {
  rows: { meaningKey: string; type: string; short: string }[];
  merged: { group: string; meikai: string; from: string[] }[];
};
const MEIKAI = meikai as unknown as {
  groups: { key: string; n: number; topicId: string; topicIdByJodoshi?: Record<string, string>; newKeys?: Record<string, string>; meanings: { name: string; from: { key: string; jodoshi: string }[] }[] }[];
  excluded: { key: string }[];
  distractorExclude: { group: string; name: string }[];
};

describe("例文集の意味の表（seed の生成物）", () => {
  it("auxCardMeanings.json が seed の insert の中身と同じ（生成し忘れを見つける）", () => {
    // 生成スクリプトの --check（作り直した結果と置いてあるファイルが同じか）を走らせる。違えば例外
    const out = execFileSync(process.execPath, ["scripts/build-aux-card-data.mjs", "--check"], { encoding: "utf8" });
    expect(out).toContain("一致");
  });

  it("--check の比べ方：CRLF にした写しは一致、中身が1字違う写しは不一致（F1 R1-5）", () => {
    const json: string = buildJson(fs.readFileSync("supabase/seeds/grammar-reibun.sql", "utf8"));
    const crlf = json.replace(/\n/g, "\r\n");
    expect(crlf).not.toBe(json);
    expect(sameIgnoringEol(crlf, json)).toBe(true);
    expect(sameIgnoringEol(crlf.replace("rows", "rowz"), json)).toBe(false);
  });

  it("seed の meaning_key と同じ並び・同じ数（52）", () => {
    const sql = fs.readFileSync("supabase/seeds/grammar-reibun.sql", "utf8");
    const start = sql.indexOf("insert into grammar_jodoshi_meanings");
    const end = sql.indexOf("insert into grammar_reibun");
    expect(start).toBeGreaterThanOrEqual(0);
    const keys = [...sql.slice(start, end).matchAll(/^\('([^']+)'/gm)].map((m) => m[1]);
    expect(keys).toHaveLength(52);
    expect(ROWS.map((r) => r.meaningKey)).toEqual(keys);
    for (const r of ROWS) {
      expect(r.deciderRule.length, r.meaningKey).toBeGreaterThan(0);
      expect(["後接", "呼応", "形", "主語", "文脈"]).toContain(r.deciderType);
    }
  });
});

describe("短い見分け方・明快の名前の対応表", () => {
  it("auxShortDeciders.json の meaningKey は全部 auxCardMeanings.json にある（merged の from も）", () => {
    expect(SHORT.rows).toHaveLength(52);
    for (const r of SHORT.rows) expect(BY_KEY.has(r.meaningKey), r.meaningKey).toBe(true);
    for (const m of SHORT.merged) for (const k of m.from) expect(BY_KEY.has(k), k).toBe(true);
  });

  it("auxMeikai.json の from は全部 auxCardMeanings.json にあり、語も同じ。例文集の行は from か excluded のどちらかに1回だけ入る", () => {
    const used: string[] = [];
    for (const g of MEIKAI.groups) {
      expect(g.meanings, g.key).toHaveLength(g.n);
      for (const m of g.meanings) {
        for (const f of m.from) {
          const r = BY_KEY.get(f.key);
          expect(r, f.key).toBeDefined();
          expect(r!.jodoshi, f.key).toBe(f.jodoshi);
          used.push(f.key);
        }
        // 例文集に行の無い意味は、新しい鍵があるか、誤答に使わない意味（並列）
        if (!m.from.length) {
          const hasNew = !!g.newKeys?.[m.name];
          const excludedName = MEIKAI.distractorExclude.some((x) => x.group === g.key && x.name === m.name);
          expect(hasNew || excludedName, `${g.key}:${m.name}`).toBe(true);
        }
      }
    }
    for (const x of MEIKAI.excluded) {
      expect(BY_KEY.has(x.key), x.key).toBe(true);
      used.push(x.key);
    }
    expect([...used].sort()).toEqual(ROWS.map((r) => r.meaningKey).sort());
  });

  it("明快の語の単元は解説ページにある", () => {
    for (const g of MEIKAI.groups) {
      for (const t of [g.topicId, ...Object.values(g.topicIdByJodoshi ?? {})]) {
        expect(fs.existsSync(`public/grammar/${t}.json`), `${g.key}→${t}`).toBe(true);
      }
    }
  });
});
