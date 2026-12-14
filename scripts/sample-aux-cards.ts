// 助動詞の意味のカードの、先生に見てもらう抜き取りの一覧を作る（2026-12-14。文法道場 段階1 W2。設計 = S1_sekkei.md 5.3）。
//
// 使い方:
//   npx tsx scripts/sample-aux-cards.ts --out <md のパス> [--count 50] [--force]
//   npm run sample:aux-cards -- --out <md のパス>
//   --out は必ず指定する（既定の出力先は置かない。同じ場所に同じ名前の .tsv も出す）。リポジトリの中には書かない。
//   出力先（.md か .tsv）が既にあるときは上書きせずに止まる。先生がこの一覧に確認の結果を書き込むので、
//   上書きすると消えるため（F1 R1-6）。上書きしてよいときだけ --force を付ける。
//
// 読むもの: public/bunpou/jodoshi/（npm run build:aux-index の生成物）と public/reading-tests/（どの教材に手書きの読解テストがあるか）だけ。
// 文章は、索引のデータにある文と、カードの関数（questionFromRow・auxCardThread・auxExplainParts）が組む文だけで作る。ここでは文法の説明を書き足さない。
//
// 抜き取りの決め方（種は固定。同じ入力なら同じ50問）:
//   1. 自動の行（src="auto"）のうち questionFromRow で問題にできるものを、明快の語ごとに分ける。
//   2. 公開中の印は本番 DB にあって読めないので、手書きの読解テスト（public/reading-tests/）がある教材を「公開中の近似」とし、そこから先に選ぶ。
//   3. 1巡目：明快の語を auxMeikai.json の並びで順に1問ずつ。同じ教材が続かないようにし、まだ使っていない教材・鍵を先にする。
//   4. 2巡目以降：50問に足りるまで、行のある教材の数が少ない語から順に1問ずつ足す（同じ決め方）。
import fs from "node:fs";
import path from "node:path";
import { AUX_KEYS, MEIKAI_GROUPS, auxKeyInfo } from "../src/lib/kobun/auxKeys";
import { auxCardThread, questionFromRow, type AuxCardQuestion } from "../src/lib/kobun/auxCard";
import { auxExplainParts } from "../src/lib/kobun/auxExplainGroups";
import type { AuxIndexRow, AuxManifest, AuxTextFile } from "../src/lib/kobun/auxIndexTypes";

const args = process.argv.slice(2);
const opt = (k: string) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : null;
};
const outArg = opt("--out");
if (!outArg || outArg.startsWith("--")) {
  console.error("sample: --out <md のパス> を指定してください（例: npx tsx scripts/sample-aux-cards.ts --out <フォルダ>/sample-50.md）");
  process.exit(1);
}
const outMd = path.resolve(outArg);
const outTsv = outMd.replace(/\.md$/i, "") + ".tsv";
// 先生の書き込みを消さないため、既にあるときは --force が無ければ止まる（F1 R1-6）
const existing = [outMd, outTsv].filter((p) => fs.existsSync(p));
if (existing.length && !args.includes("--force")) {
  console.error(`sample: 出力先が既にあります（${existing.join("、")}）。上書きしません。別の名前は --out で指定、上書きするときは --force を付けてください。`);
  process.exit(1);
}
const COUNT = Number(opt("--count") ?? 50);
const repo = process.cwd();
const auxDir = path.join(repo, "public/bunpou/jodoshi");

// FNV-1a（32bit）。同じ文字列なら同じ値
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const manifest = JSON.parse(fs.readFileSync(path.join(auxDir, "index.json"), "utf8")) as AuxManifest;
const approx = new Set(Object.keys(manifest.texts).filter((id) => fs.existsSync(path.join(repo, "public/reading-tests", `${id}.json`))));

interface Cand {
  row: AuxIndexRow;
  file: AuxTextFile;
  q: AuxCardQuestion;
  group: string;
  key: string;
  approx: boolean;
  h: number;
}

const byGroup = new Map<string, Cand[]>();
for (const id of Object.keys(manifest.texts)) {
  if (!manifest.texts[id].auto) continue;
  const file = JSON.parse(fs.readFileSync(path.join(auxDir, `${id}.json`), "utf8")) as AuxTextFile;
  for (const row of file.rows) {
    if (row.src !== "auto") continue;
    const q = questionFromRow(row, file, row.id);
    if (!q) continue;
    const key = row.parts[0].key;
    const group = auxKeyInfo(key)!.group;
    const c: Cand = { row, file, q, group, key, approx: approx.has(id), h: hash(`sample-50:${row.id}`) };
    (byGroup.get(group) ?? byGroup.set(group, []).get(group)!).push(c);
  }
}

const groupOrder = MEIKAI_GROUPS.map((g) => g.key).filter((g) => byGroup.has(g));
const textCount = (g: string) => new Set(byGroup.get(g)!.map((c) => c.row.textId)).size;

