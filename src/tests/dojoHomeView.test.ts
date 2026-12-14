import { describe, it, expect } from "vitest";
import {
  DOJO_HOME_TEXT,
  dojoHomeState,
  dojoHomeView,
  dojoListQuizLine,
  dojoListRecheck,
  dojoListRows,
  groupTextScopes,
  quizReturnMode,
  recordedQidsOf,
  recordedTopicsOf,
  type DojoHomeInput,
} from "@/lib/kobun/dojoHomeView";
import type { TodayGrammarPlan } from "@/lib/kobun/todayGrammar";
import type { DojoFieldBlock } from "@/lib/kobun/dojoRange";

// 文法道場ホームの主カード（W5。設計 S1_sekkei.md 1.4・1.8）。状態ごとの出力を固定する。

const NOW = new Date(2026, 11, 14, 10, 0, 0); // 端末の日付 2026-12-14
const TITLES: Record<string, string> = {
  "doushi-katsuyo": "動詞の活用",
  "doushi-yodan": "四段活用",
  "jodoshi-keri": "助動詞「けり」",
};

function plan(p: Partial<TodayGrammarPlan> = {}): TodayGrammarPlan {
  return {
    items: Array.from({ length: 8 }, (_, i) => ({ kind: "drill" as const, key: `d${i}`, topicId: "doushi-katsuyo", order: i })),
    parts: { review: 0, fresh: 8 },
    current: { topicId: "doushi-katsuyo", title: "動詞の活用", seen: 0, total: 30 },
    reason: "start",
    dueToday: 0,
    hasRecords: false,
    ...p,
  };
}

function input(p: Partial<DojoHomeInput> = {}): DojoHomeInput {
  return { plan: null, startPoint: null, lastTopic: null, todayDone: null, progress: {}, topicTitles: TITLES, now: NOW, ...p };
}

const keri = { topicId: "jodoshi-keri", title: "助動詞「けり」", seen: 3, total: 9 };

describe("状態 (a) 初めて", () => {
  it("記録なし・出発点なし：最初の単元からすぐ始まる。いまの行は出さず、学び始めは小さな行の1番目", () => {
    const v = dojoHomeView(input({ plan: plan() }));
    expect(v).toEqual({
      state: "a",
      title: "今日の文法",
      sub: "はじめは「動詞の活用」から",
      countLine: { n: 8, unit: "問・3分くらい" },
      currentLine: null,
      button: { label: "はじめる ▶", strong: true },
      rows: ["manabi", "text"],
      reviewCount: 0,
      reviewStrong: false,
      recheck: false,
      guide: ["まずは「動詞の活用」から。", "1問ずつ答えて、説明を読もう。"],
    });
  });

  it("計画が null（届く前・読めない）でも同じ形。数は8、単元名は索引から", () => {
    const v = dojoHomeView(input());
    expect(v.state).toBe("a");
    expect(v.sub).toBe("はじめは「動詞の活用」から");
    expect(v.countLine).toEqual({ n: 8, unit: "問・3分くらい" });
    expect(v.button).toEqual({ label: "はじめる ▶", strong: true });
    expect(v.rows).toEqual(["manabi", "text"]);
  });

  it("復習の行は出さない（記録が無いのに「復習」を出さない）", () => {
    expect(dojoHomeView(input({ plan: plan() })).rows).not.toContain("review");
    expect(dojoHomeView(input()).rows).not.toContain("review");
  });
});

