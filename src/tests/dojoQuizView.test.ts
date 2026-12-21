// 文法道場の問題の画面（入口 /read/grammar）と範囲のシートの決め方（2026-12-14。入口の改訂 S2 の X2。
// 設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S2_sugu-mondai-sekkei.md 3.3〜3.9）。
// 画面から切り出した純関数だけを確かめる：入ってきた範囲・範囲のボタンの字・上の帯の「いま」・期日の数の札・
// 結果画面のボタンの組み・範囲を選んだあとの動き・シートの幅と区切り。
import { describe, it, expect } from "vitest";
import {
  incomingRange,
  pickDecision,
  quizHeaderStatus,
  rangeButtonLabel,
  rangeFinished,
  resultActions,
  reviewBadgeCount,
} from "@/pages/GrammarToday";
import {
  customDojoRange,
  initialCustomEnds,
  initialSheetTab,
  initialSheetWidth,
  progressMark,
  sameDojoRange,
  sheetGroups,
  categoryOfTopic,
} from "@/components/grammar/DojoRangeSheet";
import { DOJO_RANGE_TOPICS, fieldBlocks, nextDojoRange, parseDojoRange, rangeWidthOf, type DojoRange } from "@/lib/kobun/dojoRange";
import { TODAY_GRAMMAR_TEXT as T, type TodayGrammarRangePlan } from "@/lib/kobun/todayGrammar";

const plan = (o: Partial<TodayGrammarRangePlan>): TodayGrammarRangePlan => ({
  items: [],
  parts: { review: 0, fresh: 0 },
  current: null,
  reason: "start",
  dueToday: 0,
  hasRecords: false,
  rangeLeft: 0,
  rangeTotal: 0,
  topics: [],
  progress: {},
  ...o,
});

const FIELDS = fieldBlocks(DOJO_RANGE_TOPICS, categoryOfTopic);
const YOGEN: DojoRange = { kind: "units", from: "doushi-katsuyo", to: "onbin" };

describe("incomingRange（入ってきた範囲）", () => {
  it("?text= は教材の範囲で、出せると分かるまで端末に書かない（tentative）", () => {
    expect(incomingRange("?text=b621d6ca53", null)).toEqual({ range: { kind: "text", textId: "b621d6ca53" }, tentative: true });
  });
  it("教材の ID の形でない ?text= は使わない", () => {
    expect(incomingRange("?text=..%2Fx", null)).toBeNull();
    expect(incomingRange("?text=", null)).toBeNull();
  });
  it("state.range は parseDojoRange を通った形だけ使う（すぐ端末に書く）", () => {
    expect(incomingRange("", { range: YOGEN })).toEqual({ range: YOGEN, tentative: false });
    expect(incomingRange("", { range: { kind: "units", from: "onbin", to: "doushi-katsuyo" } })).toBeNull();
    expect(incomingRange("", { range: { kind: "units", from: "vocab-kokon", to: "vocab-kokon" } })).toBeNull();
    expect(incomingRange("", { from: "quiz" })).toBeNull();
    expect(incomingRange("", null)).toBeNull();
  });
  it("?text= と state.range の両方があれば ?text= を先に使う", () => {
    expect(incomingRange("?text=abc", { range: YOGEN })?.range).toEqual({ kind: "text", textId: "abc" });
  });
});