const picked: Cand[] = [];
const usedRow = new Set<string>();
const usedText = new Set<string>();
const usedKey = new Set<string>();
function pickFrom(g: string): boolean {
  const cands = byGroup
    .get(g)!
    .filter((c) => !usedRow.has(c.row.id))
    .sort(
      (a, b) =>
        Number(b.approx) - Number(a.approx) ||
        Number(!usedText.has(a.row.textId)) * -1 + Number(!usedText.has(b.row.textId)) ||
        Number(!usedKey.has(a.key)) * -1 + Number(!usedKey.has(b.key)) ||
        a.h - b.h ||
        (a.row.id < b.row.id ? -1 : 1),
    );
  if (!cands.length) return false;
  const prev = picked[picked.length - 1];
  const c = cands.find((x) => !prev || x.row.textId !== prev.row.textId) ?? cands[0];
  picked.push(c);
  usedRow.add(c.row.id);
  usedText.add(c.row.textId);
  usedKey.add(c.key);
  return true;
}
for (const g of groupOrder) if (picked.length < COUNT) pickFrom(g);
const later = [...groupOrder].sort((a, b) => textCount(a) - textCount(b) || groupOrder.indexOf(a) - groupOrder.indexOf(b));
let progressed = true;
while (picked.length < COUNT && progressed) {
  progressed = false;
  for (const g of later) {
    if (picked.length >= COUNT) break;
    if (pickFrom(g)) progressed = true;
  }
}

// ---------------------------------------------------------------------------
// 書き出し

const CIRC = "①②③④⑤⑥⑦⑧⑨⑩";
const mark = (text: string, span: [number, number], open: string, close: string) => text.slice(0, span[0]) + open + text.slice(span[0], span[1]) + close + text.slice(span[1]);

interface Out {
  no: number;
  c: Cand;
  thread: string[]; // カードの吹き出し（判定・解説・意味の吹き出しの見出しと意味の名前・接続活用）
  detail: string[]; // 意味の吹き出しの、押して開く中身（全部の意味）
}

// 2026-12-15 K1：意味の一覧・見分け方・くわしく は「意味の吹き出し」（auxExplainParts）1つにまとめた
function threadLines(q: AuxCardQuestion): { thread: string[]; detail: string[] } {
  const groups = auxCardThread(q, q.answerIndex, { teacher: "sei", voice: false });
  const explain = auxExplainParts(q, q.answerIndex);
  const thread: string[] = [];
  const detail: string[] = [];
  groups.forEach((g, k) => {
    for (const b of g.bubbles) {
      if (b.kind === "answer") continue;
      if (b.kind === "verdict" || b.kind === "text") thread.push(`${b.kind === "verdict" ? "判定：" : ""}${b.text}`);
    }
    const ex = explain[k]?.key === g.key ? explain[k] : null;
    for (const bl of ex?.balloons ?? []) {
      thread.push(`${bl.heading}${bl.headingOnly ? "" : `：${bl.meanings.map((m) => (m.current ? `【${m.label}】` : m.label)).join("／")}（【】がこの文・最初から開く）`}`);
      for (const m of bl.meanings) {
        if (!m.body) continue;
        detail.push(`${m.current ? "★" : "・"}${m.label}（${bl.heading}）`);
        if (m.body.short) detail.push(`　短い文（${m.body.short.type}）：${m.body.short.text}`);
        for (const r of m.body.rules) for (const line of r.lines) detail.push(`　${r.sub ? `〔${r.sub}〕` : ""}${line}`);
        if (m.body.decider) {
          const d = m.body.decider;
          detail.push(`　この文の決め手（${d.type}）：${d.summary}`);
          for (const c of d.cues) detail.push(`　　手がかり${c.text ? `「${c.text}」` : ""}（${c.type}）：${c.note}`);
        }
      }
    }
    if (g.info) thread.push(g.info.replace(/\n/g, "　"));
  });
  return { thread, detail };
}

const outs: Out[] = picked.map((c, i) => ({ no: i + 1, c, ...threadLines(c.q) }));