describe("状態 (b) 学び始めを済ませた", () => {
  it("出発点あり：出発点の単元と進み。判定の小さな行は消し、調べるの下に確かめ直す", () => {
    const v = dojoHomeView(input({ startPoint: "jodoshi-keri", plan: plan({ reason: "startPoint", current: { ...keri, seen: 0 } }) }));
    expect(v.state).toBe("b");
    expect(v.sub).toBe("出発点：助動詞「けり」から");
    expect(v.currentLine).toEqual({ label: "いま：助動詞「けり」", count: "0/9", ratio: 0 });
    expect(v.button).toEqual({ label: "はじめる ▶", strong: true });
    expect(v.rows).toEqual(["text"]);
    expect(v.recheck).toBe(true);
    expect(v.guide).toEqual(["出発点の助動詞「けり」から始めよう。"]);
  });

  it("出発点があり、ほかの単元の記録があっても、出発点の単元がまだなら (b)", () => {
    expect(dojoHomeState(input({ startPoint: "jodoshi-keri", plan: plan({ reason: "startPoint", hasRecords: true, current: { ...keri, seen: 0 } }) }))).toBe("b");
  });

  it("計画が null なら端末の出発点で決める。出発点の単元をクリアしていれば (a)", () => {
    const v = dojoHomeView(input({ startPoint: "jodoshi-keri" }));
    expect(v.state).toBe("b");
    expect(v.sub).toBe("出発点：助動詞「けり」から");
    expect(v.currentLine).toBeNull();
    const cleared = { "jodoshi-keri": { topicId: "jodoshi-keri", watched: false, drillTotal: 8, drillCorrect: 8, masteryPct: 100 } };
    expect(dojoHomeState(input({ startPoint: "jodoshi-keri", progress: cleared }))).toBe("a");
  });

  it("出発点なし：(b) にならない", () => {
    expect(dojoHomeState(input({ plan: plan() }))).toBe("a");
  });
});

describe("状態 (c) 続きがある", () => {
  it("いまの単元に解いた問題とまだの問題がある：つづける ▶ と n/m", () => {
    const v = dojoHomeView(input({ plan: plan({ reason: "next", hasRecords: true, current: keri }) }));
    expect(v.state).toBe("c");
    expect(v.sub).toBe("つづき：助動詞「けり」");
    expect(v.currentLine).toEqual({ label: "いま：助動詞「けり」", count: "3/9", ratio: 3 / 9 });
    expect(v.button).toEqual({ label: "つづける ▶", strong: true });
    expect(v.rows).toEqual(["text"]);
    expect(v.guide).toEqual(["助動詞「けり」のつづきから。"]);
  });

  it("最後に開いた単元を選んだ（reason lastTopic）ときは、まだ解いていなくても (c)", () => {
    expect(dojoHomeState(input({ lastTopic: "jodoshi-keri", plan: plan({ reason: "lastTopic", current: { ...keri, seen: 0 } }) }))).toBe("c");
  });

  it("記録があり、前の単元を解き終えて次の単元へ進んだときも (c)", () => {
    const v = dojoHomeView(input({ plan: plan({ reason: "next", hasRecords: true, current: { topicId: "doushi-yodan", title: "四段活用", seen: 0, total: 20 } }) }));
    expect(v.state).toBe("c");
    expect(v.sub).toBe("つづき：四段活用");
    expect(v.guide).toEqual(["「四段活用」のつづきから。"]);
  });

  it("候補が尽きた（current が null）：単元名を出さず、内訳を出す", () => {
    const v = dojoHomeView(input({ plan: plan({ reason: "next", hasRecords: true, current: null }) }));
    expect(v.state).toBe("c");
    expect(v.sub).toBe("新しく 8問");
    expect(v.currentLine).toBeNull();
    expect(v.guide).toHaveLength(1);
  });

  it("計画が null で最後の単元があれば、その単元のつづき", () => {
    const v = dojoHomeView(input({ lastTopic: "doushi-yodan" }));
    expect(v.state).toBe("c");
    expect(v.sub).toBe("つづき：四段活用");
    expect(v.button.label).toBe("つづける ▶");
  });
});

describe("状態 (d) 復習の期日", () => {
  it("復習 N問 ＋ 新しく M問。「🔁 復習だけ」に今日の復習の数", () => {
    const v = dojoHomeView(input({ plan: plan({ reason: "next", hasRecords: true, current: keri, dueToday: 12, parts: { review: 2, fresh: 6 } }) }));
    expect(v.state).toBe("d");
    expect(v.sub).toBe("復習 2問 ＋ 新しく 6問");
    expect(v.button).toEqual({ label: "はじめる ▶", strong: true });
    expect(v.rows).toEqual(["review", "text"]);
    expect(v.reviewCount).toBe(12);
    expect(v.reviewStrong).toBe(false);
    expect(v.currentLine?.count).toBe("3/9");
    expect(v.guide).toEqual(["復習が12問あるよ。", "2問は今日の文法にまぜた。", "残りは「復習だけ」で。"]);
  });

  it("境目：期日が0なら (d) にならず復習の行も出ない。1なら (d)", () => {
    const base = { reason: "next" as const, hasRecords: true, current: keri };
    const v0 = dojoHomeView(input({ plan: plan({ ...base, dueToday: 0 }) }));
    expect(v0.state).toBe("c");
    expect(v0.rows).not.toContain("review");
    const v1 = dojoHomeView(input({ plan: plan({ ...base, dueToday: 1, parts: { review: 1, fresh: 7 } }) }));
    expect(v1.state).toBe("d");
    expect(v1.rows).toEqual(["review", "text"]);
    expect(v1.reviewCount).toBe(1);
    expect(v1.guide).toEqual(["復習が1問あるよ。", "全部、今日の文法にまぜた。"]);
  });

  it("出発点があっても、期日の復習があれば (d)", () => {
    expect(dojoHomeState(input({ startPoint: "jodoshi-keri", plan: plan({ reason: "startPoint", hasRecords: true, dueToday: 3, parts: { review: 2, fresh: 6 } }) }))).toBe("d");
  });
});

