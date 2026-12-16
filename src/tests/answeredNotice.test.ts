// 1問に答えた知らせ（DrillSession・AuxCardSession の onAnswered。2026-12-14 F2 の追加の直し）。
// 文法道場の問題の画面（GrammarToday.tsx）が、書き込みの返事を待たずに次の回へ「この画面で答えた問題」を渡すのに使う。
//
// このリポジトリのテストは node の環境で、DOM も描画の道具も入っていない（新しい依存は足さない）。
// そこで React のフック（useState・useRef・useMemo・useEffect）だけを小さな作り物に差し替え、部品の関数を直接呼んで
// 要素の木を作り、選択肢のボタンの onClick と答え合わせの onNext を押す。子の部品（ChatFeedback など）は描かない。
// 描き直し（状態が変わったら関数を呼び直す）と、依存が変わったときの useEffect は作り物の中で行う。
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { GrammarDrill } from "@/lib/kobun/types";
import type { AuxCardQuestion } from "@/lib/kobun/auxCard";
import { auxKeyInfo } from "@/lib/kobun/auxKeys";

// ---- フックの作り物 ----
const H = vi.hoisted(() => {
  const st = { slots: [] as unknown[], cursor: 0, effects: [] as (() => void)[], dirty: false };
  const changed = (prev: readonly unknown[] | undefined, deps: readonly unknown[] | undefined) =>
    !prev || !deps || prev.length !== deps.length || deps.some((d, k) => !Object.is(d, prev[k]));
  return {
    st,
    useState(init: unknown) {
      const i = st.cursor++;
      if (!(i in st.slots)) st.slots[i] = typeof init === "function" ? (init as () => unknown)() : init;
      const set = (v: unknown) => {
        const next = typeof v === "function" ? (v as (x: unknown) => unknown)(st.slots[i]) : v;
        if (!Object.is(next, st.slots[i])) {
          st.slots[i] = next;
          st.dirty = true;
        }
      };
      return [st.slots[i], set];
    },
    useRef(init: unknown) {
      const i = st.cursor++;
      if (!(i in st.slots)) st.slots[i] = { current: init };
      return st.slots[i];
    },
    useMemo(fn: () => unknown, deps?: readonly unknown[]) {
      const i = st.cursor++;
      const prev = st.slots[i] as { v: unknown; deps?: readonly unknown[] } | undefined;
      if (prev && !changed(prev.deps, deps)) return prev.v;
      const v = fn();
      st.slots[i] = { v, deps };
      return v;
    },
    useEffect(fn: () => unknown, deps?: readonly unknown[]) {
      const i = st.cursor++;
      const prev = st.slots[i] as { deps?: readonly unknown[]; cleanup?: unknown } | undefined;
      if (prev && !changed(prev.deps, deps)) return;
      st.effects.push(() => {
        if (typeof prev?.cleanup === "function") (prev.cleanup as () => void)();
        st.slots[i] = { deps, cleanup: fn() };
      });
    },
  };
});

vi.mock("react", async (orig) => {
  const R = await orig<typeof import("react")>();
  return { ...R, useState: H.useState, useRef: H.useRef, useMemo: H.useMemo, useEffect: H.useEffect, useCallback: (f: unknown) => f };
});

