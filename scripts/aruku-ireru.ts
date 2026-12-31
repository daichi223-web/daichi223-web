// 「清涼殿・東三条殿を歩く」（docs/aruku.md）の新しい版を、暗号化して aruku/ に入れる。
//   npx tsx scripts/aruku-ireru.ts seiryoden <HTML のパス>
//   npx tsx scripts/aruku-ireru.ts seiryoden-jibun <HTML のパス>   （試作）
//   npx tsx scripts/aruku-ireru.ts higashisanjo <HTML のパス>
// 公開鍵だけで包めるので、秘密の鍵は要らない。HTML そのものはコミットしない（リポジトリは公開）。
import { readFileSync, writeFileSync } from "node:fs";
import { sha256, tsutsumu } from "../api/_arukuFile";
import type { ArukuEntry } from "../api/_teacher_aruku";

const NA: Record<string, string> = { seiryoden: "内裏（清涼殿）を歩く", "seiryoden-jibun": "内裏を、自分のキャラで歩く（試作）", higashisanjo: "東三条殿を歩く" };
const [id, file] = process.argv.slice(2);
if (!NA[id] || !file) throw new Error(`使い方: npx tsx scripts/aruku-ireru.ts ${Object.keys(NA).join("|")} <HTML のパス>`);

const html = readFileSync(file);
const s = html.toString("latin1");
if (!/^<!doctype html>/i.test(s)) throw new Error("HTML ではない");
if (/[A-Za-z]:[\\/](?:Users|A2A)[\\/]|file:\/\/\/[A-Za-z]:|[\w.+-]+@[\w-]+\.[\w.]*(?:jp|com)\b/.test(s)) throw new Error("PC のパスかメールアドレスが入っている");

const oku = (f: string) => new URL(`../aruku/${f}`, import.meta.url);
let list: ArukuEntry[] = [];
try {
  list = JSON.parse(readFileSync(oku("ichiran.json"), "utf8"));
} catch {
  // はじめて入れるとき
}
const entry: ArukuEntry = { id, na: NA[id], sha256: sha256(html), bytes: html.length };
const bin = tsutsumu(html, readFileSync(oku("public-key.txt"), "utf8"));
writeFileSync(oku(`${id}.bin`), bin);
const jun = Object.keys(NA);
writeFileSync(oku("ichiran.json"), JSON.stringify([...list.filter((e) => e.id !== id), entry].sort((a, b) => jun.indexOf(a.id) - jun.indexOf(b.id)), null, 2) + "\n");
console.log(`${NA[id]}：${html.length} → ${bin.length} バイト`);
