import { describe, it, expect, vi, afterEach } from "vitest";
import {
  DOJO_LIST_PATH,
  DOJO_QUIZ_PATH,
  DOJO_RANGE_DEFAULT,
  DOJO_RANGE_TOPICS,
  dojoRangeCtx,
  fieldBlocks,
  nextDojoRange,
  parseDojoRange,
  rangeLabel,
  rangeTopics,
  rangeWidthOf,
  type DojoRange,
} from "@/lib/kobun/dojoRange";
import { readDojoRange, writeDojoRange } from "@/lib/kobun/dojoLocal";
import { STORAGE_KEYS, EXPORTABLE_KEYS } from "@/lib/storageKeys";
import { topicMetaFromIndex } from "@/lib/kobun/grammarTopicMeta";
import { CURRICULUM } from "@/lib/kobun/curriculum";

// 文法道場の範囲（入口の改訂 S2 の X1。設計 S2_sugu-mondai-sekkei.md 4.1・9.1）

const CAT: Record<string, string> = {
  "doushi-katsuyo": "用言",
  "doushi-yodan": "用言",
  "doushi-kami-ichidan": "用言",
  "jodoshi-keri": "助動詞",
  "jodoshi-tsu": "助動詞",
  "joshi-kaku": "助詞",
};
const TOPICS = Object.keys(CAT);
const FIELDS = fieldBlocks(TOPICS, (id) => CAT[id]);
const TITLE: Record<string, string> = {
  "doushi-katsuyo": "動詞の活用",
  "doushi-yodan": "四段活用",
  "doushi-kami-ichidan": "上一段活用",
  "jodoshi-keri": "助動詞「けり」",
  "jodoshi-tsu": "助動詞「つ」（完了）",
  "joshi-kaku": "格助詞",
};
const titleOf = (id: string) => TITLE[id];
const units = (from: string, to: string): DojoRange => ({ kind: "units", from, to });

describe("定数", () => {
  it("既定は全部。経路は問題の画面と一覧", () => {
    expect(DOJO_RANGE_DEFAULT).toEqual({ kind: "all" });
    expect(DOJO_QUIZ_PATH).toBe("/read/grammar");
    expect(DOJO_LIST_PATH).toBe("/read/grammar/list");
    expect(DOJO_RANGE_TOPICS.some((t) => t.startsWith("vocab-"))).toBe(false);
    expect(DOJO_RANGE_TOPICS[0]).toBe("doushi-katsuyo");
  });
});

describe("parseDojoRange（端末に覚えた値を確かめる）", () => {
  it("正しい形は必要な項目だけにして返す（文字列の JSON も読む）", () => {
    expect(parseDojoRange({ kind: "all", extra: 1 })).toEqual({ kind: "all" });
    expect(parseDojoRange({ kind: "units", from: "doushi-yodan", to: "jodoshi-keri", at: "x" })).toEqual(units("doushi-yodan", "jodoshi-keri"));
    expect(parseDojoRange({ kind: "units", from: "jodoshi-keri", to: "jodoshi-keri" })).toEqual(units("jodoshi-keri", "jodoshi-keri"));
    expect(parseDojoRange(JSON.stringify({ kind: "text", textId: "b621d6ca53" }))).toEqual({ kind: "text", textId: "b621d6ca53" });
  });

  it("壊れた値・古い形・知らない単元・from が to より後ろ・単語の単元は null", () => {
    for (const bad of [
      null,
      undefined,
      "",
      "{壊れた",
      42,
      [],
      { from: 1, to: 50 }, // 単語の範囲の形
      { kind: "unit", topicId: "doushi-yodan" },
      { kind: "units", from: "doushi-yodan" },
      { kind: "units", from: "nai-tangen", to: "jodoshi-keri" },
      { kind: "units", from: "jodoshi-keri", to: "doushi-yodan" },
      { kind: "units", from: "vocab-kokon", to: "vocab-tagi" },
      { kind: "text", textId: "../x" },
      { kind: "text" },
    ]) {
      expect(parseDojoRange(bad)).toBeNull();
    }
  });

  it("known を渡すと、その一覧に無い単元（無くなった単元）は null", () => {
    expect(parseDojoRange(units("doushi-yodan", "jodoshi-keri"), ["doushi-yodan"])).toBeNull();
    expect(parseDojoRange(units("doushi-yodan", "jodoshi-keri"), ["doushi-yodan", "jodoshi-keri"])).not.toBeNull();
  });
});

