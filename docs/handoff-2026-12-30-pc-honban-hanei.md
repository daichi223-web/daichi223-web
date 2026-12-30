# PC版 Claude Code への指示：称号・二つ名・ドリルの訳を本番に反映する（2026-12-30）

この1枚だけ読めば始められる。クラウド版には本番のデータベースの接続情報が無いので、残りを PC で行う。
**下の「やること」1〜3 は、ユーザーが実行を頼んだもの。** 書いていない変更（ほかの表・列・問題）はしない。

## いまの状態

- プログラムは main に入り、本番に反映済み（`f41e5d3b`）。称号（バッジ）は全員「おまかせ」で出る。
- データベースの反映がまだ。そのため、称号の選び直しと二つ名は、選ぶと「まだ使えません」と出る。文法ドリル39問の訳は、本番では古いまま。
- ログインしてランキングの画面を見る確認は、まだだれもしていない。

## 始める前に

- 作業ツリーは CODEX と共有している。手元の変更を消さない（`git reset`・`git checkout .`・`git stash` をしない）。
- 要るファイルは main に入っている：`supabase/migrations/035_ranking_badge.sql`・`036_ranking_futatsuna.sql`・`scripts/fix-drill-yaku.mjs`・`supabase/seeds/fix-drill-yaku.json`。手元に無ければ `git pull --ff-only origin main`。手元の変更とぶつかって取り込めないときは、止めてユーザーに知らせる。
- `supabase projects list` で、つながっている先が古文単の本番かを確かめる。違えば止めて知らせる。
- 接続キーの値を、画面・記録・コミットに出さない。

## やること

### 1. 称号の選び直し（列 `badge` を足す）

```
supabase db query --linked -f supabase/migrations/035_ranking_badge.sql
```

### 2. 二つ名（列 `futatsuna` を足す）

```
supabase db query --linked -f supabase/migrations/036_ranking_futatsuna.sql
```

`db push` は使わない。1と2は列を1つずつ足すだけで、今あるデータは変わらない。もう一度流しても同じ。

列ができたかの確認（2行出ればよい）：

```sql
select column_name from information_schema.columns
where table_name = 'ranking_members' and column_name in ('badge', 'futatsuna');
```

### 3. 文法ドリル39問の訳

```
node --env-file=.env.local scripts/fix-drill-yaku.mjs
node --env-file=.env.local scripts/fix-drill-yaku.mjs --apply
node --env-file=.env.local scripts/fix-drill-yaku.mjs
```

1回目は確認だけ、2回目で直し、3回目で結果を見る。3回目に「もう直っている 39問」と出れば終わり。

- 「飛ばす」と出た問題は、本番の解説が元データと違う（すでに手直しされている）もの。**上書きせず**、問題の id と本番の今の解説をユーザーに知らせる。
- `scripts/apply-drills.mjs` で seed を流し直さない（本番で直したほかの列まで戻るおそれがある）。

### うまくいかないとき

上のコマンドが使えなければ、`supabase/honban-hanei-2026-12-30.sql` に1〜3をまとめてある（このファイルと同じブランチ）。Supabase の SQL Editor に全文を貼って実行する。最後の `naotta` が39なら、39問とも直っている。

## 終わったあとの確認

ログインできるブラウザがあれば、本番の `/ranking` を見る。無ければ、ユーザーに見てもらう。生徒のアカウントの設定を、確認のために勝手に変えない。

- 長いニックネームの横でも、称号の札が読めるか（切れて見えなくなっていないか）
- 設定で二つ名を決めると、「今週」のタブで名前の下に出るか
- 先週の記録に「名勝負」の印が付いているか（条件：1位が1500問以上で、1位との差が3%以内の人が2人以上）
- 文法ドリル `joshi-fuku-kakari-u106`「年も返りぬ。」の訳が「年も改まった（新年になった）。」か

直す所が見つかったら、直す前にユーザーに案を見せる。

## ユーザーへの報告

- 1〜3 がそれぞれ済んだか、飛ばした問題の id、画面の確認の結果（見ていないものは「見ていない」）。
- 教員画面の「要望」で「対応済み」にしてよいもの：「年も返りぬ」（3のあと）・「はつ」（もう直っている）・ランキングの報酬（1と2のあと）。押すのはユーザー。

済んだら `CLAUDE.md` と `docs/ranking-design.md` にある 035・036 の「未適用」「流すまで」の記述を、適用済みに直す。commit・push はユーザーの承認を得てから（main への push は本番に自動で反映される）。

## 参考

- 称号・二つ名の決まり：`docs/ranking-design.md` の「称号」「二つ名」。コードは `src/lib/rankingBadges.ts`・`src/lib/rankingFutatsuna.ts`
- テストは2件が失敗するが、この作業の前から：`src/tests/todayGrammar.test.ts` の (d)、`src/tests/kotei/ninka.test.ts` の「操作の数」
