# 清涼殿・東三条殿を歩く（先生だけ。2026-12-30）

ユーザー指示「直接リンクは張らないで、教員だけが見られるところに内裏、東三条院を歩くをプッシュして」。同じ日に「管理画面にリンクを入れたい」。

- 画面：`/teacher/aruku`（一覧）・`/teacher/aruku/seiryoden`・`/teacher/aruku/higashisanjo`。**リンクは管理画面（`/teacher`）の上の段にだけ置く。生徒の画面には置かない**（`src/tests/aruku.test.ts` が見張る）。例外は、下の「都の地図とのつなぎ」の入口だけ。教員ログインが無ければログインの欄を出す
- 中身：1つの HTML を、API（`/api/teacher?action=aruku`）が先生のログインを確かめてから 3MB ずつ返し、画面がページそのものと入れ替えて出す（`src/lib/aruku.ts` の `arukuDasu`。枠（iframe）に入れると、iPhone で横に回したあとに触れた位置がずれることがあるので、2026-12-31 にやめた）。作品の上の帯（`#bar`）の左はしに、`arukuDasu` が「戻る」を足す（一覧へ。作品の側には無い）。全校の人と、招待された学校の先生の両方が見られる
- **このリポジトリは公開なので、HTML そのものはコミットしない**。`aruku/*.bin`（暗号化したもの）だけを置く。包むのは公開鍵 `aruku/public-key.txt` だけでできる。ひらく鍵は Vercel の環境変数 `ARUKU_KEY` にだけある（控えは無い。なくしたら作り直して、2つとも入れ直す）
- もとのプログラムと、組み立て方は、非公開のリポジトリ `daichi223-web/heian-aruku`

## 都の地図とのつなぎ

2027-01-01 ユーザー指示「朱雀大路を内裏側、朱雀門側から少し歩くとみんなの平安京につながれば良い」。

- 作品から地図へ：朱雀門を出て大路を南へ100mほど歩くと、作品が「みんなの平安京へ」のボタンを出す。行き先は `arukuDasu` が `window.arukuMiyako` で渡す（`/kyoto`）。作品の側は、これが無ければボタンを出さない
- 地図から作品へ：平安京の「朱雀大路」「大内裏」「内裏」「東三条殿」の札に「ここを歩く」を出す（`MIYAKO_IRIGUCHI`）。**先生のログイン（`hasAdminSession()`）があるときだけ**で、生徒の地図には出ない。`?kara=miyako` が付いていると、作品の「戻る」は地図へ帰る。`&basho=m:suzakuoji` は、朱雀門の前から歩き始める印
- 生徒に見せるときは、ここの条件と、API の先生の確かめ（`api/_teacher_aruku.ts`）の両方を変える

## 賜り物（場面の品）

クエストで場面を読み解くと、場面の品物をもらえる（2027-01-01 ユーザー指示「アイテムはこういうイベントに紐付けてもらえるようにしたい」）。古文単の都の地図の「賜り物の棚」に出る。

- 渡すのは作品の側（このページは古文単と同じ origin で開く）。`localStorage` の `kobun.tamawari.items` に `{"kaishi":"2027-01-01"}`（id と、もらった日 `YYYY-MM-DD`）の形で直接書く。古文単の側は読むだけ
- 書くときは、いまの値を読んで足す。ほかの id は消さず、もう持っている物の日付は変えない
- id は `senji`（宣旨）・`kezurikuzu`（削り屑）・`kaishi`（懐紙）・`momonohana`（桃の花）・`kawarake`（土器のかけら）・`kokinshu`（古今集）・`kokiden-no-fumi`（弘徽殿女御の手紙）・`takaie-no-hone`（扇の骨）・`fuji-no-kemuri`（不死の薬と手紙。前の品 `fushi-no-kusuri` とは別の id）。変えない・使い回さない。表は `src/lib/tamawari.ts`（ここに無い id は、書いても棚に出ない）
- 前の32品（単語クイズの正解などで渡していた物）は `src/lib/tamawariMukashi.ts`。いまは渡していない。場面に結びつけるときに `tamawari.ts` へ移す

## 新しい版を入れる

```
npx tsx scripts/aruku-ireru.ts seiryoden <seiryoden-aruku.html のパス>
npx tsx scripts/aruku-ireru.ts higashisanjo <shinden-aruku.html のパス>
npx vitest run src/tests/aruku.test.ts
```

`aruku/` をコミットして push すると出る。1回で約7MB 増えるので、区切りのよい版だけを入れる。

試作だった「内裏を、自分のキャラで歩く」は、2027-01-01 に本番の版へ入れた（ユーザー指示「キャラを動かすを試作ではなくメインにしたい」）。見え方（自分の姿・自分の目）は、作品の設定で替える。

## 公開したあとの確かめ

ログインなしで `/api/teacher?action=aruku` を開くと 401 で `{"error":"unauthorized","junbi":true}` が返る。`junbi` が false なら、鍵（`ARUKU_KEY`）かファイルがそろっていない。

ファイル：`api/{_teacher_aruku,_arukuFile}.ts`・`src/lib/aruku.ts`・`src/pages/ArukuPage.tsx`・`scripts/aruku-{ireru.ts,kagi.mjs}`・`vercel.json` の `functions`（`api/teacher.ts` にだけ `aruku/**` を付ける）