describe("範囲の保存（readDojoRange・writeDojoRange）", () => {
  const m = new Map<string, string>();
  function stub() {
    m.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    });
  }
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("鍵は kobun.dojo.range。単語の範囲（kobun-wordRange）と同じくバックアップの対象に入る", () => {
    expect(STORAGE_KEYS.dojoRange).toBe("kobun.dojo.range");
    expect(EXPORTABLE_KEYS).toContain("kobun.dojo.range");
    expect(EXPORTABLE_KEYS).toContain(STORAGE_KEYS.wordRange);
  });

  it("覚えていなければ既定。書いたら同じ値が読める", () => {
    stub();
    expect(readDojoRange()).toEqual(DOJO_RANGE_DEFAULT);
    writeDojoRange(units("doushi-yodan", "jodoshi-keri"));
    expect(readDojoRange()).toEqual(units("doushi-yodan", "jodoshi-keri"));
    writeDojoRange({ kind: "text", textId: "t1" });
    expect(readDojoRange()).toEqual({ kind: "text", textId: "t1" });
  });

  it("壊れた値・古い形・無くなった単元が入っていたら既定に戻す（落ちない）", () => {
    stub();
    for (const raw of ["{壊れた", '{"from":1,"to":50}', '{"kind":"units","from":"nai","to":"jodoshi-keri"}', "null", '"all"']) {
      m.set(STORAGE_KEYS.dojoRange, raw);
      expect(readDojoRange()).toEqual(DOJO_RANGE_DEFAULT);
    }
    m.set(STORAGE_KEYS.dojoRange, JSON.stringify(units("doushi-yodan", "jodoshi-keri")));
    expect(readDojoRange(["doushi-yodan"])).toEqual(DOJO_RANGE_DEFAULT);
  });

  it("だめな値は書かない。localStorage が使えない環境でも落ちない", () => {
    stub();
    writeDojoRange({ kind: "units", from: "jodoshi-keri", to: "doushi-yodan" });
    expect(m.has(STORAGE_KEYS.dojoRange)).toBe(false);
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(readDojoRange()).toEqual(DOJO_RANGE_DEFAULT);
    expect(() => writeDojoRange({ kind: "all" })).not.toThrow();
  });
});

describe("rangeTopics・fieldBlocks", () => {
  it("単元の範囲は並び順の位置で from〜to（両端を含む）。全部は全部、教材は空", () => {
    expect(rangeTopics(units("doushi-yodan", "jodoshi-keri"), TOPICS)).toEqual(["doushi-yodan", "doushi-kami-ichidan", "jodoshi-keri"]);
    // 両端に問題が無い単元（doushi-shimo-nidan は TOPICS に無い）でも、間の単元は入る
    expect(rangeTopics(units("doushi-shimo-nidan", "jodoshi-tsu"), TOPICS)).toEqual(["jodoshi-keri", "jodoshi-tsu"]);
    expect(rangeTopics({ kind: "all" }, TOPICS)).toEqual(TOPICS);
    expect(rangeTopics({ kind: "text", textId: "t1" }, TOPICS)).toEqual([]);
  });

  it("分野ごとの区切り（分野が最初に出た順。分からない単元は入れない）", () => {
    expect(FIELDS).toEqual([
      { label: "用言", from: "doushi-katsuyo", to: "doushi-kami-ichidan" },
      { label: "助動詞", from: "jodoshi-keri", to: "jodoshi-tsu" },
      { label: "助詞", from: "joshi-kaku", to: "joshi-kaku" },
    ]);
    expect(fieldBlocks(["doushi-yodan", "x"], (id) => CAT[id])).toEqual([{ label: "用言", from: "doushi-yodan", to: "doushi-yodan" }]);
  });

  it("実物の単元の索引で、5分野が並び順に（用言・助動詞・助詞・敬語・識別）", () => {
    const real = fieldBlocks(DOJO_RANGE_TOPICS, (id) => topicMetaFromIndex(id)?.category);
    expect(real.map((f) => f.label)).toEqual(["用言", "助動詞", "助詞", "敬語", "識別"]);
    expect(real[0]).toEqual({ label: "用言", from: "doushi-katsuyo", to: "onbin" });
    // 分野の中の単元は並び順で続いている（間に別の分野がはさまらない）
    for (const f of real) {
      const inside = CURRICULUM.slice(CURRICULUM.indexOf(f.from), CURRICULUM.indexOf(f.to) + 1);
      expect(inside.every((t) => topicMetaFromIndex(t)?.category === f.label)).toBe(true);
    }
  });
});

