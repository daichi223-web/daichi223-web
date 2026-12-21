# ランキング（出世争い）の設計

> **2026-12-09 の変更（ユーザー指示「基本全員参加。匿名で。ニックネームを入れたら名前が変わる」「トップ50」「自分の順位」「出世争いは20〜30くらいと自分の位置」「挑戦単語と今日の復習の下にもう少し大きく」）**：join と参加カードは廃止。登録した生徒は board・progress・update のときに自動で行ができ（`ensureMember`）、ニックネームが無い人は「匿名 N」（同じ学校・学年で参加した順＝`anonNumbers`）。ニックネームは設定で入れる・消すと匿名に戻る。DB は `025_ranking_anonymous.sql`（nickname の not null を外す。024 は本番適用済みなので直さない）。一覧は今週・累計が上位50人（`BOARD_TOP`）、出世争いの名簿は30人（`STAGE_LIST_TOP`）、図は上位10人の薄い線（`CHART_TOP`。角の官職は出さない）＋自分・すぐ上下・好敵手。どのタブも「あなたの順位」を上に出す。端末の鍵は `kobun.ranking.joined` をやめ `kobun.ranking.ineligible`（参加できなかった端末は12時間送らない）。入口は学習履歴の「挑戦単語｜今日の復習」の下の大きなカード（`StatsPage.tsx`）。図（同日、ユーザー「縦は今の最上位の一つ上まで」「官職名出ていいんじゃない？タップしたらその人の今の官職」）＝縦はいちばん上の人の1つ上で止める（行が足りなければ下へだけ足す）。角の官職は自分の線と、タップで選んだ人の線に出す（全員に出すと重なる）。選んだ人は線を太く・ほかを薄くし、図の下に「いま 位・官職・点数」。角の字が線の終わりの名前と重なるときは角の左上へ（`chartLayout` の `focusPid`）。先生（@spec.ed.jp かプロフィールの role が teacher）は見るだけ（2026-12-09 ユーザー決定）＝`api/ranking.ts` の `viewerOf`・board が `status: "viewer"`（自分の学校の参加者のいる学年、`?grade=`）。先生は学年を入れていても参加者にしない。画面は `RankingPage.tsx` の `Viewer`（学年の切り替え・☆と自分の順位なし）。学年が上がったら登録し直す（2026-12-09 ユーザー指示）＝登録の画面 `AccountPage.tsx` に登録済みの生徒向けの「学年・組・番号を登録し直す」（今の値を入れて開く・`registerProfile` で上書き）。ランキングは開いた・進みを送ったときに登録し直した学年へ移る（`api/ranking.ts` の `followSchoolGrade`。移った先に同じニックネームがいれば、ニックネームを外して匿名で移る）。ランキングの画面の下にも案内。登録した生徒は全員並ぶ（2026-12-09 ユーザー指示「参加してなくても匿名のランキングを見せる」「参加を必要としない」「参加は名前（ニックネーム）を出す」）＝板を読むとき、同じ学校・学年の登録済みの生徒（先生・学年の無い人を除く）で行の無い人に匿名の行を作る（`api/ranking.ts` の `backfillMembers`。全プロフィールを復号するので学校|学年ごとに10分に1回）。今週・累計は全員、出世争いは位階の点数が届いた人だけ（`unsynced`・`stagePeopleOf`）。画面の言い方は「全員が匿名で並ぶ・ニックネームを入れると名前を出して参加」。先生の学年の選択は1〜3年をいつも出す。今月・記録・出家（2026-12-09 ユーザー指示「月間も入れて。週間、月間単語上位10名は記録として残しておく」「ランキングから外せるように。生徒が自分で。出家」）＝タブは今週・今月・累計・出世争い（`ranking_correct_counts_v2`）。終わった週・月の上位10人（同数は同順位）を最初に板が読まれたときに決めて残す（`supabase/migrations/026_ranking_month_records.sql`＝`ranking_record_periods`・`ranking_records`・`ranking_window_counts`。本番適用済み。`api/ranking.ts` の `closeRecords`・`readRecords`。11月分から・直近8週と3か月の未決を決める・数えるのは今その学校学年にいる参加者）。名前は見るときの今のニックネーム、出家した人は「出家した人」。出家＝設定の「外れる（出家）」（visible=false。全員並ぶ仕組みより優先）・「ランキングに戻る（還俗）」。出世争いは自分の上20人・下10人、その外は人数だけ（`stageWindow`）。修行の道（2026-12-09 ユーザー指示「出家したらランキングには参加しないで僧侶として出世」「僧侶の身分を調べて」「修行という位置づけに」。表示はランキングの画面だけ＝ユーザー承認）＝出家した人は順位表の代わりに16段の修行の道（`src/lib/shugyo.ts`。得度→受戒→伝灯住位〜大法師位→三会の講師→権律師（法橋）〜大僧正。Web で照合できた段だけ、阿闍梨・内供奉十禅師・已講は未照合なので入れていない。点数は位階と同じ★の合計で、段の境目は `STAGE_MIN_SCORE` から16個選ぶ）・`RankingPage.tsx` の `ShugyoView`・テスト `src/tests/shugyo.test.ts`。出世争いも全員（2026-12-09 ユーザー指示「出世争いも全員」）＝位がまだ届いていない人も無位・0点で並べる（`stagePeopleOf` は廃止）。出家したらホームも修行の段（2026-12-09 ユーザー指示「修行の段もホームに出して。出家するボタンをランキングのところに。出家したら修行の段に変更する」）＝端末の印 `kobun.ranking.shukke`（`src/lib/shugyo.ts` の `readShukke`・`writeShukke`・`useShukke`。RankingPage が板を読んだとき・出家／還俗のときに書く）。ホーム `HomeReiwa.tsx` の Today's Quest と学習履歴の `NobleStatusBar.tsx` は、印があれば肖像の代わりに「僧」・修行の段・次の段の進み（`shugyoProgress`）。出家中は位階の昇進のお祝いを出さない（記録はする）。ランキングの画面のタブの上に「🪷 出家する」（確かめの窓のあと）。学習履歴の位階の欄（`NobleStatsDashboard.tsx`・掛軸）は変えていない。読み込みを速く（2026-12-09 ユーザー「ランキングの読み込みに時間がかかる」）＝前に読んだ板をすぐ出し裏で読み直す（`kobun.ranking.boardCache`・`readBoardCache`。ログアウトで消す＝`auth.ts`）／進みの送信と板の読み込みを同時に／サーバーで正解数・記録・昇進を同時に読む／全員並べる処理は行の無い人だけ復号し全学年を一度に／部分索引 `supabase/migrations/027_ranking_counts_index.sql`（本番適用済み。正解数の関数 1年331人で 冷えた最初 約8.7秒・温まって約0.17秒 → 約0.04秒）。位の推定（2026-12-09 ユーザー指摘「人数少なくない？」＝1年331人のうち位が届いたのは4人→おすすめを承認）＝位が届いていない人（progress_at が null）だけ、DB の word_stats・srs_state から端末と同じ決まりで★を出す（`supabase/migrations/028_ranking_estimate.sql`＝`ranking_word_groups`（qid→語 1〜330、kobunQ.v2.slim.json から生成）・`ranking_estimate_scores`・`ranking_set_estimates`。記述・多義語の正解回数は端末にしか無いので1語★5まで＝低めに出る）。`api/ranking.ts` の `estimateUnsynced`（学校|学年ごと10分に1回）。画面は「（推定）」。届いた4人で照合＝端末649/推定625・198/196・137/137・20/20。名前を「みんなの頑張り」に（2026-12-09 ユーザー「ランキングというネーミングは悪いな」→選択。画面の見出し・学習履歴の入口・案内の文・教員画面のタブ。URL `/ranking` とコードの名前はそのまま）。以下の本文には変更前の記述が残っている。**出家と修行の道の今の形は §7**（上の段落の16段の並びと、設定からの出家は古い）。