const titleOf = (c: Cand) => `${c.file.title}${c.file.source ? `（${c.file.source}）` : ""}`;
const md: string[] = [];
md.push(`# 助動詞の意味のカード：自動の問題 抜き取り${outs.length}問（先生の確認用）`);
md.push("");
md.push(`公開中の印は本番 DB にあって読めないため、手書きの読解テスト（public/reading-tests/）がある教材を「公開中の近似」として先に選んだ（近似の教材 ${approx.size}、うち自動の候補がある教材から。足りない語だけ近似の外から）。`);
md.push("");
md.push(`- 作った日：2026-12-14。索引 \`public/bunpou/jodoshi/\`（自動の問題の候補 ${Object.values(manifest.texts).reduce((a, t) => a + t.auto, 0)}行）から、決め方どおりに${outs.length}問を固定の種で抜いた。同じ入力なら同じ問題になる。`);
md.push("- 問題の文・傍線・決め手・見分け方は教材データと例文集のデータの文。判定・意味の吹き出し・接続活用は、カードの関数が中立の口調（先生の台詞なし）で組む文。この一覧では文法の説明を書き足していない。");
md.push("- 傍線は <u>…</u>（.tsv では【…】）。解説は、正解を選んだときにカードに出る内容。意味の吹き出しは全部の意味を並べ、この文の意味だけ最初から開く（間違えて選んだときは選んだ意味も開く）。");
md.push("- 先生に見ていただきたいこと：①設問として成り立つか（傍線・問い文・選択肢・正解）②決め手・見分け方の文が正しいか。各問の下の欄に「可・否・直し」を書き込む。");
md.push("");
for (const o of outs) {
  const c = o.c;
  const q = c.q;
  const s = q.sentence!;
  const info = auxKeyInfo(c.key)!;
  md.push(`## 問${o.no}　${info.group}（${info.meaning}）　${titleOf(c)}${c.approx ? "" : "　〔手書きの読解テストの無い教材〕"}`);
  md.push("");
  md.push(`- 教材ID：${c.row.textId}　行ID：${c.row.id}　鍵：${c.key}`);
  md.push("- 問題の文（前後の文つき）：");
  if (s.prev) md.push(`  - 前：${s.prev}`);
  md.push(`  - 本文：${mark(s.text, s.span, "<u>", "</u>")}`);
  if (s.next) md.push(`  - 後：${s.next}`);
  md.push(`- 傍線の語：${c.row.spanText}　／　問う語：${c.row.parts[0].form}${c.row.nth ? `（${c.row.nth.replace(/の$/, "")}）` : ""}`);
  md.push(`- 問い文：${q.prompt}`);
  md.push("- 選択肢：" + q.choices.map((ch, i) => `${CIRC[i] ?? i + 1}${ch}`).join("　"));
  md.push(`- 正解：${CIRC[q.answerIndex] ?? q.answerIndex + 1}${q.choices[q.answerIndex]}`);
  md.push("- カードに出る解説（正解を選んだとき）：");
  for (const t of o.thread) md.push(`  - ${t}`);
  md.push("- 意味の吹き出しの、押して開く中身（全部の意味）：");
  for (const t of o.detail) md.push(`  - ${t}`);
  md.push("");
  md.push("- 先生の確認：　可 ・ 否 ・ 直し　　（どれかに○）");
  md.push("- 直しの内容：");
  md.push("");
}
fs.mkdirSync(path.dirname(outMd), { recursive: true });
fs.writeFileSync(outMd, md.join("\n") + "\n", "utf8");

const cell = (v: string | number) => {
  const s = String(v);
  return /[\t\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const head = ["番号", "明快の語", "意味", "鍵", "教材ID", "教材名", "手書き読解テストのある教材", "行ID", "前の文", "問題の文（傍線を【】）", "後の文", "傍線の語", "問う語", "問い文", "選択肢①", "選択肢②", "選択肢③", "選択肢④", "正解", "カードの解説", "意味の吹き出しの開く中身", "可否（可・否・直し）", "直しの内容"];
const tsv = [head.join("\t")];
for (const o of outs) {
  const c = o.c;
  const q = c.q;
  const s = q.sentence!;
  const info = auxKeyInfo(c.key)!;
  tsv.push(
    [
      o.no,
      info.group,
      info.meaning,
      c.key,
      c.row.textId,
      titleOf(c),
      c.approx ? "はい" : "いいえ",
      c.row.id,
      s.prev ?? "",
      mark(s.text, s.span, "【", "】"),
      s.next ?? "",
      c.row.spanText,
      c.row.parts[0].form,
      q.prompt,
      q.choices[0] ?? "",
      q.choices[1] ?? "",
      q.choices[2] ?? "",
      q.choices[3] ?? "",
      `${CIRC[q.answerIndex] ?? ""}${q.choices[q.answerIndex]}`,
      o.thread.join("\n"),
      o.detail.join("\n"),
      "",
      "",
    ]
      .map(cell)
      .join("\t"),
  );
}
fs.writeFileSync(outTsv, "\uFEFF" + tsv.join("\n") + "\n", "utf8");

const gs = new Map<string, number>();
for (const o of outs) gs.set(o.c.group, (gs.get(o.c.group) ?? 0) + 1);
console.log(
  `sample: ${outs.length}問 / 近似の教材から ${outs.filter((o) => o.c.approx).length} / 教材 ${new Set(outs.map((o) => o.c.row.textId)).size} / 語 ${gs.size}（AUX_KEYS ${AUX_KEYS.length}）`,
);
console.log(`${outMd}\n${outTsv}`);