describe("rangeButtonLabel（範囲のボタンの字）", () => {
  it("全部・1単元・はじめ〜おわり", () => {
    expect(rangeButtonLabel({ kind: "all" })).toBe("全部");
    expect(rangeButtonLabel({ kind: "units", from: "doushi-yodan", to: "doushi-yodan" })).toBe("四段活用");
    expect(rangeButtonLabel({ kind: "units", from: "doushi-yodan", to: "doushi-rahen" })).toBe("四段活用〜ラ行変格活用");
  });
  it("分野は分野名（計画が届く前と後で同じ字）", () => {
    expect(rangeButtonLabel(YOGEN)).toBe("用言");
    expect(rangeButtonLabel(YOGEN, { topics: DOJO_RANGE_TOPICS.filter((t) => t !== "onbin") })).toBe("用言");
    // 問題のある単元だけの区切り（最後の単元に問題が無い分野）で作った範囲も、計画が届けば分野名
    const shorter: DojoRange = { kind: "units", from: "doushi-katsuyo", to: "keiyoshi-gokan" };
    expect(rangeButtonLabel(shorter, { topics: DOJO_RANGE_TOPICS.filter((t) => t !== "onbin") })).toBe("用言");
  });
  it("教材は「教材：題名」、題名が分かるまでは「教材」", () => {
    expect(rangeButtonLabel({ kind: "text", textId: "abc" })).toBe(T.rangeTextLoading);
    expect(rangeButtonLabel({ kind: "text", textId: "abc" }, { textTitle: "門出" })).toBe("教材：門出");
  });
  it("単元名のかぎかっこを重ねない", () => {
    expect(rangeButtonLabel({ kind: "units", from: "jodoshi-keri", to: "jodoshi-keri" })).toBe("助動詞「けり」");
  });
});

describe("上の帯の「いま」と期日の数の札", () => {
  it("届く前・候補の無い範囲は出さない", () => {
    expect(quizHeaderStatus({ kind: "all" }, null)).toBeNull();
    expect(quizHeaderStatus(YOGEN, plan({ rangeTotal: 0, rangeLeft: 0 }))).toBeNull();
  });
  it("いまの単元と記録のある数/候補の数", () => {
    const p = plan({ rangeTotal: 40, rangeLeft: 30, current: { topicId: "doushi-yodan", title: "四段活用", seen: 3, total: 9 } });
    expect(quizHeaderStatus(YOGEN, p)).toEqual({ done: false, text: "いま　四段活用（9問中 3問済み）" });
    // 範囲が単元1つなら単元名を重ねない
    expect(quizHeaderStatus({ kind: "units", from: "doushi-yodan", to: "doushi-yodan" }, p)).toEqual({ done: false, text: "9問中 3問済み" });
  });
  it("範囲を終えたら「✓ ひととおり済み」", () => {
    const p = plan({ rangeTotal: 40, rangeLeft: 0, current: null });
    expect(rangeFinished(p)).toBe(true);
    expect(quizHeaderStatus(YOGEN, p)).toEqual({ done: true, text: "✓ ひととおり済み" });
  });
  it("教材の範囲は助動詞の意味の解いた数/鍵の数", () => {
    expect(quizHeaderStatus({ kind: "text", textId: "abc" }, plan({ rangeTotal: 5, rangeLeft: 3 }))).toEqual({ done: false, text: "いま　助動詞の意味（5問中 2問済み）" });
  });
  it("札は期日の数が1以上のときだけ（範囲を問わない dueToday）", () => {
    expect(reviewBadgeCount(null)).toBeNull();
    expect(reviewBadgeCount(plan({ dueToday: 0 }))).toBeNull();
    expect(reviewBadgeCount(plan({ dueToday: 12 }))).toBe(12);
    expect(T.reviewBadge(12)).toBe("復習 12");
  });
});

