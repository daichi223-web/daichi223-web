import { describe, it, expect, vi, afterEach } from "vitest";
import type { DrillIndexRow } from "@/lib/kobun/dojoData";
import type { AuxIndexRow, AuxManifest } from "@/lib/kobun/auxIndexTypes";
import type { AuxCardQuestion } from "@/lib/kobun/auxCard";
import type { GrammarDrill } from "@/lib/kobun/types";
import type { LearningSnapshot, SrsRow, StatRow } from "@/lib/learningSnapshot";
import type { DojoRange } from "@/lib/kobun/dojoRange";
import { STORAGE_KEYS } from "@/lib/storageKeys";
import { buildDojoRangeSession, loadTodayGrammarPlan } from "@/lib/kobun/todayGrammarData";
import { AUX_KEYS, auxKeyInfo } from "@/lib/kobun/auxKeys";
import { reviewTransition } from "@/lib/srsEngine";
import {
  advancedRows,
  auxAnswerRecord,
  auxGrowthLine,
  auxSourcePlan,
  auxSourcesOf,
  buildTodayCandidates,
  dueDrillIdsOf,
  growthOfAux,
  localDateStamp,
  mergeTodayDone,
  planTextScope,
  planTodayGrammar,
  sourceOrder,
  stageFor,
  srsMapOf,
  textScopeProgress,
  withoutManualOverlap,
  TODAY_GRAMMAR_MIN_NEW,
  TODAY_GRAMMAR_SIZE,
  TODAY_GRAMMAR_TEXT,
  type TodayItem,
} from "@/lib/kobun/todayGrammar";

// 今日の文法（文法道場 段階1 W3。設計 S1_sekkei.md 3.3〜3.5・6.1）。索引は小さな見本をここに持つ（W2 の生成物を待たない）
// 範囲（入口の改訂 S2 の X1。設計 S2_sugu-mondai-sekkei.md 4.2・4.3・7節・9.1）のケースは末尾

// 取得の層（todayGrammarData.ts）の確かめのため、通信する関数だけを差し替える（ほかは本物）
const dataMock = vi.hoisted(() => ({ loadSnapshot: vi.fn() }));
vi.mock("@/lib/kobun/dojoData", async (orig) => ({
  ...(await orig<typeof import("@/lib/kobun/dojoData")>()),
  fetchDrillIndex: vi.fn(async () => INDEX),
  loadAuxManifest: vi.fn(async () => MANIFEST),
  publishedAuxTexts: vi.fn(async () => PUBLISHED),
  fetchDrillsByIdsOrThrow: vi.fn(async (ids: string[]) => ids.map((id) => ({ id }) as unknown as GrammarDrill)),
  fetchDrillsForTopics: vi.fn(async () => []),
}));
vi.mock("@/lib/learningSnapshot", async (orig) => ({
  ...(await orig<typeof import("@/lib/learningSnapshot")>()),
  loadLearningSnapshot: dataMock.loadSnapshot,
}));

const NOW = new Date("2026-12-14T09:00:00+09:00");
const YESTERDAY = "2026-12-13T09:00:00+09:00";
const PAST = "2026-12-10T09:00:00+09:00";
const FUTURE = "2026-12-20T09:00:00+09:00";

/** 単元ごとに n 問のドリル（sort は 10, 20, …） */
function drillsOf(topicId: string, n: number, from = 1): DrillIndexRow[] {
  return Array.from({ length: n }, (_, i) => ({ id: `${topicId}-${String(i + from).padStart(2, "0")}`, topicId, sort: (i + from) * 10 }));
}

const KERI_PAST = "jm:keri-2";
const KERI_EI = "jm:keri-1";
const KI = "jm:ki-1";

const INDEX: DrillIndexRow[] = [
  ...drillsOf("doushi-katsuyo", 10),
  ...drillsOf("doushi-yodan", 10),
  // けり：01・02 は鍵に結びつくドリル（索引の byKey.drills）、03 は結びつかないドリル
  ...drillsOf("jodoshi-keri", 3),
  // 語彙の単元（今日の文法には入れない）
  ...drillsOf("vocab-kokon", 3),
];

const MANIFEST: AuxManifest = {
  schema: 1,
  byKey: {
    [KERI_PAST]: { auto: ["t1"], manual: [], drills: ["jodoshi-keri-01"] },
    [KERI_EI]: { auto: [], manual: ["t1"], drills: ["jodoshi-keri-02"] },
    // 公開されていない教材にしか無い鍵（published で外れる）
    [KI]: { auto: ["t-hidden"], manual: [], drills: [] },
    // 出どころが無い鍵
    "jm:mashi-2": { auto: [], manual: [], drills: [] },
  },
  texts: { t1: { title: "教材1", auto: 1, manual: 1 }, "t-hidden": { title: "非公開", auto: 1, manual: 0 } },
  excluded: {},
  inputs: {},
};
const PUBLISHED = new Set(["t1"]);

function snap(stats: Partial<StatRow>[] = [], srs: Partial<SrsRow>[] = []): LearningSnapshot {
  return {
    stats: stats.map((s) => ({ qid: s.qid!, correct: s.correct ?? 1, incorrect: s.incorrect ?? 0, lastSeen: s.lastSeen ?? YESTERDAY })),
    srs: srs.map((r) => ({ qid: r.qid!, box: r.box ?? 2, nextReview: r.nextReview ?? FUTURE, lastReview: r.lastReview ?? YESTERDAY })),
  };
}

/** 決まった乱数（毎回同じ結果にする） */
function rng(): () => number {
  let x = 0.123;
  return () => {
    x = (x * 9301 + 0.49297) % 1;
    return x;
  };
}

function plan(over: Partial<Parameters<typeof planTodayGrammar>[0]> = {}) {
  return planTodayGrammar({
    index: INDEX,
    manifest: MANIFEST,
    published: PUBLISHED,
    snapshot: snap(),
    now: NOW,
    rng: rng(),
    topicTitle: (id) => `題:${id}`,
    ...over,
  });
}

const keysOf = (items: TodayItem[]) => items.map((x) => x.key);

describe("定数", () => {
  it("1回は8問・新しい問題の枠は6（RANGE_NEW_SHARE＝0.7 の切り上げ）", () => {
    expect(TODAY_GRAMMAR_SIZE).toBe(8);
    expect(TODAY_GRAMMAR_MIN_NEW).toBe(6);
  });
});

