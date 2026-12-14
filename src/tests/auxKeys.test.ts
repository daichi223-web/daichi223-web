import { describe, it, expect } from "vitest";
import fs from "node:fs";
import {
  AUX_KEY_PREFIX,
  AUX_KEYS,
  EXCLUDED_MEANING_KEYS,
  MEIKAI_GROUPS,
  auxKeyFor,
  auxKeyInfo,
  auxKeyOfAnswer,
  auxKeysOfGroup,
  isAuxKey,
} from "@/lib/kobun/auxKeys";
import { AUX_TABLE, auxEntryOf } from "@/lib/kobun/auxTable";

// 助動詞の「語×意味」の鍵（文法道場 段階1 W1。設計 S1_sekkei.md 3.1・6.1）

const entry = (name: string, meaning: string) => {
  const e = AUX_TABLE.find((x) => x.name === name && x.meanings.includes(meaning));
  if (!e) throw new Error(`${name}:${meaning}`);
  return e;
};

/** 今ある qid・ID（単語データ・ドリルの seed・例文集の seed）を全部集める */
function existingIds(): string[] {
  const ids: string[] = [];
  for (const f of ["src/data/kobunQ.v2.slim.json", "src/data/kobunQ.json", "src/data/kobunQ.v2.json"]) {
    const d = JSON.parse(fs.readFileSync(f, "utf8")) as { qid?: string }[];
    for (const x of d) if (x.qid) ids.push(x.qid);
  }
  const dir = "supabase/seeds";
  for (const f of fs.readdirSync(dir)) {
    const p = `${dir}/${f}`;
    if (f.endsWith(".json")) {
      const d = JSON.parse(fs.readFileSync(p, "utf8")) as unknown;
      const rows = Array.isArray(d) ? d : Object.values(d as Record<string, unknown>);
      for (const x of rows) if (x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string") ids.push((x as { id: string }).id);
    } else if (f.endsWith(".sql")) {
      // 値の行（「('id', …」で始まる行）の最初の文字列＝ドリルの id・例文の id・意味の meaning_key
      for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
        const m = /^\s*\('((?:[^']|'')*)'/.exec(line);
        if (m) ids.push(m[1].replace(/''/g, "'"));
      }
    }
  }
  return ids;
}

