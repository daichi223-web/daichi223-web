// 助動詞の意味のカードの「問題の候補の索引」を、教材データから作る（2026-12-14。文法道場 段階1 W2。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 3.2）。
//
// 使い方:
//   npx tsx scripts/build-aux-index.ts                 public/bunpou/jodoshi/ に索引を書く（npm run build:aux-index）
//   npx tsx scripts/build-aux-index.ts --check         作り直した結果と置いてあるファイルが同じかだけを見る（違えば終了コード1。何も書かない）
//   npx tsx scripts/build-aux-index.ts --report <path> 数え上げの要約を UTF-8 のファイルにも書く
//
// 読むもの（読むだけ。書き換えない）:
//   src/data/textsIndex.json の教材、public/texts-v3/<教材ID>.json、public/analysis/<教材ID>.json、public/reading-tests/<教材ID>.json、
//   supabase/seeds/*（ドリルの鍵への対応だけ）
// 書くもの（生成物。手で直さない。教材を直したら作り直す）:
//   public/bunpou/jodoshi/index.json（目録 AuxManifest）と public/bunpou/jodoshi/<教材ID>.json（AuxTextFile。118教材ぶん全部）
//
// 自動の問題（src="auto"）に入れる条件（設計 3.2。上から順に見て、最初に外れた理由を excluded に数える）:
//   1. 助動詞の連なりごとに1つの候補（auxChainCandidates。読解テストの「同じ教材で同じ助動詞は1回」はかけない）。問う1語が決まらない連なりは外す
//   2. 問う語に決め手（analysis の decider）がある
//   3. 決め手の意味と品詞分解の意味が、normalizeAuxMeaning でそろえて同じ
//   4. 正解の意味が明快の意味1つに決まる（auxKeyFor が鍵を返す。まし の 推量 などは外す）
//   5. 問う語のトークンの layer が 2
// 手書きの問題（src="manual"）: public/reading-tests/<教材ID>.json の kind が grammar で問い文に「意味」がある問題。
//   問い文の2つ目以降の「」の語と、正解を「・」で分けた意味を対にして鍵を決め（どの部分も1つに決まるものだけ）、
//   選択肢が明快の同じ意味で重ならず、正解が鍵の意味と合うものだけを入れる（questionFromRow が null を返さないもの）。
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import type { KobunText, TextAnalysis, TokenDecider } from "../src/lib/kobun/types";
import { auxChainCandidates, parseManualTest, type ManualReadingFile } from "../src/lib/kobun/readingTest";
import { auxEntryOf } from "../src/lib/kobun/auxTable";
import { AUX_KEYS, auxKeyFor, auxKeyInfo, meikaiGroupByKey } from "../src/lib/kobun/auxKeys";
import { choicesConflict, drillAuxKey, questionFromRow } from "../src/lib/kobun/auxCard";
import type { AuxIndexRow, AuxManifest, AuxTextFile } from "../src/lib/kobun/auxIndexTypes";

/** 外した理由（目録の excluded の鍵。0 でも書く） */
export const EXCLUDE_REASONS = [
  "auto:no-target", // 連なりの中で問う1語が決まらない
  "auto:no-decider", // 問う語に決め手が無い
  "auto:meaning-mismatch", // 決め手の意味と品詞分解の意味が違う
  "auto:no-key", // 正解の意味が明快の意味1つに決まらない（まし の 推量 など）
  "auto:layer-not-2", // 問う語のトークンの layer が 2 でない
  "manual:invalid", // 本文と合わない・形が正しくない手書きの問題（parseManualTest が捨てたもの）
  "manual:no-meaning-prompt", // kind は grammar だが問い文に「意味」が無い（助詞・係り結びなど）
  "manual:parts-mismatch", // 問い文の語の数と正解の意味の数が合わない
  "manual:no-key", // 語×意味の鍵が1つに決まらない部分がある
  "manual:choices-conflict", // 選択肢の2つが明快の同じ意味に当たる
  "manual:answer-mismatch", // 正解が鍵の意味と合わない
] as const;
export type ExcludeReason = (typeof EXCLUDE_REASONS)[number];