describe("カードに使わないドリル（dueDrillIdsOf。F1 N1）", () => {
  it("期日の来ている qid のうち鍵でないものを全部（上限で切らない・今日解いたものも含む）。期日前・期日なし・鍵は入れない", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ qid: `d-${i}`, nextReview: PAST }));
    const s = snap([], [
      ...many,
      { qid: "d-today", nextReview: PAST, lastReview: "2026-12-14T08:00:00+09:00" },
      { qid: "d-future", nextReview: FUTURE },
      { qid: "d-none", nextReview: null as unknown as string },
      { qid: KERI_EI, nextReview: PAST },
    ]);
    // snap は nextReview の null を FUTURE に置き換えるので、期日なしの行は直接作る
    s.srs.find((r) => r.qid === "d-none")!.nextReview = null;
    const got = dueDrillIdsOf(s, NOW);
    expect(got).toHaveLength(31);
    expect(got).toContain("d-today");
    expect(got).not.toContain("d-future");
    expect(got).not.toContain("d-none");
    expect(got).not.toContain(KERI_EI);
  });

  it("今日の文法のドリルの段には、鍵に結びつくドリル（カードの出どころになりうるドリル）が入らない＝同じ回の中では重ならない", () => {
    const { byTopic } = buildTodayCandidates({ index: INDEX, manifest: MANIFEST, published: PUBLISHED });
    const drillItems = [...byTopic.values()].flat().filter((c) => c.kind === "drill").map((c) => c.key);
    const cardDrills = Object.keys(MANIFEST.byKey).flatMap((k) => auxSourcesOf(MANIFEST, k, PUBLISHED, new Set(INDEX.map((r) => r.id))).drills);
    expect(cardDrills.length).toBeGreaterThan(0);
    expect(drillItems.filter((d) => cardDrills.includes(d))).toEqual([]);
  });
});

describe("候補（buildTodayCandidates）", () => {
  it("鍵に結びつくドリルは鍵の候補にまとまり、出どころの無い鍵・非公開の教材だけの鍵・語彙の単元は入らない", () => {
    const { topics, byTopic, linkedDrills } = buildTodayCandidates({ index: INDEX, manifest: MANIFEST, published: PUBLISHED });
    expect(topics).toEqual(["doushi-katsuyo", "doushi-yodan", "jodoshi-keri"]);
    expect([...linkedDrills].sort()).toEqual(["jodoshi-keri-01", "jodoshi-keri-02"]);
    const keri = byTopic.get("jodoshi-keri")!;
    expect(keri.map((c) => c.key).sort()).toEqual([KERI_EI, KERI_PAST, "jodoshi-keri-03"].sort());
    // き は非公開の教材にしか無いので候補にならない（jodoshi-jisei の単元が並びに出ない）
    expect(topics).not.toContain("jodoshi-jisei");
    expect(auxKeyInfo(KERI_PAST)!.topicId).toBe("jodoshi-keri");
  });

  it("鍵の並びは結びつくドリルの sort（無ければ100）", () => {
    const { byTopic } = buildTodayCandidates({ index: INDEX, manifest: MANIFEST, published: PUBLISHED });
    const keri = byTopic.get("jodoshi-keri")!;
    expect(keri.find((c) => c.key === KERI_PAST)!.sortKey).toBe(10);
    expect(keri.find((c) => c.key === KERI_EI)!.sortKey).toBe(20);
  });

  it("索引が読めないとき（manifest が null）は、助動詞の意味のドリルもドリルの候補のまま", () => {
    const { byTopic, linkedDrills } = buildTodayCandidates({ index: INDEX, manifest: null, published: PUBLISHED });
    expect(linkedDrills.size).toBe(0);
    expect(byTopic.get("jodoshi-keri")!.map((c) => c.kind)).toEqual(["drill", "drill", "drill"]);
  });
});

describe("今日の文法の1回分（planTodayGrammar）", () => {
  it("(a) 記録なし：並びの最初の単元の新しい問題8つ", () => {
    const p = plan();
    expect(p.items).toHaveLength(8);
    expect(p.items.every((x) => x.topicId === "doushi-katsuyo")).toBe(true);
    expect(p.parts).toEqual({ review: 0, fresh: 8 });
    expect(p.reason).toBe("start");
    expect(p.current).toEqual({ topicId: "doushi-katsuyo", title: "題:doushi-katsuyo", seen: 0, total: 10 });
    expect(p.hasRecords).toBe(false);
    expect(p.dueToday).toBe(0);
  });

  it("(b) 出発点があれば、その単元から出て、前の単元のまだの問題は出ない", () => {
    const p = plan({ startPoint: "doushi-yodan" });
    expect(p.items).toHaveLength(8);
    expect(p.items.every((x) => x.topicId === "doushi-yodan")).toBe(true);
    expect(p.reason).toBe("startPoint");
    expect(p.current!.topicId).toBe("doushi-yodan");
  });

  it("(b) 出発点より前の単元でも、記録のある問題は候補に残る（期日が来れば復習に出る）", () => {
    const s = snap([], [{ qid: "doushi-katsuyo-01", box: 1, nextReview: PAST, lastReview: YESTERDAY }]);
    const p = plan({ startPoint: "doushi-yodan", snapshot: s });
    expect(keysOf(p.items)).toContain("doushi-katsuyo-01");
    expect(p.items.filter((x) => x.topicId === "doushi-katsuyo")).toHaveLength(1);
    expect(p.parts.review).toBe(1);
  });

  it("(c) 最後の単元が出発点より後ろなら、その単元から（新しい問題はいまの単元を先に取る）", () => {
    const p = plan({ lastTopic: "jodoshi-keri" });
    expect(p.reason).toBe("lastTopic");
    expect(p.current!.topicId).toBe("jodoshi-keri");
    // けりの候補3つ（結びつかないドリル1・鍵2）が全部入り、結びつくドリルの id は出ない
    expect(keysOf(p.items)).toEqual(expect.arrayContaining(["jodoshi-keri-03", KERI_PAST, KERI_EI]));
    expect(keysOf(p.items)).not.toContain("jodoshi-keri-01");
    expect(keysOf(p.items)).not.toContain("jodoshi-keri-02");
  });

  it("ドリルの候補が先、鍵の候補が後（8節 J6）。1回の中で同じ鍵は1回", () => {
    const p = plan({ lastTopic: "jodoshi-keri" });
    const kinds = p.items.map((x) => x.kind);
    const firstAux = kinds.indexOf("aux");
    expect(firstAux).toBeGreaterThan(0);
    expect(kinds.slice(firstAux).every((k) => k === "aux")).toBe(true);
    const keys = keysOf(p.items);
    expect(new Set(keys).size).toBe(keys.length);
    const aux = p.items.find((x) => x.kind === "aux" && x.key === KERI_PAST);
    expect(aux && aux.kind === "aux" ? aux.group : null).toBe(auxKeyInfo(KERI_PAST)!.group);
  });

  it("(d) 復習があれば復習2つ・新しい6つ（期日の古い順。今日もう解いたものは除く）", () => {
    const s = snap(
      [{ qid: "doushi-katsuyo-01" }, { qid: "doushi-katsuyo-02" }, { qid: "doushi-katsuyo-03" }, { qid: "doushi-katsuyo-04" }],
      [
        { qid: "doushi-katsuyo-01", box: 1, nextReview: PAST, lastReview: YESTERDAY },
        { qid: "doushi-katsuyo-02", box: 2, nextReview: "2026-12-11T09:00:00+09:00", lastReview: YESTERDAY },
        { qid: "doushi-katsuyo-03", box: 2, nextReview: "2026-12-12T09:00:00+09:00", lastReview: YESTERDAY },
        // 今日もう解いた（期日が来ていても今日の分に入れない）
        { qid: "doushi-katsuyo-04", box: 1, nextReview: PAST, lastReview: "2026-12-14T08:00:00+09:00" },
      ],
    );
    const p = plan({ snapshot: s });
    expect(p.parts).toEqual({ review: 2, fresh: 6 });
    expect(keysOf(p.items).slice(0, 2)).toEqual(["doushi-katsuyo-01", "doushi-katsuyo-02"]);
    expect(p.dueToday).toBe(3);
    expect(p.hasRecords).toBe(true);
    expect(p.current).toEqual({ topicId: "doushi-katsuyo", title: "題:doushi-katsuyo", seen: 4, total: 10 });
  });

  it("(d) 新しい問題が無ければ復習で埋まる。鍵の期日も復習に入る", () => {
    const index = drillsOf("doushi-katsuyo", 6);
    const manifest: AuxManifest = { ...MANIFEST, byKey: { [KERI_PAST]: { auto: ["t1"], manual: [], drills: [] } } };
    const ids = [...index.map((r) => r.id), KERI_PAST];
    const s = snap(
      ids.map((qid) => ({ qid })),
      ids.map((qid, i) => ({ qid, box: 1, nextReview: `2026-12-0${i + 1}T09:00:00+09:00`, lastReview: YESTERDAY })),
    );
    const p = plan({ index, manifest, snapshot: s });
    expect(p.items).toHaveLength(7);
    expect(p.parts).toEqual({ review: 7, fresh: 0 });
    expect(keysOf(p.items)).toContain(KERI_PAST);
    expect(p.current).toBeNull();
    expect(p.dueToday).toBe(7);
  });
});