2026-12-09 作成。生徒の要望「ほかのみんなの学習状況や位を見られるように。競うものがあるとモチベになる」に、教員（ユーザー）が決めた形で応える。

## 1. 決めたこと（ユーザー決定）

| 項目 | 決定 |
|---|---|
| 表示名 | ニックネーム（生徒が自由に決める）。出たくない生徒は出ない。先生が教員画面から不適切なものを非表示にできる |
| 比べる範囲 | 同じ学校・同じ学年 |
| ボード | 今週の正解数（月曜0時 JST で区切る）／累計の正解数／出世争い（位階） |
| 出世争いの図 | 国語便覧「貴族の出世の例」の形：縦＝位階（上が正一位）、横＝日付、昇進ごとの階段の線。線は 自分（太線）＋すぐ上＋すぐ下＋自分で選んだ好敵手（最大2人）。昇進の角にそのとき名乗った官職を小さく縦書き。追い越しは「○○が△△を追い越した」。帯の色は 四位以上＝黒・五位＝緋・六位以下＝縹 |
| 図の下 | 任官の名簿（位の高い順。同じ位は点数順。ニックネーム・位・官職）と「今週の除目」（「○○、従五位下に叙す（少納言）」） |
| 位階の点数 | 端末の点数を送り、サーバーが上限を検査して最高値を保つ（★の条件の一部＝多義語・記述の正解回数は端末にしかないため。ホームの表示と一致させる）。上限 = min(3960, 12 × word_stats で correct>0 の qid の数) |
| 正解数 | learning_events の action='answer' かつ correct=true。「もう一度」の再出題（単語 ctx.retry・ドリル ctx.role=retry）は数えない |