describe("結果画面のボタンの組み", () => {
  const ids = (o: Parameters<typeof resultActions>[0]) => resultActions(o).map((a) => (a.main ? `*${a.id}` : a.id));
  it("まだの問題がある：主はつづける", () => {
    expect(ids({ finished: false, hasNext: true, reviewLeft: 3 })).toEqual(["*continue", "change", "review", "list", "home"]);
  });
  it("範囲を終えて次の範囲がある：主は次の範囲へ、次に同じ範囲をもう一度", () => {
    expect(ids({ finished: true, hasNext: true, reviewLeft: 0 })).toEqual(["*next", "again", "change", "list", "home"]);
  });
  it("全部・教材・最後の範囲を終えた：主はつづける", () => {
    expect(ids({ finished: true, hasNext: false, reviewLeft: null })).toEqual(["*continue", "change", "list", "home"]);
  });
  it("文言（下書き）", () => {
    expect(T.continueRound(8)).toBe("つづける ▶（次の8問）");
    expect(T.nextRange("助動詞")).toBe("次の範囲へ（助動詞）▶");
    expect(T.reviewOnlyResult(4)).toBe("🔁 復習だけ（4問）▶");
  });
  it("次の範囲の字（分野の次は分野、1単元の次は次の単元）", () => {
    const next = nextDojoRange(YOGEN, DOJO_RANGE_TOPICS, FIELDS)!;
    expect(rangeButtonLabel(next)).toBe("助動詞");
    const nextUnit = nextDojoRange({ kind: "units", from: "doushi-yodan", to: "doushi-yodan" }, DOJO_RANGE_TOPICS, FIELDS)!;
    expect(rangeButtonLabel(nextUnit)).toBe("上一段活用");
  });
});

describe("範囲を選んだあとの動き", () => {
  it("違う範囲は組み直す（確かめを出さない）", () => {
    expect(pickDecision({ kind: "all" }, YOGEN, "drill")).toBe("switch");
    expect(pickDecision(YOGEN, { kind: "text", textId: "abc" }, "card")).toBe("switch");
  });
  it("同じ範囲：問題の途中はそのまま、結果・空・失敗の画面は新しい回", () => {
    expect(pickDecision(YOGEN, { ...YOGEN }, "drill")).toBe("keep");
    expect(pickDecision(YOGEN, { ...YOGEN }, "loading")).toBe("keep");
    expect(pickDecision(YOGEN, { ...YOGEN }, "done")).toBe("rebuild");
    expect(pickDecision({ kind: "all" }, { kind: "all" }, "empty")).toBe("rebuild");
  });
  it("sameDojoRange", () => {
    expect(sameDojoRange({ kind: "text", textId: "a" }, { kind: "text", textId: "a" })).toBe(true);
    expect(sameDojoRange({ kind: "text", textId: "a" }, { kind: "text", textId: "b" })).toBe(false);
    expect(sameDojoRange({ kind: "all" }, YOGEN)).toBe(false);
  });
});

