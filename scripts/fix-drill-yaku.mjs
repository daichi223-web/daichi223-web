// 文法ドリルの解説の「訳」が、前後の文の訳になっていた問題を直す（2026-12-30、u106「年も返りぬ」の指摘から）。
// explanation だけを、本番の値が old と同じときに限って new に替える。ほかの列と、すでに手が入った問題には触らない。
//   確かめる: node --env-file=.env.local scripts/fix-drill-yaku.mjs
//   直す:     node --env-file=.env.local scripts/fix-drill-yaku.mjs --apply
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) {
  console.error("✘ SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY が未設定。`--env-file=.env.local` を付けて実行してください。");
  process.exit(1);
}
const apply = process.argv.includes("--apply");
const fixes = JSON.parse(await readFile(new URL("../supabase/seeds/fix-drill-yaku.json", import.meta.url), "utf-8"));
const sb = createClient(url, key, { auth: { persistSession: false } });

const { data, error } = await sb.from("grammar_drills").select("id,explanation").in("id", fixes.map((f) => f.id));
if (error) { console.error("✘ 読めない:", error.message); process.exit(1); }
const now = new Map(data.map((r) => [r.id, r.explanation]));

let todo = 0, done = 0, skip = 0;
for (const f of fixes) {
  const cur = now.get(f.id);
  if (cur === f.new) { done++; continue; }
  if (cur !== f.old) { skip++; console.log(`- 飛ばす ${f.id}: ${cur === undefined ? "本番に無い" : `本番の解説が元データと違う → ${cur}`}`); continue; }
  todo++;
  if (!apply) { console.log(`・${f.id}\n    前: ${f.old}\n    後: ${f.new}`); continue; }
  const up = await sb.from("grammar_drills").update({ explanation: f.new }).eq("id", f.id).select("id");
  if (up.error || up.data.length !== 1) { console.error(`✘ ${f.id}:`, up.error?.message ?? "更新できない"); process.exit(1); }
}
console.log(`${apply ? "直した" : "直す予定"} ${todo}問／もう直っている ${done}問／飛ばした ${skip}問`);