describe("rangeWidthOf", () => {
  it("1単元・分野・全部・はじめ〜おわり・教材", () => {
    expect(rangeWidthOf(units("doushi-yodan", "doushi-yodan"), FIELDS)).toBe("unit");
    expect(rangeWidthOf(units("jodoshi-keri", "jodoshi-tsu"), FIELDS)).toBe("field");
    expect(rangeWidthOf(units("doushi-yodan", "jodoshi-keri"), FIELDS)).toBe("custom");
    expect(rangeWidthOf({ kind: "all" }, FIELDS)).toBe("all");
    expect(rangeWidthOf({ kind: "text", textId: "t1" }, FIELDS)).toBe("text");
  });
});

describe("nextDojoRange（次の範囲へ）", () => {
  it("1単元は並び順で次の単元（問題のある単元へ）", () => {
    expect(nextDojoRange(units("doushi-yodan", "doushi-yodan"), TOPICS, FIELDS)).toEqual(units("doushi-kami-ichidan", "doushi-kami-ichidan"));
    // 問題の無い単元（doushi-shimo-nidan）からでも、後ろの最初の単元へ
    expect(nextDojoRange(units("doushi-shimo-nidan", "doushi-shimo-nidan"), TOPICS, FIELDS)).toEqual(units("jodoshi-keri", "jodoshi-keri"));
  });

  it("分野は次の分野", () => {
    expect(nextDojoRange(units("doushi-katsuyo", "doushi-kami-ichidan"), TOPICS, FIELDS)).toEqual(units("jodoshi-keri", "jodoshi-tsu"));
    expect(nextDojoRange(units("jodoshi-keri", "jodoshi-tsu"), TOPICS, FIELDS)).toEqual(units("joshi-kaku", "joshi-kaku"));
  });

  it("はじめ〜おわりは同じ単元の数だけ後ろへ（最後は終わりで止める）", () => {
    expect(nextDojoRange(units("doushi-katsuyo", "doushi-yodan"), TOPICS, FIELDS)).toEqual(units("doushi-kami-ichidan", "jodoshi-keri"));
    expect(nextDojoRange(units("doushi-kami-ichidan", "jodoshi-keri"), TOPICS, FIELDS)).toEqual(units("jodoshi-tsu", "joshi-kaku"));
    expect(nextDojoRange(units("jodoshi-keri", "joshi-kaku"), TOPICS, FIELDS)).toBeNull();
  });

  it("全部・教材・最後まで来たときは null", () => {
    expect(nextDojoRange({ kind: "all" }, TOPICS, FIELDS)).toBeNull();
    expect(nextDojoRange({ kind: "text", textId: "t1" }, TOPICS, FIELDS)).toBeNull();
    expect(nextDojoRange(units("joshi-kaku", "joshi-kaku"), TOPICS, FIELDS)).toBeNull();
  });
});

describe("rangeLabel（表示名）", () => {
  it("今ある名前から組む。単元名のかぎかっこを重ねない（外側を囲まない）", () => {
    expect(rangeLabel({ kind: "all" }, titleOf, FIELDS)).toBe("全部");
    expect(rangeLabel(units("jodoshi-keri", "jodoshi-keri"), titleOf, FIELDS)).toBe("助動詞「けり」");
    expect(rangeLabel(units("doushi-yodan", "doushi-yodan"), titleOf, FIELDS)).toBe("四段活用");
    expect(rangeLabel(units("doushi-katsuyo", "doushi-kami-ichidan"), titleOf, FIELDS)).toBe("用言");
    expect(rangeLabel(units("doushi-yodan", "jodoshi-keri"), titleOf, FIELDS)).toBe("四段活用〜助動詞「けり」");
    expect(rangeLabel({ kind: "text", textId: "t1" }, titleOf, FIELDS, "門出")).toBe("門出");
    expect(rangeLabel({ kind: "text", textId: "t1" }, titleOf, FIELDS)).toBe("t1");
    // 題名が分からない単元は ID のまま
    expect(rangeLabel(units("doushi-rahen", "doushi-rahen"), titleOf, FIELDS)).toBe("doushi-rahen");
    const all = [
      rangeLabel(units("jodoshi-keri", "jodoshi-keri"), titleOf, FIELDS),
      rangeLabel(units("doushi-yodan", "jodoshi-keri"), titleOf, FIELDS),
    ].join("");
    expect(all).not.toMatch(/「「|」」/);
  });
});

describe("dojoRangeCtx（記録の ctx.range）", () => {
  it("all・units:from-to・text:教材ID", () => {
    expect(dojoRangeCtx({ kind: "all" })).toBe("all");
    expect(dojoRangeCtx(units("doushi-yodan", "jodoshi-keri"))).toBe("units:doushi-yodan-jodoshi-keri");
    expect(dojoRangeCtx({ kind: "text", textId: "t1" })).toBe("text:t1");
  });
});
