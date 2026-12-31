# 清涼殿・東三条殿を歩く（先生だけ。2026-12-30）

ユーザー指示「直接リンクは張らないで、教員だけが見られるところに内裏、東三条院を歩くをプッシュして」。同じ日に「管理画面にリンクを入れたい」。

- 画面：`/teacher/aruku`（一覧）・`/teacher/aruku/seiryoden`・`/teacher/aruku/higashisanjo`。**リンクは管理画面（`/teacher`）の上の段にだけ置く。生徒の画面には置かない**（`src/tests/aruku.test.ts` が見張る）。教員ログインが無ければログインの欄を出す
- 中身：1つの HTML を、API（`/api/teacher?action=aruku`）が先生のログインを確かめてから 3MB ずつ返し、画面がページそのものと入れ替えて出す（`src/lib/aruku.ts` の `arukuDasu`。枠（iframe）に入れると、iPhone で横に回したあとに触れた位置がずれることがあるので、2026-12-31 にやめた）。作品の上の帯（`#bar`）の左はしに、`arukuDasu` が「戻る」を足す（一覧へ。作品の側には無い）。全校の人と、招待された学校の先生の両方が見られる
- **このリポジトリは公開なので、HTML そのものはコミットしない**。`aruku/*.bin`（暗号化したもの）だけを置く。包むのは公開鍵 `aruku/public-key.txt` だけでできる。ひらく鍵は Vercel の環境変数 `ARUKU_KEY` にだけある（控えは無い。なくしたら作り直して、2つとも入れ直す）
- もとのプログラムと、組み立て方は、非公開のリポジトリ `daichi223-web/heian-aruku`

## 新しい版を入れる

```
npx tsx scripts/aruku-ireru.ts seiryoden <seiryoden-aruku.html のパス>
npx tsx scripts/aruku-ireru.ts seiryoden-jibun <seiryoden-aruku.html のパス>   # 試作
npx tsx scripts/aruku-ireru.ts higashisanjo <shinden-aruku.html のパス>
npx vitest run src/tests/aruku.test.ts
```

`aruku/` をコミットして push すると出る。1回で約7MB 増えるので、区切りのよい版だけを入れる。

試作「内裏を、自分のキャラで歩く」（`seiryoden-jibun`）は、heian-aruku の枝 `jibun-kyara` から出している（2026-12-31 ユーザー承認の例外。ふだんは `main` に入れた版だけを出す）。本番の版に入れたら、この項目は外す。

## 公開したあとの確かめ

ログインなしで `/api/teacher?action=aruku` を開くと 401 で `{"error":"unauthorized","junbi":true}` が返る。`junbi` が false なら、鍵（`ARUKU_KEY`）かファイルがそろっていない。

ファイル：`api/{_teacher_aruku,_arukuFile}.ts`・`src/lib/aruku.ts`・`src/pages/ArukuPage.tsx`・`scripts/aruku-{ireru.ts,kagi.mjs}`・`vercel.json` の `functions`（`api/teacher.ts` にだけ `aruku/**` を付ける）