describe("目録が読めないとき（manifest が null。F1 R1-1 と同じ扱い：鍵を数えず、ドリルだけ）", () => {
  // 期日の鍵 KERI_EI（目録があれば材料あり）と、期日のドリル doushi-katsuyo-01
  const dueBoth = () =>
    snap(
      [{ qid: KERI_EI }, { qid: "doushi-katsuyo-01" }],
      [
        { qid: KERI_EI, box: 1, nextReview: PAST, lastReview: YESTERDAY },
        { qid: "doushi-katsuyo-01", box: 1, nextReview: "2026-12-11T09:00:00+09:00", lastReview: YESTERDAY },
      ],
    );

  it("dueToday は鍵を数えず、ドリルだけ（1）。1回分に鍵のカードは入らず、ドリルだけで組む（結びつくドリルもドリルとして候補）", () => {
    const p = plan({ manifest: null, snapshot: dueBoth(), lastTopic: "jodoshi-keri" });
    expect(p.dueToday).toBe(1);
    expect(p.items.every((x) => x.kind === "drill")).toBe(true);
    expect(keysOf(p.items)).toContain("doushi-katsuyo-01");
    expect(p.parts.review).toBe(1);
    expect(keysOf(p.items)).toEqual(expect.arrayContaining(["jodoshi-keri-01", "jodoshi-keri-02", "jodoshi-keri-03"]));
    // 記録がある人かどうかは鍵の記録でも見る（今までどおり）
    expect(p.hasRecords).toBe(true);
  });

  it("期日の鍵がたくさんあっても、作れない鍵で復習の枠（上限20）を使わない。期日のドリルは復習に入る", () => {
    const keys = AUX_KEYS.slice(0, 25);
    const s = snap(
      [],
      [
        ...keys.map((qid) => ({ qid, box: 1, nextReview: "2026-12-01T09:00:00+09:00", lastReview: "2026-11-30T09:00:00+09:00" })),
        { qid: "doushi-katsuyo-01", box: 1, nextReview: PAST, lastReview: YESTERDAY },
      ],
    );
    const p = plan({ manifest: null, snapshot: s });
    expect(p.dueToday).toBe(1);
    expect(keysOf(p.items)).toContain("doushi-katsuyo-01");
    expect(p.parts.review).toBe(1);
  });

  it("目録があるときは今までどおり（鍵も数える・鍵のカードが入る）", () => {
    const p = plan({ snapshot: dueBoth(), lastTopic: "jodoshi-keri" });
    expect(p.dueToday).toBe(2);
    expect(keysOf(p.items)).toEqual(expect.arrayContaining(["doushi-katsuyo-01", KERI_EI]));
    expect(p.parts.review).toBe(2);
  });
});

describe("箱と出どころ（3.4）", () => {
  it("stageFor：記録なし・箱1＝ドリル、箱2＝先生の問題、箱3以上＝教材の文", () => {
    expect(stageFor(undefined)).toBe("drill");
    expect(stageFor(1)).toBe("drill");
    expect(stageFor(2)).toBe("manual");
    expect(stageFor(3)).toBe("auto");
    expect(stageFor(5)).toBe("auto");
  });

  it("sourceOrder：段の中で探す順", () => {
    expect(sourceOrder("drill")).toEqual(["drill", "manual", "auto"]);
    expect(sourceOrder("manual")).toEqual(["manual", "auto", "drill"]);
    expect(sourceOrder("auto")).toEqual(["auto", "manual", "drill"]);
  });

  it("auxSourcePlan：段の順に並べ、同じ出どころの中はこの回でまだ使っていない教材を先に。同じ種なら同じ並び", () => {
    const sources = { drills: ["d1", "d2"], manual: ["m1"], auto: ["a1", "a2", "a3"] };
    const p = auxSourcePlan(3, sources, "seed", new Set(["a2"]));
    expect(p.map((x) => x.src)).toEqual(["auto", "auto", "auto", "manual", "drill", "drill"]);
    expect(p[2]).toEqual({ src: "auto", ref: "a2" });
    expect(auxSourcePlan(3, sources, "seed", new Set(["a2"]))).toEqual(p);
    expect(auxSourcePlan(undefined, sources, "seed").map((x) => x.src)).toEqual(["drill", "drill", "manual", "auto", "auto", "auto"]);
  });

  it("auxSourcesOf：公開中の教材と DB にあるドリルだけ", () => {
    const m: AuxManifest = { ...MANIFEST, byKey: { [KI]: { auto: ["t1", "t-hidden"], manual: ["t-hidden"], drills: ["x", "jodoshi-keri-03"] } } };
    expect(auxSourcesOf(m, KI, PUBLISHED, new Set(INDEX.map((r) => r.id)))).toEqual({ drills: ["jodoshi-keri-03"], manual: [], auto: ["t1"] });
    expect(auxSourcesOf(m, KI, null).auto).toEqual(["t1", "t-hidden"]);
    expect(auxSourcesOf(null, KI, null)).toEqual({ drills: [], manual: [], auto: [] });
  });
});

/** 教材の行（見本） */
function row(id: string, src: "auto" | "manual", key: string, sentenceId: string, span: [number, number], extra: Partial<AuxIndexRow> = {}): AuxIndexRow {
  return { id, src, textId: "t1", sentenceId, span, spanText: "x".repeat(span[1] - span[0]), parts: [{ form: "けり", key }], ...extra };
}