describe("状態 (e) 今日の分を終えた", () => {
  const done = { date: "2026-12-14", n: 8, promoted: 2 };

  it("今日の日付の印：✓ の形・もう1回 ▶ は白地・数の行は出さない", () => {
    const v = dojoHomeView(input({ todayDone: done, plan: plan({ reason: "next", hasRecords: true, current: keri }) }));
    expect(v.state).toBe("e");
    expect(v.title).toBe("今日の文法 ✓");
    expect(v.sub).toBe("今日は8問。2つの意味が一段上へ");
    expect(v.countLine).toBeNull();
    expect(v.currentLine?.count).toBe("3/9"); // いまの棒は進んだ数で出す
    expect(v.button).toEqual({ label: "もう1回 ▶", strong: false });
    expect(v.rows).toEqual(["text"]);
    expect(v.reviewStrong).toBe(false);
    expect(v.guide).toEqual(["今日はここまでで十分。", "もう少しやるなら、もう1回。"]);
  });

  it("復習が残っていれば「🔁 復習だけ」を主の色にする", () => {
    const v = dojoHomeView(input({ todayDone: done, plan: plan({ reason: "next", hasRecords: true, dueToday: 5, parts: { review: 2, fresh: 6 } }) }));
    expect(v.state).toBe("e");
    expect(v.rows).toEqual(["review", "text"]);
    expect(v.reviewStrong).toBe(true);
    expect(v.button.strong).toBe(false);
  });

  it("一段上がった意味が0なら「0つの意味」と出さない", () => {
    expect(dojoHomeView(input({ todayDone: { date: "2026-12-14", n: 8, promoted: 0 } })).sub).toBe("今日は8問");
  });

  it("境目：印の日付が昨日なら (e) にならない", () => {
    const yesterday = { date: "2026-12-13", n: 8, promoted: 2 };
    expect(dojoHomeState(input({ todayDone: yesterday, plan: plan() }))).toBe("a");
    expect(dojoHomeState(input({ todayDone: yesterday, plan: plan({ reason: "next", hasRecords: true, current: keri }) }))).toBe("c");
  });

  it("計画が null でも、今日の印があれば (e)", () => {
    const v = dojoHomeView(input({ todayDone: done }));
    expect(v.state).toBe("e");
    expect(v.button.label).toBe("もう1回 ▶");
  });
});