describe("範囲のシート", () => {
  it("開いたときのタブと幅（単語の initialWidth と同じ考え方）", () => {
    expect(initialSheetTab({ kind: "all" })).toBe("units");
    expect(initialSheetTab({ kind: "text", textId: "a" })).toBe("text");
    expect(initialSheetTab({ kind: "all" }, "text")).toBe("text");
    // 全部のときも単元の一覧を最初から開く（2026-12-15 先生の指示）
    expect(initialSheetWidth({ kind: "all" }, FIELDS)).toBe("unit");
    expect(initialSheetWidth(YOGEN, FIELDS)).toBe("field");
    expect(initialSheetWidth({ kind: "units", from: "doushi-yodan", to: "doushi-yodan" }, FIELDS)).toBe("unit");
    expect(initialSheetWidth({ kind: "units", from: "doushi-yodan", to: "doushi-rahen" }, FIELDS)).toBe("unit");
    expect(initialSheetWidth({ kind: "text", textId: "a" }, FIELDS)).toBe("unit");
  });

  it("分野の区切り：5分野を並び順で、印は単元の数（全部済みなら ✓）、今の範囲に印", () => {
    const [g] = sheetGroups("field", DOJO_RANGE_TOPICS, YOGEN);
    expect(g.heading).toBeUndefined();
    expect(g.blocks.map((b) => b.label)).toEqual(["用言", "助動詞", "助詞", "敬語", "識別"]);
    // 助動詞は 2026-12-21 に「き」（jodoshi-ki）を足して 17
    expect(g.blocks.map((b) => b.mark)).toEqual(["12", "17", "5", "4", "7"]);
    expect(g.blocks.map((b) => b.current)).toEqual([true, false, false, false, false]);
    // 区切りの範囲は端末に書ける形で、幅は分野
    for (const b of g.blocks) {
      expect(parseDojoRange(b.range)).toEqual(b.range);
      expect(rangeWidthOf(b.range, FIELDS)).toBe("field");
    }
    const keigo = ["keigo", "keigo-sonkei", "keigo-kenjou", "keigo-teinei"];
    const progress = Object.fromEntries(keigo.map((t) => [t, { seen: 3, total: 3 }]));
    const [g2] = sheetGroups("field", DOJO_RANGE_TOPICS, YOGEN, { progress });
    expect(g2.blocks.find((b) => b.label === "敬語")!.mark).toBe("✓");
    expect(g2.blocks.find((b) => b.label === "用言")!.mark).toBe("12");
  });

  it("1単元の区切り：分野の見出しの下に単元、印は ✓／n/m／なし", () => {
    const progress = { "doushi-katsuyo": { seen: 5, total: 5 }, "doushi-yodan": { seen: 3, total: 9 }, "doushi-kami-ichidan": { seen: 0, total: 6 } };
    const groups = sheetGroups("unit", DOJO_RANGE_TOPICS, { kind: "units", from: "doushi-yodan", to: "doushi-yodan" }, { progress });
    expect(groups.map((g) => g.heading)).toEqual(["用言", "助動詞", "助詞", "敬語", "識別"]);
    expect(groups.reduce((n, g) => n + g.blocks.length, 0)).toBe(DOJO_RANGE_TOPICS.length);
    const yogen = groups[0].blocks;
    expect(yogen.slice(0, 3).map((b) => [b.label, b.mark, b.current])).toEqual([
      ["動詞の活用", "✓", false],
      ["四段活用", "3/9", true],
      ["上一段活用", "", false],
    ]);
    for (const b of yogen) expect(rangeWidthOf(b.range, FIELDS)).toBe("unit");
  });

  it("分野の分からない単元は最後に見出し無しで並べる。全部は区切りなし", () => {
    const topics = ["a", "b", "c"];
    const cat = (id: string) => (id === "c" ? undefined : "X");
    const groups = sheetGroups("unit", topics, { kind: "all" }, { categoryOf: cat, titleOf: (id) => id.toUpperCase() });
    expect(groups).toEqual([
      { heading: "X", blocks: [expect.objectContaining({ label: "A" }), expect.objectContaining({ label: "B" })] },
      { blocks: [expect.objectContaining({ label: "C" })] },
    ]);
    expect(sheetGroups("all", DOJO_RANGE_TOPICS, { kind: "all" })).toEqual([]);
  });

  it("progressMark", () => {
    expect(progressMark(undefined)).toBe("");
    expect(progressMark({ seen: 0, total: 0 })).toBe("");
    expect(progressMark({ seen: 0, total: 4 })).toBe("");
    expect(progressMark({ seen: 2, total: 4 })).toBe("2/4");
    expect(progressMark({ seen: 4, total: 4 })).toBe("✓");
  });

  it("ここからここまで：後ろの単元をはじめに選んだら入れ替える。知らない単元は null", () => {
    expect(customDojoRange("doushi-yodan", "jodoshi-keri", DOJO_RANGE_TOPICS)).toEqual({ kind: "units", from: "doushi-yodan", to: "jodoshi-keri" });
    expect(customDojoRange("jodoshi-keri", "doushi-yodan", DOJO_RANGE_TOPICS)).toEqual({ kind: "units", from: "doushi-yodan", to: "jodoshi-keri" });
    expect(customDojoRange("vocab-kokon", "doushi-yodan", DOJO_RANGE_TOPICS)).toBeNull();
    expect(initialCustomEnds(YOGEN, DOJO_RANGE_TOPICS)).toEqual({ from: "doushi-katsuyo", to: "onbin" });
    expect(initialCustomEnds({ kind: "all" }, DOJO_RANGE_TOPICS)).toEqual({ from: DOJO_RANGE_TOPICS[0], to: DOJO_RANGE_TOPICS[DOJO_RANGE_TOPICS.length - 1] });
  });
});