const M = vi.hoisted(() => ({
  record: vi.fn(),
  logEvent: vi.fn(),
  // 本物の recordDrillAnswer（word_stats と srs_state の2つの表へ書く。6回目の確認 ① のテストで使う）
  realRecord: null as null | ((id: string, ok: boolean) => Promise<void>),
  // 2つの表それぞれの書き込み（本物の recordDrillAnswer が呼ぶ）
  wordStats: vi.fn(),
  srs: vi.fn(),
}));
vi.mock("@/lib/kobun/dojoData", async (orig) => {
  const real = await orig<typeof import("@/lib/kobun/dojoData")>();
  M.realRecord = real.recordDrillAnswer;
  return { ...real, recordDrillAnswer: M.record };
});
vi.mock("@/lib/wordStats", async (orig) => ({
  ...(await orig<typeof import("@/lib/wordStats")>()),
  recordAnswer: M.wordStats,
}));
vi.mock("@/lib/srsEngine", async (orig) => ({
  ...(await orig<typeof import("@/lib/srsEngine")>()),
  updateSrsState: M.srs,
}));
vi.mock("@/lib/learningEvents", async (orig) => ({
  ...(await orig<typeof import("@/lib/learningEvents")>()),
  logEvent: M.logEvent,
  markQuestionShown: vi.fn(),
}));
vi.mock("@/lib/chatTeacher", () => ({ useChatTeacher: () => ["sei", () => {}] }));
vi.mock("@/lib/portraitTone", async (orig) => ({
  ...(await orig<typeof import("@/lib/portraitTone")>()),
  usePortraitTone: () => ["yuru", () => {}],
}));
vi.mock("@/lib/myStage", () => ({ readMyStage: () => ({ n: 0, rank: "無位", post: "" }) }));
vi.mock("@/lib/fetchJson", () => ({ fetchJsonAsset: () => new Promise(() => {}) }));

import { DrillSession, type DrillAnswered } from "@/components/grammar/DrillSession";
import { AuxCardSession, type AuxCardAnswered } from "@/components/grammar/AuxCardSession";
import { ChoiceList } from "@/components/quiz/ChoiceQuestion";
import { trackAnswered } from "@/pages/GrammarToday";

// ---- 描く・押す ----
type El = { type: unknown; props: Record<string, unknown> };