describe("先生の問題と傍線が重なる教材の文の問題を外す（withoutManualOverlap）", () => {
  it("同じ教材・同じ文で傍線が1字でも重なる自動の行だけを外す。先生の問題は残す", () => {
    const rows = [
      row("t1:m1", "manual", KERI_PAST, "s1", [5, 9]),
      row("t1:s1-t3", "auto", KERI_PAST, "s1", [7, 10]), // 重なる → 外す
      row("t1:s1-t9", "auto", KERI_PAST, "s1", [9, 12]), // 端が接するだけ → 残す
      row("t1:s2-t3", "auto", KERI_PAST, "s2", [5, 9]), // 別の文 → 残す
      { ...row("t2:s1-t3", "auto", KERI_PAST, "s1", [5, 9]), textId: "t2" }, // 別の教材 → 残す
    ];
    expect(withoutManualOverlap(rows).map((r) => r.id)).toEqual(["t1:m1", "t1:s1-t9", "t1:s2-t3", "t2:s1-t3"]);
    // 先生の問題が無ければそのまま
    expect(withoutManualOverlap(rows.slice(1)).map((r) => r.id)).toEqual(rows.slice(1).map((r) => r.id));
  });

  it("教材で絞る1回の中にも、重なる自動の行は出ない（鍵を埋めるときも）", () => {
    const rows = [row("t1:m1", "manual", KERI_PAST, "s1", [5, 9]), row("t1:s1-t3", "auto", KERI_PAST, "s1", [6, 8]), row("t1:s4-t1", "auto", KERI_PAST, "s4", [0, 2])];
    const items = planTextScope({ rows, snapshot: snap(), seed: "s", now: NOW });
    expect(items.map((x) => (x.kind === "aux" ? x.rowId : ""))).not.toContain("t1:s1-t3");
    expect(items).toHaveLength(2);
  });
});

describe("教材で絞るとき（planTextScope）", () => {
  const rows = [
    row("t1:s1-t1", "auto", KERI_PAST, "s1", [0, 2]),
    row("t1:s2-t1", "auto", KERI_PAST, "s2", [0, 2]),
    row("t1:s3-t1", "auto", KERI_EI, "s3", [0, 2]),
    row("t1:s4-t1", "auto", "jm:mu-1", "s4", [0, 2], { parts: [{ form: "む", key: "jm:mu-1" }] }),
    row("t1:s5-t1", "auto", "jm:mu-2", "s5", [0, 2], { parts: [{ form: "む", key: "jm:mu-2" }] }),
  ];

  it("期日の来た鍵 → まだ記録の無い鍵 → 箱の小さい鍵の順に、鍵ごとに1行。足りなければ同じ鍵の別の行で埋める", () => {
    const s = snap(
      [{ qid: "jm:mu-1" }, { qid: "jm:mu-2" }, { qid: KERI_EI }],
      [
        { qid: "jm:mu-1", box: 4, nextReview: FUTURE },
        { qid: "jm:mu-2", box: 2, nextReview: FUTURE },
        { qid: KERI_EI, box: 3, nextReview: PAST, lastReview: YESTERDAY },
      ],
    );
    const items = planTextScope({ rows, snapshot: s, seed: "x", now: NOW });
    expect(keysOf(items)).toEqual([KERI_EI, KERI_PAST, "jm:mu-2", "jm:mu-1", KERI_PAST]);
    expect(items.every((x) => x.kind === "aux" && !!x.rowId)).toBe(true);
    // 同じ鍵の2つ目は別の行
    const keriRows = items.filter((x) => x.key === KERI_PAST).map((x) => (x.kind === "aux" ? x.rowId : ""));
    expect(new Set(keriRows).size).toBe(2);
  });

  it("前の回で出した行は後回しにする。同じ種なら同じ結果", () => {
    const a = planTextScope({ rows, snapshot: snap(), seed: "x", now: NOW, size: 4 });
    const b = planTextScope({ rows, snapshot: snap(), seed: "x", now: NOW, size: 4 });
    expect(a).toEqual(b);
    const firstKeri = a.find((x) => x.key === KERI_PAST);
    const used = new Set([firstKeri && firstKeri.kind === "aux" ? firstKeri.rowId! : ""]);
    const c = planTextScope({ rows, snapshot: snap(), seed: "x", now: NOW, size: 4, exclude: used });
    const keri = c.find((x) => x.key === KERI_PAST);
    expect(keri && keri.kind === "aux" ? keri.rowId : "").not.toBe([...used][0]);
  });
});

/** ドリルから作ったカードの問題（見本） */
function drillCard(): AuxCardQuestion {
  const info = auxKeyInfo(KERI_PAST)!;
  return {
    id: "jodoshi-keri-01",
    src: "drill",
    parts: [{ form: "けり", key: KERI_PAST }],
    prompt: "【けり】の意味は？",
    choices: [info.meaning, auxKeyInfo(KERI_EI)!.meaning, "完了", "存続"],
    answerIndex: 0,
    drill: { id: "jodoshi-keri-01", topicId: "jodoshi-keri", kind: "imi", prompt: "【けり】の意味は？", choices: [], answer: info.meaning, explanation: "" },
    topicId: "jodoshi-keri",
  };
}

/** 先生の組み合わせの問題（見本） */
function comboCard(): AuxCardQuestion {
  return {
    id: "t1:m3",
    src: "manual",
    parts: [
      { form: "けり", key: KERI_PAST },
      { form: "む", key: "jm:mu-1" },
    ],
    prompt: "傍線部の「けり」「む」の意味の組み合わせは？",
    choices: ["過去・推量", "詠嘆・推量", "過去・意志", "詠嘆・意志"],
    answerIndex: 0,
    sentence: { textId: "t1", title: "教材1", text: "あいうえお", span: [0, 2] },
    topicId: "jodoshi-keri",
  };
}

describe("記録（auxAnswerRecord）", () => {
  it("srs_state・word_stats の qid は鍵（ドリルの id は書かない）。learning_events は aux-meaning の1行", () => {
    const r = auxAnswerRecord(drillCard(), 0, { route: "today", answeredKeys: new Set(), boxBefore: null });
    expect(r.writes).toEqual([{ qid: KERI_PAST, ok: true }]);
    expect(r.event).toMatchObject({
      area: "grammar",
      action: "answer",
      targetType: "aux-meaning",
      targetId: KERI_PAST,
      correct: true,
      chosen: auxKeyInfo(KERI_PAST)!.meaning,
      format: "aux-card",
      route: "today",
    });
    expect(r.event.targetType.length).toBeLessThanOrEqual(20);
    expect(r.event.ctx).toEqual({
      src: "drill",
      keys: [KERI_PAST],
      partOk: [true],
      drill: "jodoshi-keri-01",
      choices: drillCard().choices,
      box: null,
      first: true,
    });
    expect(r.answer).toEqual({ questionId: "jodoshi-keri-01", keys: [KERI_PAST], partOk: [true], ok: true, first: [true] });
  });

  it("同じ回で同じ鍵を2回答えたら、2回目は箱と正誤を進めない（8節 J3）。記録の行は残す", () => {
    const r = auxAnswerRecord(drillCard(), 1, { route: "text", answeredKeys: new Set([KERI_PAST]), boxBefore: 2 });
    expect(r.writes).toEqual([]);
    expect(r.answer.first).toEqual([false]);
    expect(r.event.correct).toBe(false);
    expect(r.event.route).toBe("text");
    expect(r.event.ctx).toMatchObject({ first: false, box: 2 });
  });

  it("組み合わせの問題は1行。部分ごとの正誤を ctx に、正しいのは全部が正しいときだけ。部分ごとの鍵に書く", () => {
    const r = auxAnswerRecord(comboCard(), 2, { route: "review", answeredKeys: new Set(), boxBefore: 3 });
    expect(r.answer.partOk).toEqual([true, false]);
    expect(r.answer.ok).toBe(false);
    expect(r.writes).toEqual([
      { qid: KERI_PAST, ok: true },
      { qid: "jm:mu-1", ok: false },
    ]);
    expect(r.event.targetId).toBe(KERI_PAST);
    expect(r.event.ctx).toMatchObject({ src: "manual", keys: [KERI_PAST, "jm:mu-1"], partOk: [true, false], text: "t1", no: 3, box: 3, first: true });
    expect(r.event.ctx).not.toHaveProperty("drill");
  });
});

