// 架空の接続先でビルドする：node _hikitsugi/build.mjs <作業ツリー> <出力名> [touroku] [public]
//   出力は $KURABE_OUT（無ければ ~/kurabe）の _dist/<出力名> に入る。本番の値は使わない
//   touroku … 本番と同じ「登録必須」の設定にする（本番との突き合わせ用）。付けなければ、画面の比べ用
//   public  … public/ も写す（画面を動かすとき）。付けなければ、JS と CSS だけ
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const [tree, out, ...opt] = process.argv.slice(2)
if (!tree || !out || !existsSync(path.join(tree, 'package.json'))) {
  console.error('使い方：node _hikitsugi/build.mjs <作業ツリー> <出力名> [touroku] [public]')
  process.exit(1)
}
const outDir = path.join(path.resolve(process.env.KURABE_OUT || path.join(os.homedir(), 'kurabe')), '_dist', out)
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:9'
process.env.VITE_SUPABASE_ANON_KEY = 'dummy-key-for-test'
if (opt.includes('touroku')) process.env.VITE_AUTH_REQUIRED = '1'
else delete process.env.VITE_AUTH_REQUIRED
process.chdir(tree)
const req = createRequire(path.join(process.cwd(), 'package.json'))
const vite = await import(pathToFileURL(path.join(path.dirname(req.resolve('vite/package.json')), 'dist/node/index.js')).href)
const t = Date.now()
await vite.build({ root: process.cwd(), logLevel: 'error', build: { outDir, emptyOutDir: true, copyPublicDir: opt.includes('public') } })
console.log(`できた ${outDir}（${Math.round((Date.now() - t) / 1000)}秒）`)
