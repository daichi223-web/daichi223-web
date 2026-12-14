#!/usr/bin/env node
/**
 * 助動詞の意味のカードが使う「例文集の意味の表」を作る（2026-12-14。文法道場 段階1 W1。設計 = E:\A2A\_work\kobun-grammar-rethink\kansei\S1_sekkei.md 3.6）。
 *   入力: supabase/seeds/grammar-reibun.sql の grammar_jodoshi_meanings の insert（この中身は変えない。読むだけ）
 *   出力: src/data/auxCardMeanings.json（{ _meta, rows: [{ meaningKey, jodoshi, meaning, deciderRule, deciderType, sort }] }。生成物。手で編集しない）
 *
 *   node scripts/build-aux-card-data.mjs           … 書き出す
 *   node scripts/build-aux-card-data.mjs --check   … 作り直した結果と置いてあるファイルが同じかだけを見る（違えば終了コード1）
 *
 * 例文集は seed を直接直す方針（CLAUDE.md の明快の行）。seed を直したら、これを流して JSON を作り直す。
 * 本番 DB には接続しない。
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SEED = join(ROOT, "supabase", "seeds", "grammar-reibun.sql");
const OUT = join(ROOT, "src", "data", "auxCardMeanings.json");
const COLUMNS = ["meaning_key", "jodoshi", "meaning", "decider_rule", "decider_type", "sort"];

/** SQL の値の並び「('a', 'b', 1), (...);」を読む。文字列は '' を ' に戻す。数は数にする */
function parseTuples(src) {
  const rows = [];
  let i = 0;
  const skipWs = () => {
    while (i < src.length && /\s/.test(src[i])) i++;
  };
  for (;;) {
    skipWs();
    if (src[i] !== "(") break;
    i++;
    const vals = [];
    for (;;) {
      skipWs();
      if (src[i] === "'") {
        i++;
        let s = "";
        for (;;) {
          if (i >= src.length) throw new Error("文字列が閉じていません");
          if (src[i] === "'") {
            if (src[i + 1] === "'") {
              s += "'";
              i += 2;
              continue;
            }
            i++;
            break;
          }
          s += src[i++];
        }
        vals.push(s);
      } else {
        const m = /^(-?\d+|null)/.exec(src.slice(i));
        if (!m) throw new Error(`読めない値: ${src.slice(i, i + 30)}`);
        vals.push(m[1] === "null" ? null : Number(m[1]));
        i += m[1].length;
      }
      skipWs();
      if (src[i] === ",") {
        i++;
        continue;
      }
      if (src[i] === ")") {
        i++;
        break;
      }
      throw new Error(`区切りが読めません: ${src.slice(i, i + 30)}`);
    }
    rows.push(vals);
    skipWs();
    if (src[i] === ",") {
      i++;
      continue;
    }
    if (src[i] === ";") break;
    throw new Error(`行の区切りが読めません: ${src.slice(i, i + 30)}`);
  }
  return rows;
}

/** seed から意味の表の行を読む */
export function readMeaningRows(seedText) {
  const head = /insert into grammar_jodoshi_meanings\s*\(([^)]*)\)\s*values/i.exec(seedText);
  if (!head) throw new Error("grammar_jodoshi_meanings の insert が見つかりません");
  const cols = head[1].split(",").map((c) => c.trim());
  if (cols.join(",") !== COLUMNS.join(",")) throw new Error(`列が想定と違います: ${cols.join(",")}`);
  const tuples = parseTuples(seedText.slice(head.index + head[0].length));
  return tuples.map((v) => {
    if (v.length !== COLUMNS.length) throw new Error(`列の数が違う行: ${JSON.stringify(v).slice(0, 80)}`);
    const [meaningKey, jodoshi, meaning, deciderRule, deciderType, sort] = v;
    return { meaningKey, jodoshi, meaning, deciderRule, deciderType, sort };
  });
}

export function buildJson(seedText) {
  const rows = readMeaningRows(seedText);
  const keys = new Set();
  for (const r of rows) {
    if (keys.has(r.meaningKey)) throw new Error(`meaning_key が重なっています: ${r.meaningKey}`);
    keys.add(r.meaningKey);
  }
  const data = {
    _meta: {
      note: "生成物。手で編集しない。例文集の seed（supabase/seeds/grammar-reibun.sql の grammar_jodoshi_meanings）の行をそのまま写したもの。seed を直したら node scripts/build-aux-card-data.mjs で作り直す。",
      source: "supabase/seeds/grammar-reibun.sql",
      builtBy: "scripts/build-aux-card-data.mjs",
      rows: rows.length,
    },
    rows,
  };
  return JSON.stringify(data, null, 1) + "\n";
}

/**
 * 改行の違い（CRLF と LF）を見ずに同じ中身か（F1 R1-5）。core.autocrlf=true の作業ツリーでは置いてある JSON が CRLF になる。
 */
export function sameIgnoringEol(a, b) {
  return a.replace(/\r\n/g, "\n") === b.replace(/\r\n/g, "\n");
}

// 直接 node で実行されたときだけ書き出す（Windows のドライブ名の大文字・小文字の違いは見ない）
const isMain = !!process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === resolve(process.argv[1]).toLowerCase();
if (isMain) {
  const json = buildJson(readFileSync(SEED, "utf8"));
  if (process.argv.includes("--check")) {
    const cur = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    if (!sameIgnoringEol(cur, json)) {
      console.error("[build-aux-card-data] src/data/auxCardMeanings.json が seed と合いません。node scripts/build-aux-card-data.mjs で作り直してください。");
      process.exit(1);
    }
    console.log(`[build-aux-card-data] 一致（${JSON.parse(json).rows.length}行）`);
  } else {
    writeFileSync(OUT, json, "utf8");
    console.log(`[build-aux-card-data] 書き出し: src/data/auxCardMeanings.json（${JSON.parse(json).rows.length}行）`);
  }
}
