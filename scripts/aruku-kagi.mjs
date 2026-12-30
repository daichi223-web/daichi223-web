// 「歩く」（docs/aruku.md）の鍵を作り直す。公開鍵は aruku/public-key.txt に書き、ひらく鍵は標準出力へだけ出す（画面に出さず、そのまま Vercel へ渡す）。
//   node scripts/aruku-kagi.mjs | vercel env add ARUKU_KEY production,preview --project kobun-tan --sensitive --force
// 作り直したら、aruku-ireru.ts で2つとも入れ直す（前の鍵で包んだものは開けなくなる）。
import { generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";
if (process.stdout.isTTY) throw new Error("ひらく鍵を画面に出さないため、パイプで渡してください");
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 3072 });
writeFileSync(new URL("../aruku/public-key.txt", import.meta.url), publicKey.export({ format: "pem", type: "spki" }));
process.stdout.write(privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"));