export interface BuildStats {
  /** 最初に外れた理由ごとの数（目録の excluded と同じ） */
  excluded: Record<string, number>;
  /** 自動の連なりの総数と、条件ごとに単独で外れる数（重なって数える。理由の重なりを見るため） */
  autoChains: number;
  autoIndependentFail: Record<string, number>;
  /** 鍵が決まらなかった自動の連なりの「語:意味」ごとの数 */
  autoNoKeyDetail: Record<string, number>;
  /** 手書きの問題（kind が grammar）の数 */
  manualGrammar: number;
  /** 手書きの問題が1つでもある教材ID */
  manualTexts: string[];
  /** 鍵ごとの採った数 */
  perKey: Record<string, { auto: number; manual: number; drills: number }>;
  /** 明快の語ごとの採った自動の数 */
  perGroupAuto: Record<string, number>;
  /** 教材ごとの採った数 */
  perText: Record<string, { title: string; auto: number; manual: number }>;
  /** 自動の行のうち、同じ教材の手書きの問題と傍線が重なるもの（外してはいない。参考） */
  autoOverlapManual: number;
  /** 書く予定のファイルの大きさ（バイト） */
  sizes: { total: number; max: number; maxName: string; index: number };
  /** warn に出た手書きの問題の指摘 */
  manualWarnings: string[];
  drillTotal: number;
  drillImi: number;
}

export interface BuildResult {
  /** 出力先からの相対名（例 index.json、<教材ID>.json）→ 中身 */
  files: Map<string, string>;
  manifest: AuxManifest;
  stats: BuildStats;
}

const OUT_REL = "public/bunpou/jodoshi";

const sha = (s: string) => crypto.createHash("sha256").update(s.replace(/\r\n/g, "\n")).digest("hex").slice(0, 16);

const readIf = (p: string): string | null => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);

/** 手書きの問題の問い文から傍線の番号（①など）を外す（教材の画面の番号と合わないため。ほかは書いたまま） */
const stripCircled = (prompt: string) => prompt.replace(/傍線部(?:[①-⑳㉑-㉟㊱-㊿]|\(\d+\))/, "傍線部");

/** 問い文の「」から、傍線部（最初の「」）を除いた語（見本 bunpouMihon.ts の formsInPrompt と同じ） */
const formsInPrompt = (prompt: string): string[] => [...prompt.matchAll(/「([^」]+)」/g)].map((m) => m[1]).slice(1);

interface SeedDrill {
  id: string;
  topicId: string;
  kind: string;
  prompt: string;
  context?: string;
  choices?: string[];
  answer: string | string[];
  explanation: string;
  sort?: number;
}

