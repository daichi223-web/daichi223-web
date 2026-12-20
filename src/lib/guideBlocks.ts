// 読解ガイド（public/guides/*.json）の本文を、画面に出す形に分ける。
// 本文は vault の教材 MD が元で、「### 見出し」「| 表 |」「1. 」「- 」がそのまま入っている。
// 番号は項目をまたいで通しになっている（「### 文法」の次が「5.」から始まる）ので、書いてある番号をそのまま使う。

export type GuideBlock =
  | { kind: "heading"; text: string }
  | { kind: "table"; headers: string[]; rows: string[][] }
  | { kind: "item"; mark: string; text: string; depth: number }
  | { kind: "text"; text: string };

/** vault の中の置き場所（生徒は開けない）。「50-解説/藤原氏系譜」「20-文法/古文文法/助詞-格助詞」 */
const VAULT_PATH = String.raw`\d0-(?:解説|文法)\/[^\s・]+`;
const VAULT_LINE = new RegExp(
  String.raw`^\s*(?:>\s*|→\s*|-\s+)?(?:詳細は\s*|系譜:\s*|系譜リンク:\s*|系譜・関係図:\s*)?${VAULT_PATH}(?:\s*[/・]\s*${VAULT_PATH})*(?:\s*を参照)?\s*$`,
);
const VAULT_TAIL = new RegExp(String.raw`\s*→\s*${VAULT_PATH}\s*$`);

const cells = (line: string) =>
  line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const isRow = (line: string | undefined) => !!line && /^\s*\|.*\|\s*$/.test(line);
const isRule = (line: string | undefined) => !!line && /^\s*\|[\s:|-]*-[\s:|-]*\|\s*$/.test(line);

export function parseGuideText(text: string): GuideBlock[] {
  const out: GuideBlock[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (isRow(lines[i]) && isRule(lines[i + 1])) {
      const headers = cells(lines[i]);
      const rows: string[][] = [];
      for (i += 2; isRow(lines[i]); i++) rows.push(cells(lines[i]));
      i--;
      out.push({ kind: "table", headers, rows });
      continue;
    }
    if (VAULT_LINE.test(lines[i])) continue;
    const line = lines[i].replace(VAULT_TAIL, "");
    if (!line.trim()) continue;
    const heading = /^\s*#{1,6}\s+(.+)$/.exec(line);
    if (heading) {
      out.push({ kind: "heading", text: heading[1].trim() });
      continue;
    }
    const item = /^(\s*)(-|\d+\.)\s+(.+)$/.exec(line);
    if (item) {
      out.push({ kind: "item", mark: item[2] === "-" ? "・" : item[2], text: item[3].trim(), depth: item[1] ? 1 : 0 });
      continue;
    }
    // 字下げの行は、前の項目の続き
    const prev = out[out.length - 1];
    if (/^\s/.test(line) && prev?.kind === "item") prev.text += `\n${line.trim()}`;
    else out.push({ kind: "text", text: line.replace(/^>\s*/, "").trim() });
  }
  return out;
}

/** 節の本文をまとめて分ける。中身の無くなった見出し（下が vault の置き場所だけだった所）は出さない */
export function parseGuideContent(content: string[]): GuideBlock[] {
  const blocks = content.flatMap(parseGuideText);
  return blocks.filter((b, i) => b.kind !== "heading" || (blocks[i + 1] && blocks[i + 1].kind !== "heading"));
}

/** 画面に出す節と、その並び。ここに無い節は出ない（public/guides/*.json の節がすべてあることはテストで確かめる） */
export const GUIDE_SECTION_KEYS = [
  "introduction",
  "background",
  "author",
  "poems",
  "learningPoints",
  "reading",
  "characters",
  "significance",
] as const;