## 2. 表（`supabase/migrations/024_ranking.sql`）

- `ranking_members`：user_id（PK・auth.users を on delete cascade）、pid（画面に出す公開 ID）、nickname（1〜12字）、nickname_key（重複判定用）、visible、hidden_by_teacher、school（学校コード）、grade、rank_score（0〜3960）、stage_n、post（30字まで）、progress_at（送りすぎ対策）、created_at、updated_at。
  一意：(school, grade, nickname_key)。
- `ranking_promotions`：user_id（ranking_members を on delete cascade）、stage_n、post、at。一意：(user_id, stage_n)＝段ごとに最初に届いた1行。
- 関数 `ranking_correct_counts(p_users text[], p_week_start timestamptz)` → (user_id, week, total)。生徒の絞り込みは `user_id in (select unnest(p_users))`（023 の教訓）。
- 関数 `ranking_score_cap(p_user text)` → int。
- RLS 有効・policy なし・anon/authenticated から revoke。関数は service_role だけ実行できる。
- 個人情報：メール・組・番号は持たない。学校コードと学年だけを、参加時・更新時に本人の profiles 行から復号して平文で持つ。

**適用**：`supabase db query --linked -f supabase/migrations/024_ranking.sql`（db push は使わない）。2026-12-09 時点では未適用。流すまで /api/ranking は 500 になる。

## 3. API

### 生徒用 `api/ranking.ts`（関数1本。action で分ける）

| 呼び方 | 中身 |
|---|---|
| GET `?action=board` | 未参加なら `not-joined`（登録していない・お試し・学年の無い人は `ineligible`）。参加済みなら、本人の行の学校・学年で visible かつ先生が非表示にしていない人（自分は常に入る）を返す。各人 `{ pid, nickname, stageN, score, post, week, total, promotions: [[段, 時刻, 官職]] }`、`me`（visible・hiddenByTeacher つき）、`weekStart`。user_id は返さない |
| POST `join { nickname }` | 匿名・profiles の無い人・学年の無い人は 403。ニックネームの検査と重複の確認（同じ学校・学年。大小・全半角・空白を同一視）。すでに行があればニックネームを変えて「出る」に戻す |
| POST `update { nickname?, visible? }` | ニックネームの変更・出る／出ない。学校・学年も取り直す |
| POST `progress { score, stageN, post, history? }` | score を上限で切り詰めて最高値を保つ。段はサーバーで `effectiveStage(score)` から出し直す（端末の stageN は使わない）。官職はその段で名乗れるものだけ（外れたら既定）。まだ記録の無い段の昇進を ranking_promotions に入れる（history の時刻は 2025-04-01〜今だけ使い、無ければ「より上の段の時刻」か今）。同じ人は20秒に1回（429） |