function mount<P>(C: (p: P) => unknown, props: P) {
  H.st.slots = [];
  let tree: unknown = null;
  const render = () => {
    for (let n = 0; n < 30; n++) {
      H.st.dirty = false;
      H.st.cursor = 0;
      H.st.effects = [];
      tree = C(props);
      for (const e of H.st.effects) e();
      if (!H.st.dirty) return;
    }
    throw new Error("描き直しが終わらない");
  };
  render();
  const all = (): El[] => {
    const out: El[] = [];
    const walk = (n: unknown) => {
      if (n == null || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(walk);
      const el = n as El;
      if (!el.props) return;
      out.push(el);
      // 選択肢の部品（状態を持たない）は中のボタンまで見る
      if (el.type === ChoiceList) return walk(ChoiceList(el.props as Parameters<typeof ChoiceList>[0]));
      walk(el.props.children);
    };
    walk(tree);
    return out;
  };
  return {
    /** 選択肢のボタン（両部品で disabled を持つボタンは選択肢だけ） */
    choices: () => all().filter((e) => e.type === "button" && "disabled" in e.props),
    /** 答え合わせの「次へ」（ChatFeedback の onNext） */
    next: () => all().find((e) => typeof e.props.onNext === "function"),
    act(f: () => void) {
      f();
      if (H.st.dirty) render();
    },
  };
}

const click = (e: El | undefined) => (e!.props.onClick as () => void)();

let clock = 1_000_000;
beforeEach(() => {
  clock = 1_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => clock);
  vi.stubGlobal("window", { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
  M.record.mockReset();
  M.record.mockResolvedValue(undefined);
  M.logEvent.mockReset();
  M.wordStats.mockReset();
  M.wordStats.mockResolvedValue(undefined);
  M.srs.mockReset();
  M.srs.mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const drill = (id: string): GrammarDrill => ({
  id,
  topicId: "doushi-katsuyo",
  kind: "imi" as GrammarDrill["kind"],
  prompt: "問い",
  choices: ["正", "誤1", "誤2"],
  answer: "正",
  explanation: "",
  sort: 10,
});
/** 選択肢の文（A〜D の札の次の span） */
const labelOf = (e: El) => ((e.props.children as El[])[1]?.props.children);
const pick = (m: ReturnType<typeof mount>, label: string) => m.choices().find((e) => labelOf(e) === label);

describe("DrillSession の onAnswered", () => {
  it("答えた時点で1回だけ呼ぶ（もう一度押しても・描き直しても増えない）。次の問題に答えると、その問題で1回", async () => {
    const onAnswered = vi.fn<[DrillAnswered], void>();
    const m = mount(DrillSession, { drills: [drill("d-01"), drill("d-02")], supportBank: [], onComplete: vi.fn(), onAnswered });
    expect(onAnswered).not.toHaveBeenCalled();
    const first = pick(m, "正");
    m.act(() => click(first));
    expect(onAnswered).toHaveBeenCalledTimes(1);
    expect(onAnswered.mock.calls[0][0].drillId).toBe("d-01");
    // 記録の書き込みと出来事の記録は今までどおり1回ずつ（呼んだのは同じ時点）
    expect(M.record).toHaveBeenCalledTimes(1);
    expect(M.record).toHaveBeenCalledWith("d-01", true);
    expect(M.logEvent).toHaveBeenCalledTimes(1);
    // 同じボタン（前の描画の手）と描き直したあとのボタンを押しても増えない
    m.act(() => click(first));
    m.act(() => click(pick(m, "誤1")));
    expect(m.choices().every((e) => e.props.disabled === true)).toBe(true);
    expect(onAnswered).toHaveBeenCalledTimes(1);
    await expect(onAnswered.mock.calls[0][0].saved).resolves.toBe(true);
    // 次の問題へ（押し間違いの待ち時間のあと）
    clock += 1000;
    m.act(() => (m.next()!.props.onNext as () => void)());
    expect(m.choices().every((e) => e.props.disabled === false)).toBe(true);
    m.act(() => click(pick(m, "正")));
    expect(onAnswered).toHaveBeenCalledTimes(2);
    expect(onAnswered.mock.calls[1][0].drillId).toBe("d-02");
  });

  it("保存に失敗すると saved が false になり、答えた印（trackAnswered）から外れる。onSaveFailed も今までどおり", async () => {
    M.record.mockRejectedValueOnce(new Error("offline"));
    const marks = new Map<string, number>();
    const done: Promise<void>[] = [];
    const onSaveFailed = vi.fn();
    const m = mount(DrillSession, {
      drills: [drill("d-01")],
      supportBank: [],
      onComplete: vi.fn(),
      onSaveFailed,
      onAnswered: (a: DrillAnswered) => void done.push(trackAnswered(marks, [a.drillId], a.saved)),
    });
    m.act(() => click(pick(m, "正")));
    // 答えた時点で「済み」に入る（書き込みの返事を待たない）
    expect([...marks.keys()]).toEqual(["d-01"]);
    await Promise.all(done);
    expect(marks.size).toBe(0);
    expect(onSaveFailed).toHaveBeenCalledWith(1);
  });

  it("onAnswered を渡さない今の呼び出し：答える・記録する・失敗を知らせるは今までどおり（例外にならない）", async () => {
    M.record.mockRejectedValueOnce(new Error("offline"));
    const onSaveFailed = vi.fn();
    const m = mount(DrillSession, { drills: [drill("d-01")], supportBank: [], onComplete: vi.fn(), onSaveFailed });
    expect(() => m.act(() => click(pick(m, "誤1")))).not.toThrow();
    expect(M.record).toHaveBeenCalledWith("d-01", false);
    expect(M.logEvent).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(onSaveFailed).toHaveBeenCalledWith(1));
  });
});

// ---- 助動詞の意味のカード ----
const KERI_PAST = "jm:keri-2";
const KERI_EI = "jm:keri-1";
function drillCard(id = "jodoshi-keri-01"): AuxCardQuestion {
  const info = auxKeyInfo(KERI_PAST)!;
  return {
    id,
    src: "drill",
    parts: [{ form: "けり", key: KERI_PAST }],
    prompt: "【けり】の意味は？",
    choices: [info.meaning, auxKeyInfo(KERI_EI)!.meaning, "完了", "存続"],
    answerIndex: 0,
    drill: { id, topicId: "jodoshi-keri", kind: "imi", prompt: "【けり】の意味は？", choices: [], answer: info.meaning, explanation: "" },
    topicId: "jodoshi-keri",
  };
}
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
const cardProps = (questions: AuxCardQuestion[], extra: Record<string, unknown> = {}) => ({
  questions,
  route: "today" as const,
  boxes: {},
  srs: {},
  onComplete: vi.fn(),
  ...extra,
});

describe("AuxCardSession の onAnswered", () => {
  it("答えた時点で1回だけ、書いた鍵（組み合わせは全部の語）と保存の成否を渡す。同じ回の同じ鍵の2回目は鍵なし", async () => {
    const onAnswered = vi.fn<[AuxCardAnswered], void>();
    const m = mount(AuxCardSession, cardProps([comboCard(), drillCard()], { onAnswered }));
    m.act(() => click(m.choices()[0]));
    m.act(() => click(m.choices()[1]));
    expect(onAnswered).toHaveBeenCalledTimes(1);
    const a = onAnswered.mock.calls[0][0];
    expect(a.questionId).toBe("t1:m3");
    expect([...a.keys].sort()).toEqual([KERI_PAST, "jm:mu-1"].sort());
    await expect(a.saved).resolves.toBe(true);
    expect(M.record).toHaveBeenCalledTimes(2);
    // 2問目：けり（過去）はこの回で答え済み＝書かない（8節 J3）。知らせは来るが鍵は空
    clock += 1000;
    m.act(() => (m.next()!.props.onNext as () => void)());
    m.act(() => click(m.choices()[0]));
    expect(onAnswered).toHaveBeenCalledTimes(2);
    expect(onAnswered.mock.calls[1][0]).toMatchObject({ questionId: "jodoshi-keri-01", keys: [] });
    await expect(onAnswered.mock.calls[1][0].saved).resolves.toBe(true);
    expect(M.record).toHaveBeenCalledTimes(2);
  });

  it("保存に失敗すると saved が false になり、その鍵が答えた印から外れる。onSaveFailed の鍵も今までどおり", async () => {
    M.record.mockRejectedValueOnce(new Error("offline"));
    const marks = new Map<string, number>();
    const done: Promise<void>[] = [];
    const onSaveFailed = vi.fn();
    const m = mount(
      AuxCardSession,
      cardProps([drillCard()], {
        onSaveFailed,
        onAnswered: (a: AuxCardAnswered) => void done.push(trackAnswered(marks, a.keys, a.saved)),
      }),
    );
    m.act(() => click(m.choices()[0]));
    expect([...marks.keys()]).toEqual([KERI_PAST]);
    await Promise.all(done);
    expect(marks.size).toBe(0);
    expect(onSaveFailed).toHaveBeenCalledWith(1, [KERI_PAST]);
  });

  it("onAnswered を渡さない呼び出しは今までどおり（記録・出来事の記録は1回ずつ）", () => {
    const m = mount(AuxCardSession, cardProps([drillCard()]));
    expect(() => m.act(() => click(m.choices()[0]))).not.toThrow();
    expect(M.record).toHaveBeenCalledTimes(1);
    expect(M.record).toHaveBeenCalledWith(KERI_PAST, true);
    expect(M.logEvent).toHaveBeenCalledTimes(1);
  });
});

describe("答えた印（trackAnswered）", () => {
  it("知らせでその場で足し、保存に失敗したら外す。同じ qid を別にまた答えて保存できたなら残す", async () => {
    const marks = new Map<string, number>();
    let fail!: (ok: boolean) => void;
    const first = trackAnswered(marks, ["a", "b"], new Promise<boolean>((r) => (fail = r)));
    expect([...marks.keys()].sort()).toEqual(["a", "b"]);
    await trackAnswered(marks, ["a"], Promise.resolve(true));
    fail(false);
    await first;
    expect([...marks.keys()]).toEqual(["a"]);
    await trackAnswered(marks, [], Promise.resolve(false));
    expect([...marks.keys()]).toEqual(["a"]);
  });
});

// 6回目の確認 ①：saved は word_stats と srs_state の両方を書けたときだけ true（どちらかが失敗したら false）。
// 本物の recordDrillAnswer を通し、2つの表の書き込みを1つずつ失敗させる
describe("saved は2つの表の両方が書けたときだけ true（6回目の確認 ①）", () => {
  const cases: { name: string; ws: boolean; srs: boolean; saved: boolean }[] = [
    { name: "両方成功", ws: true, srs: true, saved: true },
    { name: "word_stats だけ失敗", ws: false, srs: true, saved: false },
    { name: "srs_state だけ失敗", ws: true, srs: false, saved: false },
    { name: "両方失敗", ws: false, srs: false, saved: false },
  ];
  const setTables = (ws: boolean, srs: boolean) => {
    M.record.mockImplementation((id: string, ok: boolean) => M.realRecord!(id, ok));
    if (!ws) M.wordStats.mockRejectedValue(new Error("word_stats 500"));
    if (!srs) M.srs.mockRejectedValue(new Error("srs_state 500"));
  };

  for (const c of cases) {
    it(`DrillSession：${c.name} → saved ${c.saved}（onSaveFailed・「保存できませんでした」と同じ）`, async () => {
      setTables(c.ws, c.srs);
      const onAnswered = vi.fn<[DrillAnswered], void>();
      const onSaveFailed = vi.fn();
      const marks = new Map<string, number>();
      const m = mount(DrillSession, {
        drills: [drill("d-01")],
        supportBank: [],
        onComplete: vi.fn(),
        onSaveFailed,
        onAnswered: (a: DrillAnswered) => {
          onAnswered(a);
          void trackAnswered(marks, [a.drillId], a.saved);
        },
      });
      m.act(() => click(pick(m, "正")));
      expect(M.wordStats).toHaveBeenCalledWith("d-01", true);
      expect(M.srs).toHaveBeenCalledWith("d-01", true);
      await expect(onAnswered.mock.calls[0][0].saved).resolves.toBe(c.saved);
      await vi.waitFor(() => expect(onSaveFailed).toHaveBeenCalledTimes(c.saved ? 0 : 1));
      expect(marks.has("d-01")).toBe(c.saved);
    });

    it(`AuxCardSession：${c.name} → saved ${c.saved}`, async () => {
      setTables(c.ws, c.srs);
      const onAnswered = vi.fn<[AuxCardAnswered], void>();
      const onSaveFailed = vi.fn();
      const m = mount(AuxCardSession, cardProps([comboCard()], { onAnswered, onSaveFailed }));
      m.act(() => click(m.choices()[0]));
      // 組み合わせの問題は2つの鍵 × 2つの表
      expect(M.wordStats).toHaveBeenCalledTimes(2);
      expect(M.srs).toHaveBeenCalledTimes(2);
      await expect(onAnswered.mock.calls[0][0].saved).resolves.toBe(c.saved);
      await vi.waitFor(() => expect(onSaveFailed).toHaveBeenCalledTimes(c.saved ? 0 : 1));
    });
  }

  it("2つの鍵のうち1つの鍵の srs_state だけ失敗しても false", async () => {
    M.record.mockImplementation((id: string, ok: boolean) => M.realRecord!(id, ok));
    M.srs.mockImplementation(async (qid: string) => {
      if (qid === "jm:mu-1") throw new Error("srs_state 500");
    });
    const onAnswered = vi.fn<[AuxCardAnswered], void>();
    const m = mount(AuxCardSession, cardProps([comboCard()], { onAnswered }));
    m.act(() => click(m.choices()[0]));
    await expect(onAnswered.mock.calls[0][0].saved).resolves.toBe(false);
  });
});