describe("結果画面の進み（growthOfAux）", () => {
  it("reviewTransition と同じ箱を出す。その回の最初の答えだけ・鍵ごとに1行", () => {
    const srs = srsMapOf(
      snap(
        [],
        [
          { qid: KERI_PAST, box: 2, nextReview: PAST, lastReview: YESTERDAY },
          { qid: KERI_EI, box: 3, nextReview: FUTURE, lastReview: YESTERDAY },
        ],
      ),
    );
    const answers = [
      { keys: [KERI_PAST], partOk: [true], first: [true] },
      { keys: [KERI_EI], partOk: [true], first: [true] },
      { keys: ["jm:mu-1"], partOk: [false], first: [true] },
      { keys: [KERI_PAST], partOk: [false], first: [false] },
    ];
    const rows = growthOfAux(answers, srs, NOW);
    const expected = (k: string, ok: boolean) =>
      reviewTransition(srs[k] ? { box: srs[k].box, next_review: srs[k].next_review, last_review: srs[k].last_review } : null, ok, NOW).box;
    expect(rows).toEqual([
      { key: KERI_PAST, before: 2, after: expected(KERI_PAST, true), ok: true },
      { key: KERI_EI, before: 3, after: expected(KERI_EI, true), ok: true },
      { key: "jm:mu-1", before: null, after: expected("jm:mu-1", false), ok: false },
    ]);
    // 期日前の正解は動かない
    expect(rows[1].after).toBe(3);
    expect(advancedRows(rows).map((r) => r.key)).toEqual([KERI_PAST, "jm:mu-1"]);
    expect(auxGrowthLine(rows)).toBe("1つの意味が一段上へ・はじめての意味 1");
    expect(auxGrowthLine([])).toBeNull();
  });
});

describe("今日の分を終えた印", () => {
  it("同じ日は足し、日が変われば今回の分だけ", () => {
    expect(localDateStamp(new Date(2026, 11, 4, 23, 0))).toBe("2026-12-04");
    const d = new Date(2026, 11, 14, 10, 0);
    const a = mergeTodayDone(null, { n: 8, promoted: 2 }, d);
    expect(a).toEqual({ date: "2026-12-14", n: 8, promoted: 2 });
    expect(mergeTodayDone(a, { n: 8, promoted: 1 }, d)).toEqual({ date: "2026-12-14", n: 16, promoted: 3 });
    expect(mergeTodayDone(a, { n: 5, promoted: 0 }, new Date(2026, 11, 15, 7, 0))).toEqual({ date: "2026-12-15", n: 5, promoted: 0 });
  });
});

// ---------------------------------------------------------------------------
// 範囲（入口の改訂 S2 の X1）

const units = (from: string, to: string): DojoRange => ({ kind: "units", from, to });
const yodan = (n: number) => `doushi-yodan-${String(n).padStart(2, "0")}`;
const katsuyo = (n: number) => `doushi-katsuyo-${String(n).padStart(2, "0")}`;

describe("範囲を渡さない（全部）＝今までと同じ", () => {
  const snaps = [
    snap(),
    snap([{ qid: katsuyo(1) }, { qid: katsuyo(2) }], [{ qid: katsuyo(1), box: 1, nextReview: PAST, lastReview: YESTERDAY }]),
    snap([{ qid: KERI_EI }], [{ qid: KERI_EI, box: 1, nextReview: PAST, lastReview: YESTERDAY }]),
  ];

  it("range を省略しても { kind: 'all' } でも、出力は同じ（出発点・最後の単元を渡したときも）", () => {
    for (const s of snaps) {
      for (const extra of [{}, { startPoint: "doushi-yodan" }, { lastTopic: "jodoshi-keri" }]) {
        expect(plan({ snapshot: s, range: { kind: "all" }, ...extra })).toEqual(plan({ snapshot: s, ...extra }));
      }
    }
  });

  it("初めての生徒：出発点が無ければ動詞の活用から、あれば出発点の単元から（設計 3.4）", () => {
    const a = plan({ range: { kind: "all" } });
    expect(a.current!.topicId).toBe("doushi-katsuyo");
    expect(a.items.every((x) => x.topicId === "doushi-katsuyo")).toBe(true);
    const b = plan({ range: { kind: "all" }, startPoint: "doushi-yodan" });
    expect(b.current!.topicId).toBe("doushi-yodan");
    expect(b.items.every((x) => x.topicId === "doushi-yodan")).toBe(true);
  });

  it("lastTopic を渡さなければ、いまの単元は出発の位置から決まる（取得の層は渡さない。7節 F3）", () => {
    const s = snap([1, 2, 3].map((n) => ({ qid: katsuyo(n) })));
    const p = plan({ snapshot: s, lastTopic: null });
    expect(p.current!.topicId).toBe("doushi-katsuyo");
    expect(p.reason).toBe("start");
    expect(plan({ snapshot: s, lastTopic: "jodoshi-keri" }).current!.topicId).toBe("jodoshi-keri");
  });

  it("新しい項目：rangeTotal・rangeLeft は出発の位置から後ろ、topics・progress は範囲を問わない", () => {
    const p = plan({ snapshot: snap([{ qid: katsuyo(1) }, { qid: KERI_PAST }]) });
    expect(p.topics).toEqual(["doushi-katsuyo", "doushi-yodan", "jodoshi-keri"]);
    expect(p.rangeTotal).toBe(23);
    expect(p.rangeLeft).toBe(21);
    expect(p.progress).toEqual({
      "doushi-katsuyo": { seen: 1, total: 10 },
      "doushi-yodan": { seen: 0, total: 10 },
      "jodoshi-keri": { seen: 1, total: 3 },
    });
    const q = plan({ snapshot: snap([{ qid: katsuyo(1) }]), startPoint: "doushi-yodan" });
    expect(q.rangeTotal).toBe(13);
    expect(q.rangeLeft).toBe(13);
  });
});