- 入力検査の純関数は `api/_rankingInput.ts`、画面と共通の決まり（ニックネームの検査・NG 語・週の始まり）は `src/lib/rankingRules.ts`（import なしの純関数。api から `../src/lib/rankingRules.js` で読む）。
- 位階の判定は `src/lib/nobleData.ts` を api から直接 import する（`import type` だけなので Vercel の関数でも読める）。官職の候補は `src/lib/kanshokuData.ts`（受領の「国名＋守／介」は形と段で判定。国の一覧は kanshoku.ts にあり react を読むので api では使わない）。
- 正解数は `ranking_correct_counts` を呼び、関数インスタンスのメモリに「学校|学年|週の始まり」ごと60秒覚える（新しく参加した人がいれば数え直す）。
- 関数の数：api 直下の非 `_` ファイルは 8→9本（Vercel Hobby の上限は12本）。

### 教員用（`api/teacher.ts` の ROUTES）

- `listRankingMembers`（`api/_teacher_ranking.ts`）：年・組・番号（`_usageIdentity.ts` の loadIdentities）とニックネーム・位・官職・点数・visible・hidden_by_teacher。
- `setRankingHidden { pid, hidden }`。
- `resetRankingNickname { pid, nickname }`（2026-12-22）：ふさわしくないニックネームを外して匿名（「匿名 N」）に戻す。生徒は一覧に残る。`nickname` は先生の画面に出ていた名前で、本人がもう変えていたら 409 で外さない。外した時刻 `nickname_reset_at` と名前の鍵の並び `nickname_reset_keys`（新しい20個まで。`supabase/migrations/034_ranking_nickname_reset.sql`）を残す。本人の板には `me.nicknameReset` が付き、「先生があなたのニックネームを外しました。ほかの名前を入れ直せます」と出る。本人は外された名前と同じ名前（大小・全半角・空白・かな／カナ・記号・長音のちがいを含む＝`_rankingInput.ts` の `isResetName`）を入れ直せない。字を足した名前や言い換えは通るので、くり返すときは非表示を使う。だれが・どの名前を外したかは残さず、取り消しは無い。
- 画面 = 教員画面のタブ「ランキング」（`src/components/teacher/RankingTab.tsx`）。

## 4. 画面

- `/ranking`（`src/pages/RankingPage.tsx`、lazy）。入口は学習履歴の位階の欄（`NobleStatsDashboard.tsx` の官職の行の下）に1行。ホーム（HomeReiwa）の見た目は変えていない。
- 未登録・お試し：「登録した生徒だけが参加できます」。未参加：参加カード（注意書き3つ）。参加済み：タブ「今週」「累計」「出世争い」。一覧は上位30人＋自分（離れていれば ⋮ で区切る）。各行に好敵手の☆（2人まで。端末に保存）。
- 出世争い：図（SVG。位の列は固定、図は横に送れる。開いたときは右端＝今）、追い越しの一言（新しい3件）、任官の名簿、今週の除目。設定：ニックネームを変える・出る／出ない。
- 純関数は `src/lib/ranking.ts`（並べ替えと同順位 1,2,2,4／すぐ上・すぐ下／追い越し／今週の除目／図の座標）。テスト `src/tests/ranking.test.ts`。

### 進みの送信

- 位階の点数を計算している3か所（`HomeReiwa.tsx`・`NobleStatusBar.tsx`・`NobleStatsDashboard.tsx` の recordPromotion の隣）で `maybeSyncRankingProgress(score)`。参加している端末（`kobun.ranking.joined`）だけ送る。
- 段が上がったらすぐ、そうでなければ5分に1回まで。前に送った点数より低いとき（読み込み途中など）・何も変わっていないときは送らない。最後に送った値は `kobun.ranking.sync`。
- 参加した直後に端末の昇進の記録（readPromotionHistory）を1回送る（官職はその段で今選んでいるもの＝displayPost）。
- 失敗しても画面は止めない（投げない）。

