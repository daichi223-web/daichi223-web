/**
 * 助動詞の意味のカードを、56個の鍵すべてについて実物の索引（public/bunpou/jodoshi/）と seed のドリルで作らせる検査。
 * 2026-12-14 F1（V1 の画面の確かめの不具合 B1・B4）。
 *
 * B1：jm:meri-1 が箱1・箱2のとき、カードが1問も作られなかった（目録の manual の教材は「その鍵がどこかの語にある教材」で、
 *     めり が2語目にしか無い先生の問題の教材3つで、教材を試す上限を使い切っていた）。復習の数の札は1問と数え、
 *     復習の画面は「復習はなし」と出し、期日がいつまでも消えなかった。
 * B4：公開されていない教材を ?text= で開くと「通信を確かめて」と出て、その教材が「前に選んだ教材」に保存された。
 *
 * 本番 DB には接続しない（supabase・公開の表・学習の記録は手元の偽物。索引は public/ のファイルを読む）。
 */
import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { GrammarDrill } from "@/lib/kobun/types";
import type { AuxManifest, AuxTextFile } from "@/lib/kobun/auxIndexTypes";

// ---------------------------------------------------------------------------
// 手元の偽物（vi.mock は読み込みより先に効く）

const db = vi.hoisted(() => ({
  drills: [] as { id: string; topic_id: string; sort: number | null }[],
  srs: [] as { qid: string; next_review: string; last_review: string | null }[],
  published: null as Set<string> | null,
  /** 目録（/bunpou/jodoshi/index.json）が読めない（F1 R1-1） */
  failManifest: false,
}));