describe("語×意味の鍵", () => {
  it("鍵は56個で、全部「jm:」で始まり、重ならない", () => {
    expect(AUX_KEY_PREFIX).toBe("jm:");
    expect(AUX_KEYS).toHaveLength(56);
    expect(new Set(AUX_KEYS).size).toBe(AUX_KEYS.length);
    for (const k of AUX_KEYS) expect(k.startsWith("jm:"), k).toBe(true);
  });

  it("明快の意味は、つ・ぬ の 並列 のほかは全部に鍵がある。mu-5 と まし の 推量(単純)（mashi-4）は鍵にしない", () => {
    for (const g of MEIKAI_GROUPS) {
      const keys = auxKeysOfGroup(g.key);
      g.meanings.forEach((m, i) => {
        const has = keys.some((k) => k.meaningIndex === i);
        if (g.key === "つ・ぬ" && m.name === "並列") expect(has, `${g.key}:${m.name}`).toBe(false);
        else expect(has, `${g.key}:${m.name}`).toBe(true);
      });
    }
    expect(AUX_KEYS).not.toContain("jm:mu-5");
    expect(AUX_KEYS).not.toContain("jm:mashi-4");
    expect(EXCLUDED_MEANING_KEYS).toEqual(["mashi-4"]);
    // 例文集に行の無い語の新しい鍵（8節 J1）
    for (const k of ["jm:zu-1", "jm:ki-1", "jm:mahoshi-1", "jm:tashi-1", "jm:rashi-1", "jm:taridan-1"]) {
      expect(isAuxKey(k), k).toBe(true);
      expect(auxKeyInfo(k)!.corpus, k).toBe(false);
    }
  });

  it("今ある qid（単語データ・ドリルの seed・例文集の seed）に「jm:」で始まるものと鍵と同じものが無い", () => {
    const ids = existingIds();
    expect(ids.length).toBeGreaterThan(2000); // 単語 747×3 ＋ ドリル ＋ 例文
    const keys = new Set(AUX_KEYS);
    const hit = ids.filter((id) => id.startsWith(AUX_KEY_PREFIX) || keys.has(id));
    expect(hit).toEqual([]);
    // 「:」を含む qid も今は無い（設計書 3.1 の推定を確かめる）
    expect(ids.filter((id) => id.includes(":"))).toEqual([]);
  });

  it("isAuxKey は一覧にある鍵だけ真", () => {
    expect(isAuxKey("jm:mu-1")).toBe(true);
    expect(isAuxKey("jm:mu-5")).toBe(false);
    expect(isAuxKey("jm:")).toBe(false);
    expect(isAuxKey("jodoshi-mu-01")).toBe(false);
    expect(isAuxKey("12-1")).toBe(false);
    expect(isAuxKey(null)).toBe(false);
  });

  it("auxKeyFor：つ と ぬ を分け、る と らる、む と むず を同じ鍵にする。仮定・婉曲は jm:mu-4", () => {
    expect(auxKeyFor(entry("つ", "完了"), "完了")).toBe("jm:tsu-1");
    expect(auxKeyFor(entry("ぬ", "完了"), "完了")).toBe("jm:nu-2");
    expect(auxKeyFor(entry("つ", "強意"), "強意")).toBe("jm:tsu-2");
    expect(auxKeyFor(entry("ぬ", "強意"), "強意")).toBe("jm:nu-1");
    expect(auxKeyFor(entry("る", "受身"), "受身")).toBe("jm:ru-1");
    expect(auxKeyFor(entry("らる", "受身"), "受身")).toBe("jm:ru-1");
    expect(auxKeyFor(entry("む", "推量"), "推量")).toBe("jm:mu-1");
    expect(auxKeyFor(entry("むず", "推量"), "推量")).toBe("jm:mu-1");
    expect(auxKeyFor(entry("む", "仮定"), "仮定")).toBe("jm:mu-4");
    expect(auxKeyFor(entry("む", "婉曲"), "婉曲")).toBe("jm:mu-4");
    expect(auxKeyFor(entry("むず", "婉曲"), "婉曲")).toBe("jm:mu-4");
    expect(auxKeyFor(entry("す", "使役"), "使役")).toBe(auxKeyFor(entry("しむ", "使役"), "使役"));
    // なり・たり は行の意味で分ける
    expect(auxKeyFor(entry("なり", "断定"), "断定")).toBe("jm:nari-1");
    expect(auxKeyFor(entry("なり", "伝聞"), "推定")).toBe("jm:nari-4");
    expect(auxKeyFor(entry("たり", "断定"), "断定")).toBe("jm:taridan-1");
    expect(auxKeyFor(entry("たり", "存続"), "存続")).toBe("jm:tari-1");
    // 品詞分解の略記・別表記
    expect(auxKeyFor(entry("けむ", "過去伝聞"), "過去の伝聞")).toBe("jm:kemu-3");
    expect(auxKeyFor(entry("けむ", "過去の原因推量"), "原因推量")).toBe("jm:kemu-2");
    expect(auxKeyFor(entry("まし", "ためらいの意志"), "意志")).toBe("jm:mashi-3");
    expect(auxKeyFor(entry("らむ", "婉曲"), "婉曲")).toBe("jm:ramu-3");
    expect(auxKeyFor(entry("まじ", "禁止"), "禁止")).toBe("jm:maji-1");
    expect(auxKeyFor(entry("まじ", "不適当"), "不適当")).toBe("jm:maji-1");
    expect(auxKeyFor(entry("まほし", "希望"), "願望")).toBe("jm:mahoshi-1");
    // 鍵にしない意味
    expect(auxKeyFor(entry("まし", "推量"), "推量")).toBeNull();
    expect(auxKeyFor(entry("ぬ", "完了"), "並列")).toBeNull();
    expect(auxKeyFor(null, "推量")).toBeNull();
  });

  it("auxKeyOfAnswer：形が同じ助動詞は答えで分ける。明快の名前の答えも受ける", () => {
    expect(auxKeyOfAnswer("に", "完了")).toBe("jm:nu-2");
    expect(auxKeyOfAnswer("に", "断定")).toBe("jm:nari-1");
    expect(auxKeyOfAnswer("ぬ", "打消")).toBe("jm:zu-1");
    expect(auxKeyOfAnswer("ぬ", "強意")).toBe("jm:nu-1");
    expect(auxKeyOfAnswer("たり", "断定")).toBe("jm:taridan-1");
    expect(auxKeyOfAnswer("なり", "推定")).toBe("jm:nari-4");
    expect(auxKeyOfAnswer("む", "適当・勧誘")).toBe("jm:mu-3");
    expect(auxKeyOfAnswer("む", "勧誘")).toBe("jm:mu-3");
    expect(auxKeyOfAnswer("む", "仮定・婉曲")).toBe("jm:mu-4");
    expect(auxKeyOfAnswer("し", "過去")).toBe("jm:ki-1");
    expect(auxKeyOfAnswer("せ", "尊敬")).toBe("jm:su-2");
    expect(auxKeyOfAnswer("まし", "推量")).toBeNull();
    expect(auxKeyOfAnswer("む", "過去")).toBeNull();
  });

  it("auxEntryOf で決まる語と意味の組は、まし の 推量 のほかは全部鍵が決まる", () => {
    for (const e of AUX_TABLE) {
      for (const m of e.meanings) {
        const e2 = auxEntryOf(e.forms[0], m);
        const k = auxKeyFor(e2, m);
        if (e.name === "まし" && m === "推量") expect(k, `${e.name}:${m}`).toBeNull();
        else expect(isAuxKey(k), `${e.name}:${m}`).toBe(true);
      }
    }
  });

  it("鍵の単元は解説ページにある。つ と ぬ は単元が分かれる", () => {
    for (const k of AUX_KEYS) {
      const t = auxKeyInfo(k)!.topicId;
      expect(fs.existsSync(`public/grammar/${t}.json`), `${k}→${t}`).toBe(true);
    }
    expect(auxKeyInfo("jm:tsu-1")!.topicId).toBe("jodoshi-tsu");
    expect(auxKeyInfo("jm:nu-1")!.topicId).toBe("jodoshi-nu");
    expect(auxKeyInfo("jm:ki-1")!.topicId).toBe("jodoshi-jisei");
    expect(auxKeyInfo("jm:taridan-1")!.topicId).toBe("jodoshi-dantei");
    expect(auxKeyInfo("jm:mu-4")!.meaning).toBe("仮定・婉曲");
  });
});