## 5. 不正への考え方

- 位階の点数は端末の計算を信じる部分がある（多義語・記述の正解回数が端末にしかないため）。上限（12 × 正解したことのある qid の数）で大きな水増しは防ぐが、上限の範囲での水増しは防げない。最高値を保つので、端末を消しても下がらない。
- 正解数はサーバーの learning_events から数えるので、端末からは直接いじれない（ただし learning_events は本人が insert できる表なので、API を直接叩けば正解の行を足せる。今は検出していない）。
- ニックネームは NFKC・制御文字・URL らしさ・小さな NG 語表で機械的に弾き、足りない分は先生の非表示で補う。
- 返すのは pid・ニックネーム・位・点数・官職・正解数だけ。

## 6. 未決・課題

- 024 の本番適用・デプロイ・実機での確認（手元は仮の接続先と作った板のデータで撮影しただけ）。
- 累計の正解数の集計は学年の全員の learning_events を数える。人数と記録が増えて遅くなったら、日ごとの集計表に切り替える。
- 学年が上がったとき（4月）にプロフィールの学年が変わると、次に進みを送った時点で新しい学年の板に移る。移った先に同じニックネームがいれば、元の学年に残る（409 を避けるため）。年度替わりの扱いは未決。
- 「やめる」（行の削除）は作っていない。出ない（visible=false）で代える。
- NG 語の表は小さい（docs と `rankingRules.ts` の NG_WORDS）。必要に応じて先生と足す。
- 教員（学年の無い登録）は参加できない。

## 7. 出家と修行の道（2026-12-17 時点の形）

出家した人（`ranking_members.visible = false`）は順位表に並ばず、16段の修行の道を進む。出家・還俗は本人だけができる（先生は戻さない）。先生の非表示（`hidden_by_teacher`）は別の印で、出家しているかどうかには影響しない。

### 決まり

- 段 = min(単語の点数で届く段, やり遂げた修行の数 + 1)。点数は位階と同じ★の合計（`src/lib/shugyo.ts` の `shugyoStepOf`・`nextShugyo`）。どちらが足りないかは画面の「次の段に上がるには」に出す。
- 修行は自分で選ぶ（`src/lib/gyo.ts` の `GYO`）。同じものを何度選んでもよい。選べるのは次の段に修行が要るときだけで、先にためられない。

| 修行 | やり遂げる条件 |
|---|---|
| 安居（あんご） | 1日10問以上答えた日が5日（何の問題でもよい。その日のうちでも、選んでからの10問で1日） |
| 竪義（りゅうぎ） | 挑んでから答える10問で8問以上正解。落第したら次の10問で受け直し |
| 読経（どきょう） | 教材の読解テストで15問正解 |
| 写経（しゃきょう） | 単語クイズの「意味を書いて答える」で10問正解（多義語モードの記述も数える。ボタン `/?mode=word&type=meaning-writing` は、その回だけ記述で始める。ホームに戻れば、端末に覚えた形式） |

- 数えるのは選んだあとの答えだけ（`learningEvents.ts` の `logEvent` から `noteGyoAnswer`）。解説を見たあとの答え直し（「もう一度」。印は画面ごとに違う＝`isRepeat`）は、竪義・読経・写経には数えない。途中で替えると、その修行の進みは消える。やり遂げた数は消えない。
- この仕組みより前から出家していた人は、点数で上がっていた段の分を `mae` として認める（段を下げないため）。**決めるのはサーバーで1度だけ**（`api/ranking.ts` の `shugyoOf`。控えの無い出家の人が、はじめて板か集計を読んだとき、`rank_score` から）。端末ごとに決めると、点数の低い端末を先に開いた人の段が下がる。新しく出家する人には、出家のときに空の控えを作り、前からの人と見分ける（`beginShugyo`）。
- 日数・問題数はゲームの決まりで、史料には無い。名前と中身の根拠は `gyo.ts` の先頭の注。