vi.mock("@/lib/supabase", () => {
  const from = (name: string) => {
    const rows = () => (name === "grammar_drills" ? db.drills : name === "srs_state" ? db.srs : []);
    const b: Record<string, unknown> = {};
    for (const m of ["select", "eq", "lte", "gte", "order", "in", "range", "limit"]) b[m] = () => b;
    b.then = (ok: (v: unknown) => unknown, ng: (e: unknown) => unknown) =>
      Promise.resolve({ data: rows(), error: null, count: rows().length }).then(ok, ng);
    return b;
  };
  return { supabase: { from } };
});
vi.mock("@/lib/wordStats", () => ({ getUserId: async () => "u-test", recordAnswer: async () => {} }));
vi.mock("@/lib/textPublications", () => ({ getPublishedSlugs: async () => db.published }));
vi.mock("@/lib/fullAccess", () => ({ hasFullAccess: () => false }));
vi.mock("@/lib/learningSnapshot", () => ({ loadLearningSnapshot: async () => ({ stats: [], srs: [] }) }));
vi.mock("@/lib/fetchJson", async () => {
  const nfs = await import("node:fs");
  const npath = await import("node:path");
  return {
    fetchJsonAsset: async (p: string) => {
      if (db.failManifest && p === "/bunpou/jodoshi/index.json") return { ok: false, kind: "network" };
      const file = npath.join(process.cwd(), "public", decodeURIComponent(p.replace(/^\//, "")));
      if (!nfs.existsSync(file)) return { ok: false, kind: "not-found", status: 404 };
      return { ok: true, data: JSON.parse(nfs.readFileSync(file, "utf8")) };
    },
  };
});

import { AUX_KEYS } from "@/lib/kobun/auxKeys";
import { drillAuxKey, questionFromDrill, questionFromRow } from "@/lib/kobun/auxCard";
import {
  assembleAuxQuestions,
  auxAnswerRecord,
  auxDrillTries,
  auxSourcesOf,
  dueDrillIdsOf,
  hasAnySource,
  planTodayGrammar,
  sourceOrder,
  stageFor,
  withoutManualOverlap,
  type AuxSources,
} from "@/lib/kobun/todayGrammar";
import { auxKeyHasMaterial, fetchTodayReviewCount, fetchTodayReviewWithBank } from "@/lib/kobun/dojoData";
import { buildTextScopeSession, TextScopeUnavailableError } from "@/lib/kobun/todayGrammarData";
import { hiddenDrillIdsOf, reconcileReviewCards, reviewAvoidDrillIds } from "@/lib/kobun/reviewBatch";
import { STORAGE_KEYS } from "@/lib/storageKeys";

// ---------------------------------------------------------------------------
// 実物の索引と seed のドリル

const AUX = path.join(process.cwd(), "public/bunpou/jodoshi");
const manifest = JSON.parse(fs.readFileSync(path.join(AUX, "index.json"), "utf8")) as AuxManifest;
const files = new Map<string, AuxTextFile>(
  Object.keys(manifest.texts).map((id) => [id, JSON.parse(fs.readFileSync(path.join(AUX, `${id}.json`), "utf8")) as AuxTextFile]),
);

/** supabase/seeds のドリル（scripts/build-aux-index.ts の readSeedDrills と同じ読み方） */
function readSeedDrills(): GrammarDrill[] {
  const dir = path.join(process.cwd(), "supabase/seeds");
  const out = new Map<string, GrammarDrill>();
  for (const f of fs.readdirSync(dir).sort()) {
    if (f.endsWith(".json")) {
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as unknown;
      if (!Array.isArray(d)) continue;
      for (const x of d as Record<string, unknown>[]) {
        if (typeof x?.id !== "string") continue;
        out.set(x.id, {
          id: x.id,
          topicId: String(x.topic_id ?? x.topicId ?? ""),
          kind: x.kind as GrammarDrill["kind"],
          prompt: String(x.prompt ?? ""),
          context: (x.context as string | null) ?? undefined,
          choices: (x.choices as string[] | null) ?? undefined,
          answer: x.answer as string | string[],
          explanation: String(x.explanation ?? ""),
          sort: typeof x.sort === "number" ? x.sort : undefined,
        });
      }
    } else if (f.endsWith(".sql") && f !== "_apply-all.sql" && f !== "grammar-reibun.sql") {
      const s = fs.readFileSync(path.join(dir, f), "utf8");
      const rx =
        /\('([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'((?:[^']|'')*)'\s*,\s*(null|'(?:[^']|'')*')\s*,\s*(null|'(?:[^']|'')*'::jsonb)\s*,\s*'((?:[^']|'')*)'::jsonb\s*,\s*'((?:[^']|'')*)'/g;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(s))) {
        let answer: unknown = m[7].replace(/''/g, "'");
        try {
          answer = JSON.parse(answer as string);
        } catch {
          /* そのまま */
        }
        let choices: string[] | undefined;
        if (m[6] !== "null") {
          try {
            choices = JSON.parse(m[6].replace(/::jsonb$/, "").slice(1, -1).replace(/''/g, "'")) as string[];
          } catch {
            choices = undefined;
          }
        }
        out.set(m[1], {
          id: m[1],
          topicId: m[2],
          kind: m[3] as GrammarDrill["kind"],
          prompt: m[4].replace(/''/g, "'"),
          context: m[5] === "null" ? undefined : m[5].slice(1, -1).replace(/''/g, "'"),
          choices,
          answer: answer as string | string[],
          explanation: m[8].replace(/''/g, "'"),
        });
      }
    }
  }
  return [...out.values()];
}

const SEED_DRILLS = readSeedDrills();
const DRILL_BY_ID = new Map(SEED_DRILLS.map((d) => [d.id, d]));
const ALL_DRILL_IDS = new Set(SEED_DRILLS.map((d) => d.id));
const NO_DRILLS = new Set<string>();
db.drills = SEED_DRILLS.map((d) => ({ id: d.id, topic_id: d.topicId, sort: d.sort ?? null }));

const BOXES: (number | undefined)[] = [undefined, 1, 2, 3, 4, 5];
const SEEDS = ["s1", "s2", "s3"];
/** W2 の報告で出どころが3つとも0の鍵 */
const NO_MATERIAL = ["jm:beshi-5", "jm:gotoshi-2", "jm:maji-1", "jm:mashi-2"];

function sourcesFor(key: string, published: ReadonlySet<string> | null, drillIds: ReadonlySet<string>): AuxSources {
  return auxSourcesOf(manifest, key, published, drillIds);
}

function build(keys: string[], boxes: Record<string, number>, seed: string, published: ReadonlySet<string> | null = null, drillIds = ALL_DRILL_IDS) {
  const loads: string[] = [];
  const p = assembleAuxQuestions(keys, boxes, {
    sourcesOf: (k) => sourcesFor(k, published, drillIds),
    drillById: DRILL_BY_ID,
    loadText: async (id) => {
      loads.push(id);
      return files.get(id) ?? null;
    },
    seed,
  });
  return { p, loads };
}

/** その出どころに、その鍵の問題（1語目がその鍵の行・その鍵のドリル）があるか */
function ownAvailable(key: string, src: "drill" | "manual" | "auto", s: AuxSources, seed: string): boolean {
  if (src === "drill") return auxDrillTries(key, s, seed).some((id) => DRILL_BY_ID.has(id) && drillAuxKey(DRILL_BY_ID.get(id)!) === key);
  return s[src].some((t) => withoutManualOverlap(files.get(t)!.rows).some((r) => r.src === src && r.parts[0].key === key));
}

// ---------------------------------------------------------------------------

describe("材料の判定（復習の数え方と今日の文法で同じ）", () => {
  it("dojoData の auxKeyHasMaterial は hasAnySource(auxSourcesOf(...)) と同じ（全部公開・一部公開・ドリルなし）", () => {
    const subsets: (Set<string> | null)[] = [null, new Set(), new Set(["5954a8d9eb"]), new Set(Object.keys(manifest.texts).slice(0, 40))];
    for (const pub of subsets) {
      for (const drillIds of [ALL_DRILL_IDS, NO_DRILLS]) {
        for (const k of AUX_KEYS) expect(auxKeyHasMaterial(manifest, k, pub, drillIds), k).toBe(hasAnySource(sourcesFor(k, pub, drillIds)));
      }
    }
  });

  it("材料が無い鍵は4つ（mashi-2・beshi-5・maji-1・gotoshi-2）", () => {
    const none = AUX_KEYS.filter((k) => !hasAnySource(sourcesFor(k, null, ALL_DRILL_IDS)));
    expect(none.sort()).toEqual(NO_MATERIAL);
  });
});

describe("56個の鍵 × 箱なし・箱1〜5（実物の索引・seed のドリル・全部公開）", () => {
  it("材料がある鍵は必ず1問。1語目がその鍵の問題で、出どころは箱の段の順で最初に問題がある所。材料の無い鍵は0問", async () => {
    const bad: string[] = [];
    for (const key of AUX_KEYS) {
      const s = sourcesFor(key, null, ALL_DRILL_IDS);
      for (const box of BOXES) {
        for (const seed of SEEDS) {
          const qs = await build([key], box == null ? {} : { [key]: box }, seed).p;
          const tag = `${key} 箱${box ?? "なし"} ${seed}`;
          if (!hasAnySource(s)) {
            if (qs.length !== 0) bad.push(`${tag}: 材料が無いのに ${qs.length}問`);
            continue;
          }
          if (qs.length !== 1) {
            bad.push(`${tag}: ${qs.length}問`);
            continue;
          }
          const want = sourceOrder(stageFor(box)).find((src) => ownAvailable(key, src, s, seed));
          if (qs[0].parts[0].key !== key) bad.push(`${tag}: 1語目が ${qs[0].parts[0].key}`);
          if (qs[0].src !== want) bad.push(`${tag}: 出どころ ${qs[0].src}（段の順なら ${want}）`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it("V1 の再現：meri-1 は箱1・箱2でも作られる（教材の文）。keri-1・mu-1・beshi-1 の箱2はドリルに戻らない", async () => {
    for (const seed of SEEDS) {
      for (const box of [1, 2]) {
        const qs = await build(["jm:meri-1"], { "jm:meri-1": box }, seed).p;
        expect(qs.map((q) => [q.src, q.parts[0].key])).toEqual([["auto", "jm:meri-1"]]);
      }
      // keri-1・mu-1 は1語目の先生の問題が1つずつある（5教材・4教材のうち1つ）。beshi-1 は2語目だけなので教材の文
      expect((await build(["jm:keri-1"], { "jm:keri-1": 2 }, seed).p).map((q) => q.id)).toEqual(["86b5308b5a:m9"]);
      expect((await build(["jm:mu-1"], { "jm:mu-1": 2 }, seed).p).map((q) => q.id)).toEqual(["5954a8d9eb:m22"]);
      expect((await build(["jm:beshi-1"], { "jm:beshi-1": 2 }, seed).p).map((q) => [q.src, q.parts[0].key])).toEqual([["auto", "jm:beshi-1"]]);
    }
  });

  it("1つの鍵で読む教材のファイルは多くて9（その鍵の問題が無い教材は今の索引で多くて6・上限3は問題がある教材だけを数える）", async () => {
    let max = 0;
    for (const key of AUX_KEYS) {
      for (const box of BOXES) {
        for (const seed of SEEDS) {
          const { p, loads } = build([key], box == null ? {} : { [key]: box }, seed);
          await p;
          max = Math.max(max, new Set(loads).size);
        }
      }
    }
    expect(max).toBeLessThanOrEqual(9);
  });

  it("材料のある鍵を全部まとめて1回で作っても、鍵ごとに1問（同じ行・同じドリルは2回使わない）", async () => {
    const keys = AUX_KEYS.filter((k) => !NO_MATERIAL.includes(k));
    for (const box of [1, 2, 3]) {
      const qs = await build(keys, Object.fromEntries(keys.map((k) => [k, box])), "all").p;
      expect(qs.map((q) => q.parts[0].key)).toEqual(keys);
      expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
    }
  });
});

describe("公開中の教材が一部だけのとき（その鍵の教材が1つだけ公開・ドリルなし）", () => {
  it("どの鍵・どの教材でも、材料があれば必ず1問（その鍵の問題が無ければ、2語目にある組み合わせの問題を最後の手に）", async () => {
    const bad: string[] = [];
    let laterUsed = 0;
    for (const key of AUX_KEYS) {
      const e = manifest.byKey[key];
      for (const t of new Set([...e.manual, ...e.auto])) {
        const pub = new Set([t]);
        for (const box of [1, 2, 3]) {
          const qs = await build([key], { [key]: box }, "p1", pub, NO_DRILLS).p;
          if (qs.length !== 1 || !qs[0].parts.some((p) => p.key === key)) bad.push(`${key} ${t} 箱${box}: ${qs.length}問`);
          else if (qs[0].parts[0].key !== key) laterUsed++;
        }
      }
    }
    expect(bad).toEqual([]);
    expect(laterUsed).toBeGreaterThan(0);
  }, 60_000);

  it("meri-1：公開が 5954a8d9eb だけ（教材の文の行は先生の問題と傍線が重なって外れる）なら、めり が2語目の組み合わせの問題", async () => {
    const qs = await build(["jm:meri-1"], { "jm:meri-1": 1 }, "p1", new Set(["5954a8d9eb"]), NO_DRILLS).p;
    expect(qs.map((q) => [q.id, q.parts.map((p) => p.key)])).toEqual([["5954a8d9eb:m19", ["jm:nari-1", "jm:meri-1"]]]);
  });
});

describe("材料が無い鍵に記録が付く道が無い（索引の全行・seed の全ドリル）", () => {
  it("どの行のどの語の位置にも、どのドリルにも、材料の無い鍵は出ない。答えて書かれる鍵はどれも材料がある", () => {
    const writes = new Set<string>();
    for (const [, f] of files) {
      for (const r of f.rows) {
        for (const p of r.parts) expect(NO_MATERIAL, r.id).not.toContain(p.key);
        const q = questionFromRow(r, f, r.id);
        if (!q) continue;
        for (const chosen of q.choices.keys()) for (const w of auxAnswerRecord(q, chosen, { route: "text", answeredKeys: new Set(), boxBefore: null }).writes) writes.add(w.qid);
      }
    }
    for (const d of SEED_DRILLS) {
      const k = drillAuxKey(d);
      if (k) expect(NO_MATERIAL, d.id).not.toContain(k);
      const q = questionFromDrill(d);
      if (q) for (const w of auxAnswerRecord(q, 0, { route: "today", answeredKeys: new Set(), boxBefore: null }).writes) writes.add(w.qid);
    }
    expect(writes.size).toBeGreaterThan(0);
    for (const k of writes) expect(hasAnySource(sourcesFor(k, null, ALL_DRILL_IDS)), k).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 数のずれ（復習の数の札・復習の画面・今日の文法の dueToday）

const NOW = new Date();
const iso = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString();
const dueRow = (qid: string) => ({ qid, next_review: iso(-1), last_review: iso(-3) });

describe("復習の数え方：材料の無い鍵は数えも出しもしない", () => {
  beforeEach(() => {
    db.published = null;
    db.srs = [];
  });

  it("期日の meri-1 は1問と数え、復習の画面にも鍵が渡る（作れる）", async () => {
    db.srs = [dueRow("jm:meri-1")];
    expect(await fetchTodayReviewCount()).toBe(1);
    expect((await fetchTodayReviewWithBank()).auxKeys).toEqual(["jm:meri-1"]);
  });

  it("材料の無い鍵（mashi-2）は数えない。公開をやめて材料が無くなった鍵（meri-1）も数えない", async () => {
    db.srs = [dueRow("jm:mashi-2")];
    expect(await fetchTodayReviewCount()).toBe(0);
    expect((await fetchTodayReviewWithBank()).auxKeys).toEqual([]);
    db.srs = [dueRow("jm:meri-1")];
    db.published = new Set(["fe466e5a11"]);
    expect(await fetchTodayReviewCount()).toBe(0);
  });

  it("今日の文法の dueToday も同じ数え方", () => {
    const index = SEED_DRILLS.map((d) => ({ id: d.id, topicId: d.topicId, sort: d.sort ?? 0 }));
    const snapshot = (qid: string) => ({ stats: [], srs: [{ qid, box: 2, nextReview: iso(-1), lastReview: iso(-3) }] });
    const plan = (qid: string, published: Set<string> | null = null) =>
      planTodayGrammar({ index, manifest, published, snapshot: snapshot(qid), now: NOW, rng: () => 0.5 });
    expect(plan("jm:meri-1").dueToday).toBe(1);
    expect(plan("jm:mashi-2").dueToday).toBe(0);
    expect(plan("jm:meri-1", new Set(["fe466e5a11"])).dueToday).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// N1（V2 の再確認）：復習の画面で、カードに使ったドリルが「つづけてもう少し」でドリルとしても出た

const ZU1 = "jm:zu-1";
const ZU1_DRILLS = ["jodoshi-nu-06", "jodoshi-zu-05", "jodoshi-zu-06"];

describe("カードに使わないドリル（avoidDrillIds）：純関数", () => {
  it("N1：zu-1 の箱1・記録なしで、その鍵のドリル3つを使わないと、カードは教材の文から（ドリルにならない）", async () => {
    expect(manifest.byKey[ZU1].drills).toEqual(ZU1_DRILLS);
    const avoid = new Set(ZU1_DRILLS);
    for (const seed of SEEDS) {
      for (const boxes of [{ [ZU1]: 1 }, {}] as Record<string, number>[]) {
        const qs = await assembleAuxQuestions([ZU1], boxes, {
          sourcesOf: (k) => sourcesFor(k, null, ALL_DRILL_IDS),
          drillById: DRILL_BY_ID,
          loadText: async (id) => files.get(id) ?? null,
          seed,
          avoidDrillIds: avoid,
        });
        expect(qs.map((q) => [q.src, q.parts[0].key])).toEqual([["auto", ZU1]]);
        expect(avoid.has(qs[0].id)).toBe(false);
      }
    }
  });

  it("引数を渡さない呼び出しと、空の使わないドリルを渡した呼び出しは同じ結果（56鍵×6箱×種3つ）", async () => {
    for (const key of AUX_KEYS) {
      for (const box of BOXES) {
        for (const seed of SEEDS) {
          const boxes = box == null ? {} : { [key]: box };
          const a = await build([key], boxes, seed).p;
          const b = await assembleAuxQuestions([key], boxes, {
            sourcesOf: (k) => sourcesFor(k, null, ALL_DRILL_IDS),
            drillById: DRILL_BY_ID,
            loadText: async (id) => files.get(id) ?? null,
            seed,
            avoidDrillIds: new Set(),
          });
          expect(b, `${key} 箱${box ?? "なし"} ${seed}`).toEqual(a);
        }
      }
    }
  }, 60_000);

  it("全部のドリルを使わないとき：材料のある鍵は必ず1問。ドリル以外に材料があればドリルにならず、段の順もドリルを除いた出どころで今までどおり", async () => {
    const bad: string[] = [];
    const drillOnly = new Set<string>();
    for (const key of AUX_KEYS) {
      const s = sourcesFor(key, null, ALL_DRILL_IDS);
      if (!hasAnySource(s)) continue;
      const usable: AuxSources = { ...s, drills: [] };
      for (const box of BOXES) {
        for (const seed of SEEDS) {
          const boxes = box == null ? {} : { [key]: box };
          const qs = await assembleAuxQuestions([key], boxes, {
            sourcesOf: () => s,
            drillById: DRILL_BY_ID,
            loadText: async (id) => files.get(id) ?? null,
            seed,
            avoidDrillIds: ALL_DRILL_IDS,
          });
          const tag = `${key} 箱${box ?? "なし"} ${seed}`;
          if (qs.length !== 1) {
            bad.push(`${tag}: ${qs.length}問`);
            continue;
          }
          const noAvoid = await build([key], boxes, seed, null, NO_DRILLS).p; // ドリルの無い世界で作ったものと同じになるはず
          if (qs[0].src === "drill") {
            drillOnly.add(key);
            if (noAvoid.length !== 0) bad.push(`${tag}: ドリル以外で作れるのにドリル ${qs[0].id}`);
          } else {
            if (JSON.stringify(qs) !== JSON.stringify(noAvoid)) bad.push(`${tag}: ドリルの無いときと違う`);
            const want = sourceOrder(stageFor(box)).find((src) => ownAvailable(key, src, usable, seed));
            if (want && qs[0].src !== want) bad.push(`${tag}: 出どころ ${qs[0].src}（段の順なら ${want}）`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
    // 今の索引（全部公開）では、ドリルだけが材料の鍵は無い（数えた結果。報告の差の大きさ）
    expect([...drillOnly]).toEqual([]);
  }, 60_000);

  it("ドリルだけが材料の鍵（教材がどれも公開されていない）は、使わないドリルでも最後の手でカードを作る（鍵を落とさない）", async () => {
    const qs = await assembleAuxQuestions([ZU1], { [ZU1]: 2 }, {
      sourcesOf: (k) => sourcesFor(k, new Set(), ALL_DRILL_IDS),
      drillById: DRILL_BY_ID,
      loadText: async (id) => files.get(id) ?? null,
      seed: "s1",
      avoidDrillIds: new Set(ZU1_DRILLS),
    });
    expect(qs).toHaveLength(1);
    expect(qs[0].src).toBe("drill");
    expect(ZU1_DRILLS).toContain(qs[0].id);
  });
});

describe("N1：復習の画面の流れ（開始→つづけてもう少し）で同じ問題が2回出ない・数がホームと合う", () => {
  beforeEach(() => {
    db.published = null;
    db.srs = [];
  });

  /** GrammarDojoReview.tsx の loadBatch と startSession の写し（通信は手元の偽物・カードは実物の索引） */
  async function screen(published: ReadonlySet<string> | null, boxes: Record<string, number>) {
    const shown = new Set<string>();
    const snapshot = { stats: [], srs: db.srs.map((r) => ({ qid: r.qid, box: 2, nextReview: r.next_review, lastReview: r.last_review })) };
    const loadBatch = async () => {
      const { drills, auxKeys } = await fetchTodayReviewWithBank(shown);
      if (!auxKeys.length) return { drills, cards: [] as Awaited<ReturnType<typeof assembleAuxQuestions>>, auxKeys, hidden: [] as string[] };
      const avoidDrillIds = reviewAvoidDrillIds({ dueDrillIds: dueDrillIdsOf(snapshot, NOW), shownIds: shown, drills });
      const parts = await reconcileReviewCards({
        drills,
        keys: auxKeys,
        build: (keys, seed) =>
          assembleAuxQuestions(keys, boxes, {
            sourcesOf: (k) => sourcesFor(k, published, ALL_DRILL_IDS),
            drillById: DRILL_BY_ID,
            loadText: async (id) => files.get(id) ?? null,
            seed,
            avoidDrillIds,
          }),
        seed: "n1",
      });
      return { drills: parts.drills, cards: parts.cards, auxKeys, hidden: hiddenDrillIdsOf(parts) };
    };
    const rounds: string[][] = [];
    for (let i = 0; i < 5; i++) {
      const b = await loadBatch();
      if (b.drills.length + b.cards.length === 0) break;
      for (const d of b.drills) shown.add(d.id);
      for (const k of b.auxKeys) shown.add(k);
      for (const id of b.hidden) shown.add(id);
      rounds.push([...b.drills.map((d) => d.id), ...b.cards.map((c) => c.id)]);
    }
    return rounds;
  }

  it("o1：zu-1（箱1）＋その鍵のドリル3つが期日 → 開始4問（ホームと同じ）・つづけてなし・重複なし", async () => {
    db.srs = [dueRow(ZU1), ...ZU1_DRILLS.map(dueRow)];
    const home = await fetchTodayReviewCount();
    const rounds = await screen(null, { [ZU1]: 1 });
    const all = rounds.flat();
    expect(home).toBe(4);
    expect(rounds.map((r) => r.length)).toEqual([4]);
    expect(new Set(all).size).toBe(all.length);
  });

  it("o3：o1＋ほかのドリル18（期日22） → 開始20（ホームと同じ）＋つづけて2＝22・重複なし", async () => {
    const others = SEED_DRILLS.filter((d) => d.topicId.startsWith("doushi")).slice(0, 18).map((d) => d.id);
    expect(others).toHaveLength(18);
    db.srs = [dueRow(ZU1), ...ZU1_DRILLS.map(dueRow), ...others.map(dueRow)];
    const home = await fetchTodayReviewCount();
    const rounds = await screen(null, { [ZU1]: 1 });
    const all = rounds.flat();
    expect(home).toBe(20);
    expect(rounds[0]).toHaveLength(20);
    expect(all).toHaveLength(22);
    expect(new Set(all).size).toBe(all.length);
  });

  it("ドリルだけが材料のとき（教材がどれも公開されていない）：カードの段に残し、そのドリルは同じ画面で出さない（差は外した数だけ）", async () => {
    db.published = new Set();
    db.srs = [dueRow(ZU1), ...ZU1_DRILLS.map(dueRow)];
    const home = await fetchTodayReviewCount();
    const rounds = await screen(new Set(), { [ZU1]: 1 });
    const all = rounds.flat();
    expect(home).toBe(4);
    expect(new Set(all).size).toBe(all.length);
    expect(rounds).toHaveLength(1);
    expect(all).toHaveLength(3); // 1つのドリルがカードの出どころになり、ドリルの段から外れた（次に開いたときに出る）
  });
});

// ---------------------------------------------------------------------------
// R1-1（レビュー）：目録が読めないとき、数の札は鍵を数えず、復習の画面は「読み込めませんでした」を出せる

describe("R1-1：目録が読めないときの復習の数え方", () => {
  // 目録は一度読めると覚えるので、読めない場面はモジュールを読み直して作る
  async function freshDojoData() {
    vi.resetModules();
    return import("@/lib/kobun/dojoData");
  }
  beforeEach(() => {
    db.published = null;
    db.srs = [];
    db.failManifest = true;
  });
  afterAll(() => {
    db.failManifest = false;
  });

  it("期日の鍵（meri-1）とドリル1つ：札はドリルだけの1。画面用はドリル1・鍵なし・読めなかった印あり", async () => {
    db.srs = [dueRow("jm:meri-1"), dueRow(ZU1_DRILLS[0])];
    const d = await freshDojoData();
    expect(await d.fetchTodayReviewCount()).toBe(1);
    const r = await d.fetchTodayReviewWithBankAndStatus();
    expect(r.drills.map((x) => x.id)).toEqual([ZU1_DRILLS[0]]);
    expect(r.auxKeys).toEqual([]);
    expect(r.auxIndexFailed).toBe(true);
    // 今までの関数の返り値の形は変えない
    expect(Object.keys(await d.fetchTodayReviewWithBank()).sort()).toEqual(["auxKeys", "drills", "remaining", "supportBank"]);
  });

  it("期日の鍵だけ：札は0。画面用は問題なし・読めなかった印あり（「今日の分の復習はなし」と見分けられる）", async () => {
    db.srs = [dueRow("jm:meri-1")];
    const d = await freshDojoData();
    expect(await d.fetchTodayReviewCount()).toBe(0);
    const r = await d.fetchTodayReviewWithBankAndStatus();
    expect([r.drills.length, r.auxKeys.length, r.auxIndexFailed]).toEqual([0, 0, true]);
  });

  it("期日の鍵が無い・この画面で出した鍵だけ・今日もう答えた鍵だけのときは、読めなかった印を立てない（目録も読まない）", async () => {
    const d = await freshDojoData();
    db.srs = [dueRow(ZU1_DRILLS[0])];
    expect((await d.fetchTodayReviewWithBankAndStatus()).auxIndexFailed).toBe(false);
    db.srs = [dueRow("jm:meri-1")];
    expect((await d.fetchTodayReviewWithBankAndStatus(new Set(["jm:meri-1"]))).auxIndexFailed).toBe(false);
    db.srs = [{ qid: "jm:meri-1", next_review: iso(-1), last_review: new Date().toISOString() }];
    expect((await d.fetchTodayReviewWithBankAndStatus()).auxIndexFailed).toBe(false);
  });

  it("目録が読めるときは今までどおり（鍵を数える・印なし）", async () => {
    db.failManifest = false;
    db.srs = [dueRow("jm:meri-1"), dueRow(ZU1_DRILLS[0])];
    const d = await freshDojoData();
    expect(await d.fetchTodayReviewCount()).toBe(2);
    const r = await d.fetchTodayReviewWithBankAndStatus();
    expect([r.auxKeys, r.auxIndexFailed]).toEqual([["jm:meri-1"], false]);
  });
});

// ---------------------------------------------------------------------------
// B4：公開されていない教材を ?text= で開いたとき

describe("教材で絞る：公開されていない・索引に無い教材", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    db.published = null;
  });

  it("公開されていない教材は TextScopeUnavailableError（通信の失敗と分ける）。前に選んだ教材に保存しない", async () => {
    db.published = new Set(Object.keys(manifest.texts).filter((t) => t !== "97a9d9174a"));
    await expect(buildTextScopeSession("97a9d9174a")).rejects.toBeInstanceOf(TextScopeUnavailableError);
    expect(store.has(STORAGE_KEYS.dojoLastText)).toBe(false);
  });

  it("索引に無い教材も TextScopeUnavailableError。保存しない", async () => {
    await expect(buildTextScopeSession("no-such-text")).rejects.toBeInstanceOf(TextScopeUnavailableError);
    expect(store.has(STORAGE_KEYS.dojoLastText)).toBe(false);
  });

  it("公開中で問題があれば1回分ができ、前に選んだ教材に保存する", async () => {
    const s = await buildTextScopeSession("97a9d9174a", { seed: "x" });
    expect(s.cards.length).toBeGreaterThan(0);
    expect(store.get(STORAGE_KEYS.dojoLastText)).toBe("97a9d9174a");
  });
});
