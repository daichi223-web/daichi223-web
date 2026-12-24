// ============================================================
// 文法道場・ドリル投入（grammar_drills へ upsert）
//
// service_role キーで REST 経由 upsert するため、ダッシュボードへの
// 貼り付け不要。JSON 配列ファイルを渡すと、その問題を足す・直す。
//
// 使い方:
//   node --env-file=.env.local scripts/apply-drills.mjs supabase/seeds/<batch>.json
//     渡した問題を id で足す・直す。ほかの問題は消さない（前からある --merge も同じ意味）
//   … --replace
//     その単元を、渡したファイルの問題だけにする。消える問題があれば数を知らせて止まり、--delete=<数> を付けたときだけ消す
//
// JSON 形式（1要素 = 1ドリル）:
//   { "id","topic_id","kind","prompt","context"|null,"choices":[...],
//     "answer":"..."|[...],"explanation","ref_heading","sort" }
//
// 先に足してから、消すものを消す（途中で止まっても、単元が空にならない）。何度流しても同じ結果になる。
// ============================================================

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✘ SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY が未設定。`--env-file=.env.local` を付けて実行してください。");
  process.exit(1);
}
const file = process.argv[2];
if (!file) {
  console.error("✘ 使い方: node --env-file=.env.local scripts/apply-drills.mjs <jsonファイル>");
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });
const rows = JSON.parse(await readFile(file, "utf-8"));
if (!Array.isArray(rows) || rows.length === 0) {
  console.error("✘ JSON は1件以上のドリル配列である必要があります。");
  process.exit(1);
}

// 簡易バリデーション
const REQUIRED = ["id", "topic_id", "kind", "prompt", "choices", "answer", "explanation"];
for (const r of rows) {
  for (const f of REQUIRED) {
    if (r[f] === undefined) { console.error(`✘ 必須フィールド欠落 (${f}):`, r.id ?? "(id不明)"); process.exit(1); }
  }
}

const topics = [...new Set(rows.map((r) => r.topic_id))];
const replace = process.argv.includes("--replace");
console.log(`対象 topic: ${topics.join(", ")}（${rows.length}問・${replace ? "入れ替え" : "足す・直す"}）`);

// 入れ替えのとき、本番にあってファイルに無い問題（別の seed で入れた問題など）を先に数える
const gone = [];
if (replace) {
  const mine = new Set(rows.map((r) => r.id));
  for (let from = 0; ; from += 1000) {
    const cur = await sb.from("grammar_drills").select("id,topic_id").in("topic_id", topics).order("id").range(from, from + 999);
    if (cur.error) { console.error("✘ 今ある問題を読めない:", cur.error.message); process.exit(1); }
    gone.push(...cur.data.filter((r) => !mine.has(r.id)));
    if (cur.data.length < 1000) break;
  }
  if (gone.length > 0 && !process.argv.includes(`--delete=${gone.length}`)) {
    console.error(`✘ ファイルに無い問題が ${gone.length} 問、本番から消えるので止まりました。`);
    for (const t of topics) { const n = gone.filter((r) => r.topic_id === t).length; if (n) console.error(`   ${String(n).padStart(3)}  ${t}`); }
    console.error(`   足す・直すだけなら --replace を外す。消してよければ --delete=${gone.length} を付ける。`);
    process.exit(1);
  }
}

const up = await sb.from("grammar_drills").upsert(rows, { onConflict: "id" });
if (up.error) { console.error("✘ upsert失敗:", up.error.message); process.exit(1); }
if (gone.length > 0) {
  const del = await sb.from("grammar_drills").delete().in("id", gone.map((r) => r.id));
  if (del.error) { console.error("✘ delete失敗:", del.error.message); process.exit(1); }
}

// 検証
const { data, error } = await sb
  .from("grammar_drills")
  .select("topic_id")
  .in("topic_id", topics);
if (error) { console.error("✘ 検証失敗:", error.message); process.exit(1); }
const counts = {};
for (const r of data) counts[r.topic_id] = (counts[r.topic_id] ?? 0) + 1;
console.log("✓ 投入完了:");
for (const t of topics.sort()) console.log(`   ${String(counts[t] ?? 0).padStart(2)}  ${t}`);