describe("どの状態でも", () => {
  const cases: DojoHomeInput[] = [
    input(),
    input({ plan: plan() }),
    input({ startPoint: "jodoshi-keri", plan: plan({ reason: "startPoint", current: { ...keri, seen: 0 } }) }),
    input({ plan: plan({ reason: "next", hasRecords: true, current: keri }) }),
    input({ plan: plan({ reason: "next", hasRecords: true, current: keri, dueToday: 12, parts: { review: 2, fresh: 6 } }) }),
    input({ todayDone: { date: "2026-12-14", n: 8, promoted: 2 }, plan: plan({ hasRecords: true, dueToday: 4 }) }),
  ];

  it("題・主ボタン・教材で絞るの行が必ずある。主の色は主ボタンか、(e) の復習の行のどちらか1つ", () => {
    for (const c of cases) {
      const v = dojoHomeView(c);
      expect(v.title.startsWith("今日の文法")).toBe(true);
      expect(v.button.label.endsWith("▶")).toBe(true);
      expect(v.rows).toContain("text");
      expect(Number(v.button.strong) + Number(v.reviewStrong)).toBeLessThanOrEqual(1);
    }
  });

  it("学び始めの入口はどこか1か所（a は小さな行、ほかは調べるの下）", () => {
    for (const c of cases) {
      const v = dojoHomeView(c);
      expect(Number(v.rows.includes("manabi")) + Number(v.recheck)).toBe(1);
    }
  });

  it("画面の文字列に内部の言い方・作り方の注が無い", () => {
    const strings: string[] = [];
    const walk = (v: unknown) => {
      if (typeof v === "string") strings.push(v);
      else if (typeof v === "function") strings.push(String((v as (...a: unknown[]) => string)("X", 1)));
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(DOJO_HOME_TEXT);
    for (const c of cases) walk(dojoHomeView(c));
    for (const s of strings) expect(s).not.toMatch(/明快|例文集|見本|手書き|自動|AI|下書き|未確認/);
  });
});

describe("単元の札の記録の有無", () => {
  it("答えた記録・箱のある qid だけ。単語の qid は単元にしない", () => {
    const qids = recordedQidsOf({
      stats: [
        { qid: "d1", correct: 1, incorrect: 0, lastSeen: null },
        { qid: "d2", correct: 0, incorrect: 0, lastSeen: null },
        { qid: "123", correct: 2, incorrect: 1, lastSeen: null },
      ],
      srs: [{ qid: "jm:keri-1", box: 1, nextReview: null, lastReview: null }],
    });
    expect([...qids].sort()).toEqual(["123", "d1", "jm:keri-1"]);
    const topics = recordedTopicsOf(qids, new Map([["d1", "doushi-katsuyo"], ["d2", "doushi-yodan"]]), (k) => (k === "jm:keri-1" ? "jodoshi-keri" : null));
    expect([...topics].sort()).toEqual(["doushi-katsuyo", "jodoshi-keri"]);
  });
});

// 2026-12-14 入口の改訂 S2（X3）：単元の一覧（/read/grammar/list。設計 3.2・3.10）
describe("単元の一覧：小さな行", () => {
  it("復習の行は今日の復習が1問以上のときだけ。教材で絞るはいつも", () => {
    expect(dojoListRows({ dueToday: 0, hasRecords: true })).toEqual(["text"]);
    expect(dojoListRows({ dueToday: 1, hasRecords: true })).toEqual(["review", "text"]);
    expect(dojoListRows({ dueToday: 12, hasRecords: true })).toEqual(["review", "text"]);
  });

  it("学び始めの行は、記録も出発点も無いときだけ（並びは 復習 → 教材 → 学び始め）", () => {
    expect(dojoListRows({ dueToday: 0, hasRecords: false })).toEqual(["text", "manabi"]);
    expect(dojoListRows({ dueToday: 0, hasRecords: false, startPoint: true })).toEqual(["text"]);
    expect(dojoListRows({ dueToday: 3, hasRecords: false })).toEqual(["review", "text", "manabi"]);
  });

  it("記録の有無が分からない（計画が届く前・読めない）ときは学び始めの行を出さない", () => {
    expect(dojoListRows({ dueToday: 0, hasRecords: null })).toEqual(["text"]);
  });

  it("学び始めの入口は、小さな行か「調べる」の確かめ直すのどちらか1か所（分からないうちは出発点があるときだけ確かめ直す）", () => {
    for (const hasRecords of [true, false, null] as const)
      for (const startPoint of [true, false]) {
        const rows = dojoListRows({ dueToday: 0, hasRecords, startPoint });
        const recheck = dojoListRecheck({ hasRecords, startPoint });
        expect(Number(rows.includes("manabi")) + Number(recheck)).toBeLessThanOrEqual(1);
        if (hasRecords !== null) expect(Number(rows.includes("manabi")) + Number(recheck)).toBe(1);
      }
    expect(dojoListRecheck({ hasRecords: null, startPoint: true })).toBe(true);
    expect(dojoListRecheck({ hasRecords: null })).toBe(false);
  });
});

describe("単元の一覧：主ボタン「▶ 問題を解く」の2行目", () => {
  const titleOf = (id: string) => TITLES[id];
  const fields: DojoFieldBlock[] = [
    { label: "用言", from: "doushi-katsuyo", to: "doushi-yodan" },
    { label: "助動詞", from: "jodoshi-keri", to: "jodoshi-keri" },
  ];
  const rp = (p: { seen: number; total: number; rangeLeft: number; rangeTotal: number }) => ({
    current: { topicId: "doushi-yodan", title: "四段活用", seen: p.seen, total: p.total },
    rangeLeft: p.rangeLeft,
    rangeTotal: p.rangeTotal,
  });

  it("全部：範囲の名前と、いまの単元・解いた数", () => {
    const l = dojoListQuizLine({ range: { kind: "all" }, plan: rp({ seen: 3, total: 9, rangeLeft: 40, rangeTotal: 60 }), titleOf, fieldLists: [fields] });
    expect(l).toEqual({ range: "範囲：全部", current: { label: "いま：四段活用", count: "3/9" }, done: false });
  });

  it("分野：どれかの区切りの候補と同じなら分野の名前（計画が届く前と後で名前が変わらない）。どれとも違えば「はじめ〜おわり」", () => {
    const range = { kind: "units" as const, from: "doushi-katsuyo", to: "doushi-yodan" };
    const before = dojoListQuizLine({ range, plan: null, titleOf, fieldLists: [fields] });
    expect(before).toEqual({ range: "範囲：用言", current: null, done: false });
    // 計画の区切り（問題のある単元で作る）が違っても、並び順の区切りと同じなら分野名のまま
    const planFields: DojoFieldBlock[] = [{ label: "用言", from: "doushi-yodan", to: "doushi-yodan" }];
    const after = dojoListQuizLine({ range, plan: rp({ seen: 0, total: 9, rangeLeft: 9, rangeTotal: 20 }), titleOf, fieldLists: [fields, planFields] });
    expect(after.range).toBe("範囲：用言");
    expect(dojoListQuizLine({ range, plan: null, titleOf, fieldLists: [planFields] }).range).toBe("範囲：動詞の活用〜四段活用");
  });

  it("1単元：計画が届く前でも単元名（かぎかっこを重ねない）", () => {
    const l = dojoListQuizLine({ range: { kind: "units", from: "jodoshi-keri", to: "jodoshi-keri" }, plan: null, titleOf, fieldLists: [fields] });
    expect(l.range).toBe("範囲：助動詞「けり」");
    expect(l.current).toBeNull();
  });

  it("範囲を全部終えた：✓ の印。範囲に問題が無いときは印を出さない", () => {
    const range = { kind: "units" as const, from: "doushi-katsuyo", to: "doushi-yodan" };
    expect(dojoListQuizLine({ range, plan: { current: null, rangeLeft: 0, rangeTotal: 20 }, titleOf, fieldLists: [fields] }).done).toBe(true);
    expect(dojoListQuizLine({ range, plan: { current: null, rangeLeft: 0, rangeTotal: 0 }, titleOf, fieldLists: [fields] }).done).toBe(false);
  });

  it("教材：題名が届いたら「教材「〇〇」」。いまの単元は出さない。題名が無いうちは名前を出さない（ID を出さない）", () => {
    const range = { kind: "text" as const, textId: "b621d6ca53" };
    const l = dojoListQuizLine({ range, plan: rp({ seen: 1, total: 9, rangeLeft: 5, rangeTotal: 12 }), titleOf, fieldLists: [fields], textTitle: "門出" });
    expect(l).toEqual({ range: "範囲：教材「門出」", current: null, done: false });
    expect(dojoListQuizLine({ range, plan: null, titleOf, fieldLists: [fields], textTitle: null }).range).toBeNull();
  });
});

describe("単元の一覧：「▶ 問題を解く」「← 問題へ」で履歴が積み重ならない", () => {
  it("問題の画面の「≡ 一覧」から来た（state.from = quiz）ときだけ1つ戻る。ほかは問題の画面へ進む", () => {
    expect(quizReturnMode({ from: "quiz" })).toBe("back");
    expect(quizReturnMode(null)).toBe("push");
    expect(quizReturnMode(undefined)).toBe("push");
    expect(quizReturnMode({})).toBe("push");
    expect(quizReturnMode({ from: "topic" })).toBe("push");
    expect(quizReturnMode("quiz")).toBe("push");
  });

  it("問題 → 一覧 → 問題 → 一覧 … を繰り返しても、履歴は「問題・一覧」の2つより増えない", () => {
    // 履歴を配列で写す（push は足す、back は1つ戻る）。一覧へは問題の画面から state つきで push（X2 の「≡ 一覧」）
    const stack: { path: string; state: unknown }[] = [{ path: "/read/grammar", state: null }];
    for (let i = 0; i < 5; i++) {
      stack.push({ path: "/read/grammar/list", state: { from: "quiz" } });
      if (quizReturnMode(stack[stack.length - 1].state) === "back") stack.pop();
      else stack.push({ path: "/read/grammar", state: null });
    }
    expect(stack).toEqual([{ path: "/read/grammar", state: null }]);
  });
});

describe("教材で絞るシートの並び", () => {
  const list = [
    { textId: "a1", title: "生い立ち", source: "竹取物語", count: 10 },
    { textId: "b1", title: "門出", source: "土佐日記", count: 5 },
    { textId: "a2", title: "火鼠の皮衣", source: "竹取物語", count: 7 },
    { textId: "c1", title: "題だけ", count: 3 },
  ];

  it("前に選んだ教材を先頭に別に出し、あとは作品ごと（並びは一覧のまま）", () => {
    const g = groupTextScopes(list, "a2");
    expect(g.last?.textId).toBe("a2");
    expect(g.groups.map((x) => [x.source, x.items.map((i) => i.textId)])).toEqual([
      ["竹取物語", ["a1"]],
      ["土佐日記", ["b1"]],
      [null, ["c1"]],
    ]);
  });

  // 2026-12-14 F2（画面確認 V4 の V-2）：前に選んだ教材を先頭に出しても、同じ作品のほかの教材は元の位置のまま
  it("前に選んだ教材の作品のまとまりは、その教材が元あった位置のまま（ほかの教材が後ろへ移らない）", () => {
    // 目録の先頭の教材を選んだとき（ちごのそらね＝目録の0番目、同じ作品のほかの教材は目録の後ろのほう）
    const manifestOrder = [
      { textId: "chigo", title: "ちごのそらね", source: "宇治拾遺物語", count: 4 },
      { textId: "man", title: "万葉の歌", count: 3 },
      { textId: "kojiki", title: "倭建命", source: "古事記", count: 2 },
      { textId: "ryoushi", title: "猟師、仏を射ること", source: "宇治拾遺物語", count: 2 },
      { textId: "ebusshi", title: "絵仏師良秀", source: "宇治拾遺物語", count: 2 },
    ];
    const before = groupTextScopes(manifestOrder, null);
    const after = groupTextScopes(manifestOrder, "chigo");
    const flat = (g: ReturnType<typeof groupTextScopes>) => g.groups.flatMap((x) => x.items.map((i) => i.textId));
    expect(flat(before)).toEqual(["chigo", "ryoushi", "ebusshi", "man", "kojiki"]);
    expect(after.last?.textId).toBe("chigo");
    expect(flat(after)).toEqual(["ryoushi", "ebusshi", "man", "kojiki"]);
    expect(after.groups.map((x) => x.source)).toEqual(["宇治拾遺物語", null, "古事記"]);
  });

  it("order を渡すと、前に選んだ教材を一覧の先頭へ移した並び（listTextScopes の形）でも、作品のまとまりは目録の順", () => {
    const order = ["a1", "b1", "a2", "c1"];
    // listTextScopes は前に選んだ教材（b1）を先頭へ移して返す
    const moved = [list[1], list[0], list[2], list[3]];
    const g = groupTextScopes(moved, "b1", order);
    expect(g.last?.textId).toBe("b1");
    expect(g.groups.map((x) => [x.source, x.items.map((i) => i.textId)])).toEqual([
      ["竹取物語", ["a1", "a2"]],
      [null, ["c1"]],
    ]);
    // 前に選んだ教材が無いときも目録の順（先頭へ移った b1 の土佐日記が竹取物語より前に来ない）
    expect(groupTextScopes(moved, null, order).groups.map((x) => x.source)).toEqual(["竹取物語", "土佐日記", null]);
    // order に無い教材は後ろに一覧の順で
    expect(groupTextScopes([...moved, { textId: "z9", title: "新", source: "新作", count: 1 }], null, ["a2"]).groups.map((x) => x.source)).toEqual([
      "竹取物語",
      "土佐日記",
      null,
      "新作",
    ]);
  });

  it("前に選んだ教材が無い・一覧に無いときは先頭に出さない。0件なら空", () => {
    expect(groupTextScopes(list, null).last).toBeNull();
    expect(groupTextScopes(list, "zzz").last).toBeNull();
    expect(groupTextScopes([], "a1")).toEqual({ last: null, groups: [] });
  });
});
