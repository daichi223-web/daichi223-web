/**
 * 文法ドリル・助動詞の意味のカード・表現のクイズの問いを、単語クイズの4択と同じ形（指示文→大きな見出し→例文）に分ける
 * （2026-12-16 ユーザー指示「問題の出し方を単語に合わせて」「まだ表示の仕方が違う。単語に合わせて」）。
 * 問題文（prompt）から決めるだけで、データは変えない。
 * - 「〇〇」の意味は？ → 指示文＋見出し（heads。前の言葉は lead、（ ）は note）
 * - 「A」と「B」。〜どちら？ → 見出しに A／B、後ろの問いを指示文に
 * - 【　】の訳は？（例文つき）→ 「印のついた…」の指示文＋見出しに印の語
 * - それ以外 → 問題文をそのまま出す（question）
 * 描くのは components/quiz/ChoiceQuestion.tsx。
 */
export type DrillFace = { instruction?: string; lead?: string; heads: string[]; note?: string; question?: string };

const MARK_ASK: Record<string, string> = {
  "の訳は？": "印のついた表現の、この文での訳を選ぼう",
  "の語の訳は？": "印のついた語の、この文での訳を選ぼう",
  "の部分の訳は？": "印のついた部分の訳を選ぼう",
  "を含む文の訳は？": "印のついた語を含む文の訳を選ぼう",
  "を含む部分の訳は？": "印のついた語を含む部分の訳を選ぼう",
  "の説明として正しいのは？": "印のついた語の説明として正しいものを選ぼう",
};

/** 問われる事柄（長いものを先に） */
const WHAT = "意味・用法|文法的意味|文法的説明|意味|訳|正体|結びの活用形|活用形|活用の種類|敬語の種類|用法|働き|音便|接続|説明|品詞";
/** 「この文での」を付けて自然なもの（文の中で決まるもの） */
const IN_SENTENCE = new Set(["意味・用法", "文法的意味", "意味", "訳", "活用形", "用法"]);
const Q = "「[^」]+」";
const END = "(?:として(?:最も適切な|最も適当な|正しい)(?:もの|の))?(?:は|はどれか|を選べ)?[？?。]?$";
const PLAIN = new RegExp(`^([^「」]*)((?:${Q})+)(?:（([^（）]+)）)?(に共通する|の)(${WHAT})${END}`);
const INSIDE = new RegExp(`^(この文の|この和歌の|傍線部の?|この)?(${Q})の(中の[^「」]*|)((?:${Q})+)の((?:${WHAT})(?:の組み?合わせ)?)${END}`);

const inner = (s: string) => [...s.matchAll(/「([^」]+)」/g)].map((m) => m[1]);
/** 「〜の説明を選ぼう」だと何を選ぶか分からないので、正しいものを選ぶと書く */
const pick = (what: string) => (what.endsWith("説明") ? `${what}として正しいものを選ぼう` : `${what}を選ぼう`);
const isExpression = (topicId?: string) => /^(kanyou|fukugou|hyougen)-/.test(topicId ?? "");

export function drillFace({ prompt, context, topicId }: { prompt: string; context?: string | null; topicId?: string }): DrillFace {
  const text = prompt.trim();
  const tail = /^(.*[？?])（([^（）]+)）$/.exec(text);
  // 語を【 】で示した問題文は「 」と同じに読む（空の【　】は穴なので残す）
  const body = (tail ? tail[1] : text).replace(/【([^】\s　]+)】/g, "「$1」");
  const note = tail?.[2];
  const withNote = (f: DrillFace, extra?: string): DrillFace => {
    const n = [extra, note].filter(Boolean).join("。");
    return n ? { ...f, note: n } : f;
  };

  const marks = [...new Set([...(context ?? "").matchAll(/【([^】]+)】/g)].map((m) => m[1]))];
  const markHow = /^【　】(?:（(.+)）)?はどう訳すか。?$/.exec(body);
  if (markHow) return withNote({ instruction: "印のついた部分の訳を選ぼう", heads: marks }, markHow[1]);
  if (body.startsWith("【　】")) {
    const instruction = MARK_ASK[body.slice(3)];
    const heads = marks;
    return instruction ? withNote({ instruction, heads }) : { heads: [], question: text.replace("【　】", "印のついた部分") };
  }

  const reverse = /^「([^」]+)」の意味になる表現は？$/.exec(body);
  if (/【[\s　]*】/.test(body)) return { heads: [], question: text.replace(/【[\s　]*】/, "印のついた部分") };
  if (reverse) return withNote({ instruction: "この意味になる表現を選ぼう", heads: [reverse[1]] });

  // 「A」の「B」の正体は？／傍線部「A」の中の二つ目の助動詞「B」の…
  const inside = INSIDE.exec(body);
  if (inside) return withNote({ instruction: `${inside[3] && "この"}${inside[3]}${inside[4]}の${pick(inside[5])}`, heads: inner(inside[2]) });

  const plain = PLAIN.exec(body);
  if (plain) {
    const heads = inner(plain[2]);
    const what = plain[5];
    const here = /^(この文の|この和歌の|傍線部(?:中の|の)?)/.exec(plain[1])?.[0] ?? (plain[1] === "この" ? "この" : "");
    const lead = plain[1].slice(here.length).replace(/の$/, "") || undefined;
    const noun = isExpression(topicId) ? "表現" : heads.some((h) => h.length > 5) ? "部分" : "語";
    const many = heads.length > 1;
    const subject = `${many ? "これらの" : "この"}${noun}${plain[4] === "の" ? "の" : "に共通する"}`;
    const place = context && !isExpression(topicId) && IN_SENTENCE.has(what) ? `${plain[4] === "の" ? "、" : ""}この文での` : "";
    const face: DrillFace = { instruction: `${subject}${place}${pick(what)}`, heads };
    return withNote(lead ? { ...face, lead } : face, plain[3]);
  }

  // この「ぬ」は打消「ず」の何形？
  const form = /^この「([^」]+)」は、?([^「」]*「[^」]+」)の何形？$/.exec(body);
  if (form) return withNote({ instruction: `${form[2]}の何形かを選ぼう`, heads: [form[1]] });

  // 「思ひ出でられけり」の「られ」は、「らる」の何形？
  const formIn = /^「([^」]+)」の(「[^」]+」)は、([^「」]*「[^」]+」)の何形？$/.exec(body);
  if (formIn) return withNote({ instruction: `${formIn[2]}は${formIn[3]}の何形かを選ぼう`, heads: [formIn[1]] });

  // 「〇〇」（完了「つ」を含む文節）はどう訳すか。
  const how = /^「([^」]+)」(?:（(.+)）)?はどう訳すか。?$/.exec(body);
  if (how) return withNote({ instruction: "この部分の訳を選ぼう", heads: [how[1]] }, how[2]);

  // 「A」と「B」。完了の「に」はどちら？
  const which = /^「([^」]+)」と「([^」]+)」。(.+(?:どちら|どれ)？)$/.exec(body);
  if (which) return withNote({ instruction: which[3], heads: [which[1], which[2]] });

  return { heads: [], question: text };
}
