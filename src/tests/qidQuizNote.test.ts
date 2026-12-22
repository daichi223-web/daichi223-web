// 語を絞って始めた単語クイズの添え書き（src/lib/quiz/qidQuizNote.ts）。文はユーザー承認のもの。
import { describe, it, expect } from "vitest";
import { qidQuizNoteText } from "../lib/quiz/qidQuizNote";

describe("qidQuizNoteText", () => {
  it("宿題は 2026-12-22 に出した文のまま", () => {
    expect(qidQuizNoteText({ kind: "homework", title: "冬休み① 単語と助動詞" })).toBe(
      "📝 いまは宿題「冬休み① 単語と助動詞」のまだ正解していない語から出しています",
    );
    expect(qidQuizNoteText({ kind: "homework" })).toBe("📝 いまは宿題のまだ正解していない語から出しています");
    expect(qidQuizNoteText({ kind: "homework", title: "" })).toBe("📝 いまは宿題のまだ正解していない語から出しています");
  });

  it("苦手復習は、範囲ではなく全部の語から選んでいることを書く", () => {
    expect(qidQuizNoteText({ kind: "weak" })).toBe("📝 いまは、全部の範囲の苦手な語から出しています");
  });

  it("?qid= と結果画面の「間違えた語」は「選んだ語」", () => {
    expect(qidQuizNoteText({ kind: "picked" })).toBe("📝 いまは、選んだ語から出しています");
  });
});