describe("単元の範囲（units）", () => {
  it("範囲の中の単元だけ。新しい問題は範囲のはじめから並び順に（1単元）", () => {
    const p = plan({ range: units("doushi-yodan", "doushi-yodan") });
    expect(p.items).toHaveLength(8);
    expect(p.items.every((x) => x.topicId === "doushi-yodan")).toBe(true);
    expect(keysOf(p.items).slice(0, 6)).toEqual([1, 2, 3, 4, 5, 6].map(yodan));
    expect(p.current).toEqual({ topicId: "doushi-yodan", title: "題:doushi-yodan", seen: 0, total: 10 });
    expect(p.reason).toBe("start");
    expect(p.rangeTotal).toBe(10);
    expect(p.rangeLeft).toBe(10);
  });

  it("答えた問題は次から新しい問題に数えない＝続きから（5問目から）", () => {
    const s = snap([1, 2, 3, 4].map((n) => ({ qid: yodan(n) })));
    const p = plan({ snapshot: s, range: units("doushi-yodan", "doushi-yodan") });
    expect(keysOf(p.items).slice(0, 6)).toEqual([5, 6, 7, 8, 9, 10].map(yodan));
    expect(p.items.every((x) => x.topicId === "doushi-yodan")).toBe(true);
    expect(p.rangeLeft).toBe(6);
    expect(p.current!.seen).toBe(4);
  });

  it("範囲が複数の単元なら、まだの問題がある最初の単元から（前の単元を終えていれば次の単元へ）", () => {
    const s = snap(Array.from({ length: 10 }, (_, i) => ({ qid: katsuyo(i + 1) })));
    const p = plan({ snapshot: s, range: units("doushi-katsuyo", "jodoshi-keri") });
    expect(p.current!.topicId).toBe("doushi-yodan");
    expect(p.reason).toBe("next");
    expect(keysOf(p.items).slice(0, 6)).toEqual([1, 2, 3, 4, 5, 6].map(yodan));
    expect(p.rangeTotal).toBe(23);
    expect(p.rangeLeft).toBe(13);
  });

  it("出発点と最後の単元は使わない（範囲のはじめから。出発点の前の単元でも出す）", () => {
    const p = plan({ range: units("doushi-katsuyo", "jodoshi-keri"), startPoint: "doushi-yodan", lastTopic: "jodoshi-keri" });
    expect(p.current!.topicId).toBe("doushi-katsuyo");
    expect(p.reason).toBe("start");
    expect(p.items.every((x) => x.topicId === "doushi-katsuyo")).toBe(true);
  });

  it("範囲の外の単元の問題は、新しい問題も期日の復習も出ない。範囲の中の期日だけ混ぜる。dueToday は範囲を問わない数", () => {
    const s = snap(
      [{ qid: katsuyo(1) }, { qid: KERI_EI }, { qid: yodan(1) }],
      [
        { qid: katsuyo(1), box: 1, nextReview: PAST, lastReview: YESTERDAY },
        { qid: KERI_EI, box: 1, nextReview: "2026-12-11T09:00:00+09:00", lastReview: YESTERDAY },
        { qid: yodan(1), box: 1, nextReview: "2026-12-12T09:00:00+09:00", lastReview: YESTERDAY },
      ],
    );
    const p = plan({ snapshot: s, range: units("doushi-yodan", "doushi-yodan") });
    expect(p.items.every((x) => x.topicId === "doushi-yodan")).toBe(true);
    expect(keysOf(p.items)).not.toContain(katsuyo(1));
    expect(keysOf(p.items)).not.toContain(KERI_EI);
    expect(keysOf(p.items)[0]).toBe(yodan(1));
    expect(p.parts).toEqual({ review: 1, fresh: 7 });
    expect(p.dueToday).toBe(3);
    // 全部の範囲では今までどおり、ほかの単元（けり）の期日も入る（復習の枠は2つ＝期日の古い順）
    const all = plan({ snapshot: s });
    expect(keysOf(all.items)[0]).toBe(katsuyo(1));
    expect(keysOf(all.items)).toContain(KERI_EI);
    expect(all.parts.review).toBe(2);
    expect(all.dueToday).toBe(3);
  });

  it("範囲の中の鍵：結びつくドリルは鍵の候補のまま（ドリルの id は出ない）。ドリルが先、鍵が後", () => {
    const p = plan({ range: units("jodoshi-keri", "jodoshi-keri") });
    expect(keysOf(p.items).sort()).toEqual([KERI_EI, KERI_PAST, "jodoshi-keri-03"].sort());
    expect(p.items[0].kind).toBe("drill");
    expect(p.rangeTotal).toBe(3);
  });

  it("範囲を全部終えたら rangeLeft は0・いまの単元は null。期日・苦手・途中で8問になり、練習が続く", () => {
    const ids = Array.from({ length: 10 }, (_, i) => yodan(i + 1));
    const s = snap(
      ids.map((qid, i) => ({ qid, correct: i % 3 === 0 ? 0 : 2, incorrect: i % 3 === 0 ? 2 : 0 })),
      ids.map((qid, i) => ({ qid, box: i < 2 ? 1 : 3, nextReview: i < 2 ? PAST : FUTURE, lastReview: YESTERDAY })),
    );
    const p = plan({ snapshot: s, range: units("doushi-yodan", "doushi-yodan") });
    expect(p.rangeLeft).toBe(0);
    expect(p.rangeTotal).toBe(10);
    expect(p.current).toBeNull();
    expect(p.items).toHaveLength(8);
    expect(p.items.every((x) => x.topicId === "doushi-yodan")).toBe(true);
    expect(keysOf(p.items).slice(0, 2)).toEqual([yodan(1), yodan(2)]);
    expect(p.parts.review).toBe(2);
  });

  it("範囲に問題のある単元が無いときは空（出せる問題がない）", () => {
    const p = plan({ range: units("keigo", "keigo-teinei") });
    expect(p.items).toEqual([]);
    expect(p.current).toBeNull();
    expect(p.rangeTotal).toBe(0);
    expect(p.rangeLeft).toBe(0);
  });
});

describe("教材の範囲（planTodayGrammar は組まない・textScopeProgress）", () => {
  it("items は空。dueToday・hasRecords・topics は出す", () => {
    const s = snap([{ qid: katsuyo(1) }], [{ qid: katsuyo(1), box: 1, nextReview: PAST, lastReview: YESTERDAY }]);
    const p = plan({ snapshot: s, range: { kind: "text", textId: "t1" } });
    expect(p.items).toEqual([]);
    expect(p.parts).toEqual({ review: 0, fresh: 0 });
    expect(p.dueToday).toBe(1);
    expect(p.hasRecords).toBe(true);
    expect(p.topics).toEqual(["doushi-katsuyo", "doushi-yodan", "jodoshi-keri"]);
    expect(p.rangeLeft).toBe(0);
  });

  it("textScopeProgress：planTextScope と同じ数え方の鍵（重なる自動の行を外す）のうち、記録の無い鍵の数", () => {
    const rows = [
      row("t1:m1", "manual", KERI_PAST, "s1", [5, 9]),
      row("t1:s1-t3", "auto", "jm:mu-1", "s1", [6, 8], { parts: [{ form: "む", key: "jm:mu-1" }] }), // 重なる → 数えない
      row("t1:s2-t1", "auto", KERI_EI, "s2", [0, 2], { parts: [{ form: "けり", key: KERI_EI }] }),
      row("t1:s3-t1", "auto", KERI_EI, "s3", [0, 2], { parts: [{ form: "けり", key: KERI_EI }] }),
    ];
    expect(textScopeProgress(rows, snap())).toEqual({ left: 2, total: 2 });
    expect(textScopeProgress(rows, snap([{ qid: KERI_EI }]))).toEqual({ left: 1, total: 2 });
    expect(textScopeProgress(rows, snap([{ qid: KERI_EI }, { qid: KERI_PAST }]))).toEqual({ left: 0, total: 2 });
  });
});