/** supabase/seeds のドリル（JSON の seed と SQL の seed。助動詞の単元の対応を見るだけ） */
function readSeedDrills(repo: string): SeedDrill[] {
  const dir = path.join(repo, "supabase/seeds");
  const drills = new Map<string, any>();
  for (const f of fs.readdirSync(dir).sort()) {
    if (f.endsWith(".json")) {
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      if (Array.isArray(d)) for (const x of d) if (x?.id) drills.set(x.id, x);
    } else if (f.endsWith(".sql") && f !== "_apply-all.sql" && f !== "grammar-reibun.sql") {
      const s = fs.readFileSync(path.join(dir, f), "utf8");
      const rx = /\('([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'((?:[^']|'')*)'\s*,\s*(null|'(?:[^']|'')*')\s*,\s*(null|'(?:[^']|'')*'::jsonb)\s*,\s*'((?:[^']|'')*)'::jsonb\s*,\s*'((?:[^']|'')*)'/g;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(s))) {
        let answer: any = m[7].replace(/''/g, "'");
        try {
          answer = JSON.parse(answer);
        } catch {
          /* そのまま */
        }
        const ctx = m[5] === "null" ? null : m[5].slice(1, -1).replace(/''/g, "'");
        let choices: any = null;
        if (m[6] !== "null") {
          try {
            choices = JSON.parse(m[6].replace(/::jsonb$/, "").slice(1, -1).replace(/''/g, "'"));
          } catch {
            choices = null;
          }
        }
        drills.set(m[1], { id: m[1], topic_id: m[2], kind: m[3], prompt: m[4].replace(/''/g, "'"), context: ctx, choices, answer, explanation: m[8].replace(/''/g, "'") });
      }
    }
  }
  return [...drills.values()].map((r) => ({
    id: r.id,
    topicId: r.topic_id,
    kind: r.kind,
    prompt: r.prompt,
    context: r.context ?? undefined,
    choices: r.choices ?? undefined,
    answer: r.answer,
    explanation: r.explanation ?? "",
    sort: r.sort,
  }));
}

/** 索引を作る（書かない。純粋に読んで組むだけ） */
export function buildAuxIndex(repo: string): BuildResult {
  const textsIndex = JSON.parse(fs.readFileSync(path.join(repo, "src/data/textsIndex.json"), "utf8")) as { id: string }[];
  const ids = textsIndex.map((t) => t.id);

  const excluded: Record<string, number> = Object.fromEntries(EXCLUDE_REASONS.map((r) => [r, 0]));
  const indep: Record<string, number> = { "auto:no-decider": 0, "auto:meaning-mismatch": 0, "auto:no-key": 0, "auto:layer-not-2": 0 };
  const noKeyDetail: Record<string, number> = {};
  const manualWarnings: string[] = [];
  const manualTexts: string[] = [];
  let autoChains = 0;
  let manualGrammar = 0;
  let autoOverlapManual = 0;

  const files = new Map<string, string>();
  const manifest: AuxManifest = { schema: 1, byKey: {}, texts: {}, excluded, inputs: {} };
  for (const k of AUX_KEYS) manifest.byKey[k] = { auto: [], manual: [], drills: [] };
  const perKey: BuildStats["perKey"] = Object.fromEntries(AUX_KEYS.map((k) => [k, { auto: 0, manual: 0, drills: 0 }]));
  const perGroupAuto: Record<string, number> = {};
  const perText: BuildStats["perText"] = {};

  for (const id of ids) {
    const textPath = path.join(repo, "public/texts-v3", `${id}.json`);
    const analysisPath = path.join(repo, "public/analysis", `${id}.json`);
    const manualPath = path.join(repo, "public/reading-tests", `${id}.json`);
    const textRaw = fs.readFileSync(textPath, "utf8");
    const analysisRaw = readIf(analysisPath);
    const manualRaw = readIf(manualPath);
    const text = JSON.parse(textRaw) as KobunText;
    const analysis = analysisRaw ? (JSON.parse(analysisRaw) as TextAnalysis) : null;
    const manualFile = manualRaw ? (JSON.parse(manualRaw) as ManualReadingFile) : null;
    manifest.inputs[id] = { texts: sha(textRaw), analysis: analysisRaw ? sha(analysisRaw) : null, manual: manualRaw ? sha(manualRaw) : null };

    const sentIndex = new Map(text.sentences.map((s, i) => [s.id, i]));
    const rows: (AuxIndexRow & { _o: number })[] = [];

    // --- 自動
    for (const c of auxChainCandidates(text, analysis)) {
      autoChains++;
      const t = c.target;
      if (!t) {
        excluded["auto:no-target"]++;
        continue;
      }
      const key = auxKeyFor(t.entry, t.meaning);
      const fDec = !t.decider;
      const fMis = !t.decider || t.deciderMeaning !== t.tagMeaning;
      const fKey = !key;
      const fLayer = t.layer !== 2;
      if (fDec) indep["auto:no-decider"]++;
      if (!fDec && fMis) indep["auto:meaning-mismatch"]++;
      if (fKey) {
        indep["auto:no-key"]++;
        const d = `${t.entry.name}:${t.meaning}`;
        noKeyDetail[d] = (noKeyDetail[d] ?? 0) + 1;
      }
      if (fLayer) indep["auto:layer-not-2"]++;
      if (fDec) {
        excluded["auto:no-decider"]++;
        continue;
      }
      if (fMis) {
        excluded["auto:meaning-mismatch"]++;
        continue;
      }
      if (fKey) {
        excluded["auto:no-key"]++;
        continue;
      }
      if (fLayer) {
        excluded["auto:layer-not-2"]++;
        continue;
      }
      const dec = t.decider as TokenDecider;
      const row: AuxIndexRow = {
        id: `${id}:${t.tokenId}`,
        src: "auto",
        textId: id,
        sentenceId: c.sentenceId,
        span: c.span,
        spanText: c.spanText,
        parts: [{ form: t.form, key: key!, tokenId: t.tokenId }],
        ...(t.nth ? { nth: t.nth } : {}),
        decider: {
          type: dec.type,
          summary: dec.summary,
          cues: (dec.cues ?? []).map((q) => ({ type: q.type, ...(q.text !== undefined ? { text: q.text } : {}), note: q.note })),
        },
        ...(t.grammarRefId ? { grammarRefId: t.grammarRefId } : {}),
      };
      rows.push({ ...row, _o: (sentIndex.get(c.sentenceId) ?? 0) * 100000 + c.span[0] * 2 });
    }

    // --- 手書き
    const manualRows: (AuxIndexRow & { _o: number })[] = [];
    (manualFile?.questions ?? []).forEach((q, i) => {
      if (q.kind !== "grammar") return;
      manualGrammar++;
      if (!manualTexts.includes(id)) manualTexts.push(id);
      const no = q.no ?? i + 1;
      const warns: string[] = [];
      const parsed = parseManualTest({ ...manualFile, questions: [q] }, text, (m) => warns.push(m)).questions[0];
      if (!parsed) {
        excluded["manual:invalid"]++;
        manualWarnings.push(...warns);
        return;
      }
      if (!/意味/.test(parsed.prompt)) {
        excluded["manual:no-meaning-prompt"]++;
        return;
      }
      const forms = formsInPrompt(parsed.prompt);
      const answer = parsed.choices[parsed.answerIndex];
      const meanings = answer.split("・");
      if (!forms.length || forms.length !== meanings.length) {
        excluded["manual:parts-mismatch"]++;
        return;
      }
      const parts = forms.map((form, k) => ({ form, key: auxKeyFor(auxEntryOf(form, meanings[k]), meanings[k]) }));
      if (parts.some((p) => !p.key)) {
        excluded["manual:no-key"]++;
        return;
      }
      const row: AuxIndexRow = {
        id: `${id}:m${no}`,
        src: "manual",
        textId: id,
        sentenceId: parsed.sentenceId,
        span: parsed.span,
        spanText: parsed.spanText,
        parts: parts.map((p) => ({ form: p.form, key: p.key! })),
        prompt: stripCircled(parsed.prompt),
        choices: parsed.choices,
        answerIndex: parsed.answerIndex,
        ...(parsed.explain.text ? { explain: parsed.explain.text } : {}),
      };
      // 実行時に問題として作れるか（questionFromRow が null を返さないか）を、その場で確かめる
      const probe = questionFromRow(row, probeFile(text, row), "probe");
      if (!probe) {
        const single = parts.length === 1 ? meikaiGroupByKey(auxKeyInfo(parts[0].key!)!.group) : null;
        if (single && choicesConflict(single.key, row.choices!)) excluded["manual:choices-conflict"]++;
        else if (parts.length > 1 && probeConflict(row)) excluded["manual:choices-conflict"]++;
        else excluded["manual:answer-mismatch"]++;
        return;
      }
      manualRows.push({ ...row, _o: (sentIndex.get(parsed.sentenceId) ?? 0) * 100000 + parsed.span[0] * 2 + 1 });
    });

    // 同じ教材の手書きと傍線が重なる自動の数（参考）
    for (const r of rows) if (manualRows.some((m) => m.sentenceId === r.sentenceId && r.span[0] < m.span[1] && m.span[0] < r.span[1])) autoOverlapManual++;

    const all = [...rows, ...manualRows].sort((a, b) => a._o - b._o || (a.id < b.id ? -1 : 1));
    const outRows: AuxIndexRow[] = all.map(({ _o, ...r }) => r);
    const dup = new Set<string>();
    for (const r of outRows) {
      if (dup.has(r.id)) throw new Error(`行の id が重なっています: ${r.id}`);
      dup.add(r.id);
    }

    // 問題の文と前後の文だけを持つ。順番は教材の文の並びのまま
    const need = new Set<number>();
    for (const r of outRows) {
      const at = sentIndex.get(r.sentenceId)!;
      need.add(at);
      if (at > 0) need.add(at - 1);
      if (at + 1 < text.sentences.length) need.add(at + 1);
    }
    const order = [...need].sort((a, b) => a - b).map((i) => text.sentences[i].id);
    const sentences: Record<string, string> = {};
    for (const sid of order) sentences[sid] = text.sentences[sentIndex.get(sid)!].originalText;

    const file: AuxTextFile = {
      schema: 1,
      textId: id,
      title: text.title,
      ...(text.source ? { source: text.source } : {}),
      sentences,
      order,
      rows: outRows,
    };
    files.set(`${id}.json`, JSON.stringify(file) + "\n");

    const nAuto = outRows.filter((r) => r.src === "auto").length;
    const nManual = outRows.length - nAuto;
    manifest.texts[id] = { title: text.title, ...(text.source ? { source: text.source } : {}), auto: nAuto, manual: nManual };
    perText[id] = { title: text.title, auto: nAuto, manual: nManual };
    for (const r of outRows) {
      for (const p of r.parts) {
        const bk = manifest.byKey[p.key];
        const list = r.src === "auto" ? bk.auto : bk.manual;
        if (!list.includes(id)) list.push(id);
        perKey[p.key][r.src]++;
        if (r.src === "auto") {
          const g = auxKeyInfo(p.key)!.group;
          perGroupAuto[g] = (perGroupAuto[g] ?? 0) + 1;
        }
      }
    }
  }
  for (const k of AUX_KEYS) {
    manifest.byKey[k].auto.sort();
    manifest.byKey[k].manual.sort();
  }

  // ドリル（seed）：助動詞の単元の imi で、問う語と答えから鍵が1つに決まるもの
  const seedDrills = readSeedDrills(repo);
  const imi = seedDrills.filter((d) => /^jodoshi-/.test(d.topicId) && d.kind === "imi");
  const linked = imi
    .map((d) => ({ d, key: drillAuxKey(d as any) }))
    .filter((x): x is { d: SeedDrill; key: string } => !!x.key)
    .sort((a, b) => (a.d.sort ?? 0) - (b.d.sort ?? 0) || (a.d.id < b.d.id ? -1 : 1));
  for (const { d, key } of linked) {
    manifest.byKey[key].drills.push(d.id);
    perKey[key].drills++;
  }

  files.set("index.json", JSON.stringify(manifest, null, 1) + "\n");

  let total = 0;
  let max = 0;
  let maxName = "";
  for (const [name, content] of files) {
    const n = Buffer.byteLength(content, "utf8");
    total += n;
    if (name !== "index.json" && n > max) {
      max = n;
      maxName = name;
    }
  }
  const stats: BuildStats = {
    excluded,
    autoChains,
    autoIndependentFail: indep,
    autoNoKeyDetail: noKeyDetail,
    manualGrammar,
    manualTexts,
    perKey,
    perGroupAuto,
    perText,
    autoOverlapManual,
    sizes: { total, max, maxName, index: Buffer.byteLength(files.get("index.json")!, "utf8") },
    manualWarnings,
    drillTotal: seedDrills.length,
    drillImi: imi.length,
  };
  return { files, manifest, stats };
}

/** 手書きの行が問題として作れるかを見るための、その行の文だけの AuxTextFile */
function probeFile(text: KobunText, row: AuxIndexRow): AuxTextFile {
  const s = text.sentences.find((x) => x.id === row.sentenceId)!;
  return { schema: 1, textId: text.id, title: text.title, sentences: { [s.id]: s.originalText }, order: [s.id], rows: [row] };
}

/** 組み合わせの問題の選択肢が語ごとの明快の同じ意味の組で重なるか（外した理由を分けるためだけ） */
function probeConflict(row: AuxIndexRow): boolean {
  // questionFromRow は組み合わせの重なりも null にする。正解の確かめを外して再度呼べないので、選択肢の重複を直接見る
  const sigs = new Set<string>();
  for (const c of row.choices ?? []) {
    const pieces = c.split("・");
    if (pieces.length !== row.parts.length) continue;
    const idx = pieces.map((piece, i) => {
      const g = meikaiGroupByKey(auxKeyInfo(row.parts[i].key)!.group);
      if (!g) return "?";
      const e = auxEntryOf(row.parts[i].form, piece);
      const k = auxKeyFor(e, piece);
      return k ?? `?${piece}`;
    });
    const sig = idx.join(",");
    if (sigs.has(sig)) return true;
    sigs.add(sig);
  }
  return false;
}

/** 数え上げの要約（UTF-8 の文章） */
export function summarize(r: BuildResult, approxIds: string[]): string {
  const s = r.stats;
  const L: string[] = [];
  const sum = (ids: string[], f: (x: BuildStats["perText"][string]) => number) => ids.reduce((a, id) => a + f(s.perText[id] ?? { title: "", auto: 0, manual: 0 }), 0);
  const allIds = Object.keys(s.perText);
  L.push(`## 全体（${allIds.length}教材）`);
  L.push(`自動の連なり ${s.autoChains}、採った自動 ${sum(allIds, (x) => x.auto)}、採った手書き ${sum(allIds, (x) => x.manual)}`);
  L.push(`手書きの文法の問題（kind=grammar）${s.manualGrammar}（${s.manualTexts.length}教材）`);
  L.push(`外した数（最初に外れた理由）: ${JSON.stringify(s.excluded)}`);
  L.push(`単独で外れる数（重なって数える。決め手なし／決め手あり・意味が不一致／鍵なし／layer≠2）: ${JSON.stringify(s.autoIndependentFail)}`);
  L.push(`鍵が決まらない連なり: ${JSON.stringify(s.autoNoKeyDetail)}`);
  L.push(`自動の行のうち同じ教材の手書きの傍線と重なるもの（外してはいない）: ${s.autoOverlapManual}`);
  L.push(`\n## 手書きの読解テストがある教材（公開中の近似。${approxIds.length}教材）`);
  L.push(`採った自動 ${sum(approxIds, (x) => x.auto)}、採った手書き ${sum(approxIds, (x) => x.manual)}`);
  L.push(`\n## 明快の語ごとの採った自動\n${JSON.stringify(s.perGroupAuto)}`);
  L.push(`\n## 鍵ごと（自動／手書き／ドリル）`);
  for (const [k, v] of Object.entries(s.perKey)) L.push(`${k}\t${auxKeyInfo(k)!.group}/${auxKeyInfo(k)!.meaning}\t${v.auto}\t${v.manual}\t${v.drills}`);
  L.push(`\n## 教材ごと（教材ID／題名／自動／手書き）`);
  for (const [id, v] of Object.entries(s.perText)) L.push(`${id}\t${v.title}\t${v.auto}\t${v.manual}${approxIds.includes(id) ? "\t*" : ""}`);
  L.push(`\n## 大きさ\n全体 ${s.sizes.total} バイト、最大の教材ファイル ${s.sizes.maxName} ${s.sizes.max} バイト、index.json ${s.sizes.index} バイト`);
  L.push(`\n## ドリル（seed）\n全 ${s.drillTotal}、助動詞の imi ${s.drillImi}、鍵に結びつく ${Object.values(s.perKey).reduce((a, v) => a + v.drills, 0)}`);
  if (s.manualWarnings.length) L.push(`\n## 手書きの問題の指摘\n${s.manualWarnings.join("\n")}`);
  return L.join("\n");
}

/**
 * 改行の違い（CRLF と LF）を見ずに同じ中身か（F1 R1-5）。この機械は core.autocrlf=true なので、生成物をコミットしたあとで
 * 作業ツリーを作り直すと置いてあるファイルが CRLF になる（生成は LF）。入力のハッシュ（inputs の sha）と同じく改行をそろえて比べる。
 */
export function sameIgnoringEol(a: string, b: string): boolean {
  return a.replace(/\r\n/g, "\n") === b.replace(/\r\n/g, "\n");
}

/**
 * 作り直した結果（files）と、置いてあるファイルの違い（「無い」「違う」「余分」。改行の違いは見ない）。
 * read(name) は置いてあるファイルの中身（無ければ null）、onDisk は置いてある .json の名前の一覧。--check と auxIndex.test.ts が使う。
 */
export function diffAuxIndexFiles(
  files: ReadonlyMap<string, string>,
  read: (name: string) => string | null,
  onDisk: readonly string[],
): string[] {
  const bad: string[] = [];
  for (const [name, content] of files) {
    const cur = read(name);
    if (cur === null) bad.push(`無い: ${name}`);
    else if (!sameIgnoringEol(cur, content)) bad.push(`違う: ${name}`);
  }
  for (const f of onDisk) if (f.endsWith(".json") && !files.has(f)) bad.push(`余分: ${f}`);
  return bad;
}

/** 手書きの読解テストがある教材（公開中の近似） */
export function textsWithManualTest(repo: string): string[] {
  const idx = JSON.parse(fs.readFileSync(path.join(repo, "src/data/textsIndex.json"), "utf8")) as { id: string }[];
  return idx.map((t) => t.id).filter((id) => fs.existsSync(path.join(repo, "public/reading-tests", `${id}.json`)));
}

function main() {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const ri = args.indexOf("--report");
  const reportPath = ri >= 0 ? args[ri + 1] : null;
  const repo = process.cwd();
  const outDir = path.join(repo, OUT_REL);
  const result = buildAuxIndex(repo);
  const summary = summarize(result, textsWithManualTest(repo));
  if (reportPath) fs.writeFileSync(reportPath, summary + "\n", "utf8");

  if (check) {
    const bad = diffAuxIndexFiles(
      result.files,
      (name) => readIf(path.join(outDir, name)),
      fs.existsSync(outDir) ? fs.readdirSync(outDir) : [],
    );
    if (bad.length) {
      console.error(`NG: 生成物が今の教材データと一致しません（${bad.length}件）。npm run build:aux-index で作り直してください。`);
      for (const b of bad.slice(0, 20)) console.error("  " + b);
      process.exit(1);
    }
    console.log(`一致（${result.files.size}ファイル）`);
    return;
  }

  fs.mkdirSync(outDir, { recursive: true });
  let written = 0;
  for (const [name, content] of result.files) {
    const p = path.join(outDir, name);
    // 改行だけが違う（CRLF の作業ツリー）ときは書き直さない（F1 R1-5）
    if (fs.existsSync(p) && sameIgnoringEol(fs.readFileSync(p, "utf8"), content)) continue;
    fs.writeFileSync(p, content, "utf8");
    written++;
  }
  const stale = fs.readdirSync(outDir).filter((f) => f.endsWith(".json") && !result.files.has(f));
  console.log(summary.split("\n").slice(0, 14).join("\n"));
  console.log(`\n書いた ${written} / ${result.files.size} ファイル（${OUT_REL}）`);
  if (stale.length) console.warn(`注意: 教材に無い古いファイルがあります（消していません）: ${stale.join(", ")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