### 記録

- 端末 `kobun.shugyo.gyo`（`gyo.ts` の `GyoState`）。サーバーの控え `ranking_members.shugyo`（`GyoReport`＝番号・いまの修行と進み・安居の最後に答えた日とその日の問題数・やり遂げた数。`supabase/migrations/031_ranking_shugyo.sql`）と違うときだけ送る（`maybeSyncShugyo` → POST `shugyo`。修行が進んだ答えのたびにどの画面からでも＝`learningEvents.ts`、ほかにホーム・修行の道・ログアウトの前）。段と点数は送らない（端末ごとに違うので、教員の表はサーバーの点数から出す）。
- 合わせ方（サーバーの `mergeShugyo` と端末の `mergeSaved` で同じ）：やり遂げた数は種類ごとに大きい方。いまの修行と進みは、進んでいる方＝番号 `rev`（修行が1つ進むたび・選ぶたびに1つ増える。**関係のない答えでは増やさない**＝ほかの問題をたくさん解いた端末が、もう1台の修行を消さないように）の大きい方、同じなら安居のその日の問題数が新しい方（比べ方は `src/lib/gyoAhead.ts` を端末とサーバーで共用）。これで、古いままの端末を開いても、もう1台で進めた分は消えない。`mae` はサーバーの数。board の `me` と summary が、出家している本人にだけ控えを返す。
- 端末に記録が無いあいだ（控えが届く前）は、点数の段を仮に見せるだけで、覚えない・送らない・数えない（`useGyo`）。
- 031 が無くても画面は動く（控えが残らないだけ）。控えが一時的に読めないときは、「無い」と取り違えないようにエラーにする。
- 端末の記録は、ログアウト（送っていない進みを先に控える。待つのは3秒まで）・別の人のログイン・登録で消す（共用の端末で次の人に引き継がない。`auth.ts` の `clearRankingLocal`）。ログインのあとは、出家の印と控えをすぐ読む（`loadShukke`。ホームを通らずに問題へ入っても数えられるように）。

### 画面

- 入口は1つずつ：出家 = みんなの頑張りの「🪷 出家する」、還俗 = 修行の道の下の「みんなの頑張りに戻る（還俗）」（`components/ranking/ShukkeButtons.tsx`。どちらも確認の窓）。設定はニックネームだけ。
- 修行の道 = `components/ranking/ShugyoView.tsx`（`/ranking` の中身。遅延ロード）：いまの段と師の言葉 → 次の段に上がるには（点数と修行）→ 山道と今の六時 → わが寺 → 還俗と「修行の道について」。部品は `ShugyoParts.tsx`・`TeraPicture.tsx`。
- ホームと学習履歴の小さい欄は `shugyoProgress`：点数が足りないあいだは点数の進み、点数が足りて修行だけが残れば「写経 6/10」「修行がまだ」。学習履歴の入口は「修行の道」に変わり、官職と次の昇進は出さない（掛軸の絵と位は残る）。
- 都の地図では家の代わりに寺に住む（`src/lib/miyako/tera.ts`）。
- 絵（2026-12-20）：いまの段の僧の肖像5枚・4つの修行の絵・山の昼と夜。対応は `src/lib/shugyoArt.ts`、原本と作り直しは `assets-src/shugyo/`。段が上がって前の姿に戻ることは無い。朝と夕は昼の山に色を重ねる。読めない絵は出さない。

### 教員

- 教員管理画面の「みんなの頑張り」→「出家」の表（`components/teacher/RankingTab.tsx`）= だれが、どの段で、どんな修行をしていて、何をやり遂げたか（決まりは `shugyo.ts` の `savedDone`・`gyoNowOf`）。「済んだ（点数待ち）」＝次の段の修行は終わっていて点数だけが足りない。「まだ届いていない」＝その生徒の端末がまだ送っていない。
- `/ranking` と `/kyoto` で、出家した生徒の画面を見本で見られる（先生の点数で出す。選んだ修行は残らない）。