// 2026-12-14 F2（画面確認 V4 3.9）：書き込みが返る前に次の回を組んでも、この画面で答えた問題を新しい問題にしない
describe("この画面で答えた qid（answered）", () => {
  it("記録にまだ無くても、答えたドリルは新しい問題にならず済みと数える（範囲を変えた直後の1問目に出ない）", () => {
    const r = units("doushi-katsuyo", "doushi-katsuyo");
    const before = plan({ range: r });
    expect(before.items[0].key).toBe(katsuyo(1));
    const p = plan({ range: r, answered: new Set([katsuyo(1)]) });
    expect(p.items[0].key).toBe(katsuyo(2));
    expect(keysOf(p.items).slice(0, 6)).toEqual([2, 3, 4, 5, 6, 7].map(katsuyo));
    expect(p.rangeLeft).toBe(9);
    expect(p.current!.seen).toBe(1);
    expect(p.progress["doushi-katsuyo"].seen).toBe(1);
  });

  it("全部の範囲でも同じ（いまの単元の数・残りの数も答えた分だけ減る）", () => {
    const answered = new Set([1, 2, 3].map(katsuyo));
    const p = plan({ answered });
    expect(keysOf(p.items)).not.toContain(katsuyo(1));
    expect(keysOf(p.items)[0]).toBe(katsuyo(4));
    expect(p.rangeLeft).toBe(plan().rangeLeft - 3);
    // 記録に載ったあとと同じ問題・同じ数になる
    const recorded = plan({ snapshot: snap([1, 2, 3].map((n) => ({ qid: katsuyo(n) }))) });
    expect(p.rangeLeft).toBe(recorded.rangeLeft);
    expect(p.current).toEqual(recorded.current);
  });

  it("記録にもう載っているものは、数え方は今までと同じ。問題は、ほかに出す問題があるうちは出さず回の最後に回す", () => {
    const s = snap([1, 2, 3, 4].map((n) => ({ qid: yodan(n) })));
    const r = units("doushi-yodan", "doushi-yodan");
    const a = plan({ snapshot: s, range: r });
    const b = plan({ snapshot: s, range: r, answered: new Set([1, 2, 3, 4].map(yodan)) });
    expect(b.rangeLeft).toBe(a.rangeLeft);
    expect(b.current).toEqual(a.current);
    expect(b.progress).toEqual(a.progress);
    expect(keysOf(b.items).slice(0, 6)).toEqual([5, 6, 7, 8, 9, 10].map(yodan));
    expect(b.items).toHaveLength(8);
    // 前に答えた問題の枠（O-1）は、ほかの問題が無いので、この画面で答えた問題から並び順に回の最後へ
    expect(keysOf(b.items).slice(6)).toEqual([yodan(1), yodan(2)]);
    // answered を渡さない・空なら今までと同じ
    expect(plan({ snapshot: s, range: r, answered: new Set() })).toEqual(a);
  });

  it("前に答えた問題の枠（O-1）は、この画面で答えていない問題を先に使う（記録が古く「苦手」に見えても入れない）", () => {
    // 記録が古い：1 は前の日に間違えた記録のまま（この画面で答えた書き込みがまだ返っていない）
    const s = snap([{ qid: yodan(1), correct: 0, incorrect: 3 }, { qid: yodan(2) }]);
    const r = units("doushi-yodan", "doushi-yodan");
    expect(keysOf(plan({ snapshot: s, range: r }).items)).toContain(yodan(1));
    const p = plan({ snapshot: s, range: r, answered: new Set([yodan(1)]) });
    expect(keysOf(p.items)).not.toContain(yodan(1));
    expect(keysOf(p.items)).toContain(yodan(2));
  });

  it("期日の来た問題でも、この画面で答えたものは今日の復習に入れず、復習の数にも数えない", () => {
    const s = snap([{ qid: yodan(1) }], [{ qid: yodan(1), box: 1, nextReview: PAST, lastReview: YESTERDAY }]);
    const r = units("doushi-yodan", "doushi-yodan");
    expect(keysOf(plan({ snapshot: s, range: r }).items)[0]).toBe(yodan(1));
    const p = plan({ snapshot: s, range: r, answered: new Set([yodan(1)]) });
    expect(keysOf(p.items)).not.toContain(yodan(1));
    expect(p.parts.review).toBe(0);
    expect(p.dueToday).toBe(0);
  });

  it("範囲の問題を全部この画面で答えていても空にしない（足りない分だけ回の最後に足す）", () => {
    const r = units("jodoshi-keri", "jodoshi-keri");
    const all = plan({ range: r });
    const answered = new Set(keysOf(all.items));
    const p = plan({ range: r, answered });
    expect(p.rangeLeft).toBe(0);
    expect(p.current).toBeNull();
    expect(keysOf(p.items).sort()).toEqual([...answered].sort());
    // 一部だけ答えたときは、まだの問題が先・答えた問題は最後
    const q = plan({ range: r, answered: new Set(["jodoshi-keri-03"]) });
    expect(keysOf(q.items).at(-1)).toBe("jodoshi-keri-03");
    expect(keysOf(q.items)[0]).not.toBe("jodoshi-keri-03");
  });

  it("教材の範囲：答えた鍵は記録の無い鍵より後ろ・期日にも入れない。進みも済みと数える", () => {
    const rows = [
      row("t1:s2-t1", "auto", KERI_EI, "s2", [0, 2], { parts: [{ form: "けり", key: KERI_EI }] }),
      row("t1:s3-t1", "auto", KERI_PAST, "s3", [0, 2], { parts: [{ form: "けり", key: KERI_PAST }] }),
    ];
    const first = planTextScope({ rows, snapshot: snap(), seed: "x", size: 2 });
    expect(first.map((x) => x.key)).toEqual([KERI_EI, KERI_PAST]);
    const p = planTextScope({ rows, snapshot: snap(), seed: "x", size: 2, answered: new Set([KERI_EI]) });
    expect(p.map((x) => x.key)).toEqual([KERI_PAST, KERI_EI]);
    // 期日の来た鍵でも、答えたものは先頭に来ない
    const due = snap([{ qid: KERI_EI }], [{ qid: KERI_EI, box: 1, nextReview: PAST, lastReview: YESTERDAY }]);
    expect(planTextScope({ rows, snapshot: due, seed: "x", size: 2 })[0].key).toBe(KERI_EI);
    expect(planTextScope({ rows, snapshot: due, seed: "x", size: 2, answered: new Set([KERI_EI]) })[0].key).toBe(KERI_PAST);
    expect(textScopeProgress(rows, snap(), new Set([KERI_EI]))).toEqual({ left: 1, total: 2 });
    expect(textScopeProgress(rows, snap())).toEqual({ left: 2, total: 2 });
  });

  // 6回目の確認 ②：組み合わせのカードの2語目以降に答えた鍵があるときも、新しい問題に入れず、足りないときだけ回の最後
  it("教材の範囲：答えた鍵を1語でも含む行（組み合わせのカード）は、ほかの行を全部使ってから回の最後に", () => {
    const combo = row("t1:m4", "manual", KI, "s4", [0, 2], {
      parts: [
        { form: "き", key: KI },
        { form: "けり", key: KERI_PAST },
      ],
    });
    const rows = [
      row("t1:s2-t1", "auto", KERI_EI, "s2", [0, 2], { parts: [{ form: "けり", key: KERI_EI }] }),
      row("t1:s3-t1", "auto", KERI_PAST, "s3", [0, 2], { parts: [{ form: "けり", key: KERI_PAST }] }),
      combo,
      row("t1:s5-t1", "auto", KI, "s5", [0, 2], { parts: [{ form: "き", key: KI }] }),
    ];
    const ids = (xs: TodayItem[]) => xs.map((x) => (x.kind === "aux" ? x.rowId : undefined));
    // 答えていなければ、組み合わせのカードも き の行として使う（今までどおり）
    const before = planTextScope({ rows, snapshot: snap(), seed: "x", size: 8 });
    expect(ids(before)).toContain("t1:m4");
    // けり（過去）を答えた：けり（過去）の行と、2語目にけり（過去）がある組み合わせのカードは回の最後
    const answered = new Set([KERI_PAST]);
    const short = planTextScope({ rows, snapshot: snap(), seed: "x", size: 2, answered });
    expect(ids(short).sort()).toEqual(["t1:s2-t1", "t1:s5-t1"]);
    const all = planTextScope({ rows, snapshot: snap(), seed: "x", size: 8, answered });
    expect(ids(all).slice(0, 2).sort()).toEqual(["t1:s2-t1", "t1:s5-t1"]);
    expect(ids(all).slice(2).sort()).toEqual(["t1:m4", "t1:s3-t1"]);
    // 1語目の鍵を答えたときも、ほかの鍵の2巡目の行より後ろ（足りないときだけ）
    const many = [
      row("t1:s2-t1", "auto", KERI_EI, "s2", [0, 2], { parts: [{ form: "けり", key: KERI_EI }] }),
      ...["s3", "s5", "s6"].map((sid) => row(`t1:${sid}-t1`, "auto", KERI_PAST, sid, [0, 2], { parts: [{ form: "けり", key: KERI_PAST }] })),
    ];
    const p = planTextScope({ rows: many, snapshot: snap(), seed: "x", size: 4, answered: new Set([KERI_EI]) });
    expect(p.map((x) => x.key)).toEqual([KERI_PAST, KERI_PAST, KERI_PAST, KERI_EI]);
    // answered を渡さない・空なら今までと同じ結果
    expect(planTextScope({ rows, snapshot: snap(), seed: "x", size: 8, answered: new Set() })).toEqual(before);
  });
});

