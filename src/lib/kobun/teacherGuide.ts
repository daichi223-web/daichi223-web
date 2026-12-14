// 先生のガイド（2026-11-15 ユーザー指示「先生がガイドしてくれるといいかも」「文法道場も」。ユーザー選択「要所で一言」）。
// 学び始め（はじめ・段の切り替わり・結果）と文法道場（ホームの上・単元ページの上）で、選んでいる先生が1〜3文で道案内する。
// 文は中立の言い方（先生ごとの口調にはしない）。1文＝1つの吹き出し（読解テストの解説と同じ）。
// 出すかどうかは呼ぶ側が TEACHER_VOICE_ENABLED で決める（ホームのあいさつと同じ切り替え）。

/** 学び始めのはじめ */
export function manabiIntroGuide(): string[] {
  return ["どこから始めればいいか、一緒に確かめよう。", "下の段から2問ずつ聞くね。まちがえたところが、あなたの出発点。"];
}

/** はじめの確認で、段の最初の問いの上に出す一言 */
export function manabiStageGuide(stage: number): string[] {
  const lines: Record<number, string> = {
    0: "まずは文法の言葉から。",
    1: "次は用言。動詞と形容詞を確かめるよ。",
    2: "次は助動詞。",
    3: "次は助詞。",
    4: "最後は敬語。",
  };
  return lines[stage] ? [lines[stage]] : [];
}

/**
 * はじめの確認の結果。
 * passedNames＝できた段の短い名前（段0から順）、startName＝出発点の段の短い名前、startTitle＝出発点の単元名。
 */
export function manabiResultGuide(r: { passedNames: string[]; startStage: number | null; startName: string | null; startTitle: string | null }): string[] {
  if (r.startStage === null) return ["全部できたね。", "文法道場で、気になる単元から進もう。"];
  if (r.startStage === 0) return ["まずは文法の言葉に慣れよう。", "答えてから説明を読めば大丈夫。"];
  const out: string[] = [];
  if (r.passedNames.length > 0) out.push(`${r.passedNames.join("・")}はできていたよ。`);
  out.push(`${r.startName}でつまずいたね。`);
  if (r.startTitle) out.push(`まず${q(r.startTitle)}から始めよう。`, "終わったら次の単元へ進もう。");
  return out;
}

/**
 * 文法道場ホームの「今日の文法」の主カードの下の一言（2026-12-14 文法道場 段階1 W5。設計 S1_sekkei.md 1.4 の表の文。下書き・教員未確認）。
 * 状態（dojoHomeView.ts の state）ごとに、主カードと同じことを言う。画面では1つの吹き出しにまとめて出す。
 *   a 初めて        … title＝最初の単元
 *   b 学び始め済み  … title＝出発点の単元
 *   c 続きがある    … title＝いまの単元（無ければ単元を選ぶ一言）
 *   d 復習の期日    … due＝今日の復習の数（上限20）、review＝今日の文法にまぜた復習の数
 *   e 今日の分を終えた
 */
export function dojoHomeGuide(g: { state: "a" | "b" | "c" | "d" | "e"; title?: string | null; due?: number; review?: number }): string[] {
  const title = g.title ?? null;
  switch (g.state) {
    case "a":
      return title ? [`まずは${q(title)}から。`, "1問ずつ答えて、説明を読もう。"] : ["1問ずつ答えて、説明を読もう。"];
    case "b":
      return title ? [`出発点の${q(title)}から始めよう。`] : [];
    case "c":
      return title ? [`${q(title)}のつづきから。`] : ["気になる単元を選んで、ドリルで確かめよう。"];
    case "d": {
      const due = g.due ?? 0;
      const review = g.review ?? 0;
      if (due <= 0) return [];
      if (review <= 0) return [`復習が${due}問あるよ。`];
      if (review >= due) return [`復習が${due}問あるよ。`, "全部、今日の文法にまぜた。"];
      return [`復習が${due}問あるよ。`, `${review}問は今日の文法にまぜた。`, "残りは「復習だけ」で。"];
    }
    case "e":
      return ["今日はここまでで十分。", "もう少しやるなら、もう1回。"];
  }
}

/**
 * 単元ページの上の一言。単元の要約（summary）と、どのレベルから始めるか。
 * levelCount＝この単元のレベルの数、startLabel＝今選んでいるレベルの名前、allMastered＝全部のレベルに ✅、count＝1回の問題数、
 * lessonFirst＝まだ手をつけていない単元（「先生と学ぶ」を主にする）。
 */
export function dojoTopicGuide(t: { summary: string | null; levelCount: number; startLabel: string; allMastered: boolean; count: number; lessonFirst?: boolean }): string[] {
  const out: string[] = [];
  if (t.summary) out.push(...splitGuide(t.summary));
  // まだ手をつけていない単元は「先生と学ぶ」から（2026-11-15）
  if (t.lessonFirst) out.push("まずは説明を少しずつ読みながら、問題を解いていこう。");
  else if (t.levelCount <= 1) out.push(`${t.count}問で確かめよう。`);
  else if (t.allMastered) out.push("全部のレベルに ✅ がついたね。上のレベルで腕だめししよう。");
  else out.push(`「${t.startLabel}」から始めよう。✅ がついたら次のレベルへ。`);
  return out;
}

/** 「。」で区切って1文ずつに（要約が2文のとき吹き出しを分ける） */
function splitGuide(text: string): string[] {
  return (text.match(/[^。]+。?/g) ?? []).map((s) => s.trim()).filter(Boolean);
}

/**
 * 単元名をかぎかっこで囲む。名前にかぎかっこが入っているとき（助動詞「けり」）は囲まない。
 * 道場ホームの主カード（dojoHomeView.ts）も同じ関数を使う（2026-12-14 W5）
 */
export function quoteTitle(title: string): string {
  return title.includes("「") ? title : `「${title}」`;
}
const q = quoteTitle;