describe("取得の層（loadTodayGrammarPlan・buildDojoRangeSession。7節 F2・F3、4.3）", () => {
  const store = new Map<string, string>();
  function stubStorage() {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  }
  afterEach(() => {
    vi.unstubAllGlobals();
    dataMock.loadSnapshot.mockReset();
  });

  it("学習の記録が読めなくても、記録なしとして問題を出す（例外にしない。F2）", async () => {
    dataMock.loadSnapshot.mockRejectedValue(new Error("offline"));
    const p = await loadTodayGrammarPlan({ fresh: true });
    expect(p.items).toHaveLength(8);
    expect(p.items.every((x) => x.topicId === "doushi-katsuyo")).toBe(true);
    expect(p.hasRecords).toBe(false);
    // 読めなかった中身は覚えない（次の呼び出しで取り直す）
    dataMock.loadSnapshot.mockResolvedValue(snap([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ qid: katsuyo(n) }))));
    const q = await loadTodayGrammarPlan();
    expect(q.current!.topicId).toBe("doushi-yodan");
  });

  it("range を渡さない今の呼び出し：最後に開いた単元でいまの単元を動かさない（F3）。出発点は使う", async () => {
    stubStorage();
    store.set(STORAGE_KEYS.dojoLastTopic, JSON.stringify({ topicId: "jodoshi-keri", level: 1, at: YESTERDAY }));
    dataMock.loadSnapshot.mockResolvedValue(snap());
    const p = await loadTodayGrammarPlan({ fresh: true });
    expect(p.current!.topicId).toBe("doushi-katsuyo");
    expect(p.reason).toBe("start");
    store.set(STORAGE_KEYS.dojoStartPoint, JSON.stringify({ stage: 1, topicId: "doushi-yodan", at: YESTERDAY }));
    const q = await loadTodayGrammarPlan({ fresh: true });
    expect(q.current!.topicId).toBe("doushi-yodan");
    expect(q.reason).toBe("startPoint");
  });

  it("範囲を変えても古い計画が返らない（入力だけを覚え、計画は毎回決める）", async () => {
    dataMock.loadSnapshot.mockResolvedValue(snap());
    const a = await loadTodayGrammarPlan({ fresh: true, range: units("doushi-yodan", "doushi-yodan") });
    const b = await loadTodayGrammarPlan();
    const c = await loadTodayGrammarPlan({ range: units("jodoshi-keri", "jodoshi-keri") });
    expect(a.items.every((x) => x.topicId === "doushi-yodan")).toBe(true);
    expect(b.items.every((x) => x.topicId === "doushi-katsuyo")).toBe(true);
    expect(c.items.every((x) => x.topicId === "jodoshi-keri")).toBe(true);
    // 入力は覚えている（学習の記録は1回しか取らない）
    expect(dataMock.loadSnapshot).toHaveBeenCalledTimes(1);
  });

  it("buildDojoRangeSession：単元の範囲は今の組み方（ドリルの段は計画のドリルの順）", async () => {
    dataMock.loadSnapshot.mockResolvedValue(snap());
    const { plan: p, session } = await buildDojoRangeSession(units("doushi-yodan", "doushi-yodan"), { fresh: true });
    expect(session.drills.map((d) => d.id)).toEqual(keysOf(p.items));
    expect(session.cards).toEqual([]);
  });

  // F2（画面確認 V4 3.9 の再現）：答えた直後に範囲を変えると、学習の記録はまだ答える前のもの（書き込みが返っていない）
  it("buildDojoRangeSession・loadTodayGrammarPlan に answered を渡すと、記録が古くても答えた問題が1問目に出ない", async () => {
    dataMock.loadSnapshot.mockResolvedValue(snap());
    const r = units("doushi-katsuyo", "doushi-katsuyo");
    const stale = await buildDojoRangeSession(r, { fresh: true });
    expect(stale.session.drills[0].id).toBe(katsuyo(1));
    const { plan: p, session } = await buildDojoRangeSession(r, { answered: new Set([katsuyo(1)]) });
    expect(session.drills[0].id).toBe(katsuyo(2));
    expect(session.drills.map((d) => d.id)).not.toContain(katsuyo(1));
    expect(p.current!.seen).toBe(1);
    const q = await loadTodayGrammarPlan({ range: r, answered: new Set([katsuyo(1)]) });
    expect(q.rangeLeft).toBe(9);
  });
});

describe("画面の文字列", () => {
  it("内部の言い方（明快・例文集・見本・手書き・自動・AI）を含まない", () => {
    const all = Object.values(TODAY_GRAMMAR_TEXT)
      .map((v) => (typeof v === "function" ? (v as (...a: unknown[]) => string)("〈x〉", 3, 2) : v))
      .join("\n");
    expect(all).not.toMatch(/明快|例文集|見本|手書き|自動|AI/);
  });
});
