# 学習データ基本設計 — 単語・文法・教材をクロスで見る

作成 2026-10-04。段階 B・C は 2026-10-05 に本番稼働（DB 適用済み・commit 344b997）。教員画面は 2026-10-08 に「単語と教材」表示（§10.2）を追加。段階 A・D の残り（苦手単語・間違いの傾向・クロス）は未着手

## 1. ねらい

教員画面で次の3つを見られるようにする。

1. 全体の状況（誰がどれだけ使い、どこまで身についているか）
2. 苦手単語と間違いの傾向（何を、どう間違えるか）
3. 領域をまたぐ使われ方（教材・文法を使う人が単語まで行くか、行った語は定着するか）

そのために、単語・文法・教材の利用を **同じ形の記録** にそろえ、今後の分析に使い回せるデータにする。

## 2. 現状（2026-10-04 にコードで確認）

| 領域 | サーバーに残るもの | 残らないもの |
|---|---|---|
| 単語クイズ | 人×語の正誤回数の累計と最終日時（`word_stats`）、復習箱（`srs_state`） | 選んだ選択肢、出題形式、回答ごとの日時 |
| 記述式 | 回答本文を1件ずつ（`answers`） | — |
| 文法道場 | ドリルの正誤累計（`word_stats` に同居）、単元の視聴・到達度（`grammar_topic_progress`） | 選んだ選択肢、本問／補助問／再挑戦の別 |
| 教材（読解） | なし | 開いた教材、タップした語、開いた解説 |

- 選んだ選択肢は記録の直前まで手元にある（`src/App.tsx:1189` の `selectedOption.qid`、`src/components/grammar/DrillSession.tsx:99` の `choice`）が、保存するのは正誤だけ。
- 教材の利用は端末内（localStorage）にだけ残る。`src/lib/kobun/progress.ts` が、開いた教材・見たトークン・語彙解説とヒントを開いた回数を持っている。端末の外に出ないので教員画面からは見えない。
- 期間集計は「期間内に最後に触れた語の累計」での近似になっている（`scripts/usage-aggregate.js` 冒頭の注記）。

## 3. 設計の原則

- **1つの表に、1つの出来事を1行**で追記する。領域ごとに表を分けない。
- **共通の4軸**（誰が・何を・どうした・どこから）を全領域で同じ列に入れる。
- **追記のみ**。生徒側からは書き込みだけでき、読み出し・変更・削除はできない。
- **学習を止めない**。記録は裏で送り、失敗しても学習画面には影響させない。
- **既存の記録はそのまま**。`word_stats`・`srs_state`・`grammar_topic_progress` は学習機能が使っているので変えない。新しい表は分析専用。
- **氏名・メールは入れない**。識別は既存と同じ匿名 ID だけ。

## 4. 表の定義（案）

`supabase/migrations/014_learning_events.sql` として追加する想定。

```sql
create table if not exists learning_events (
  id          bigint generated always as identity primary key,
  user_id     text not null,                 -- auth.uid()::text（既存表と同じ持ち方）
  at          timestamptz not null default now(),
  session_id  text not null,                 -- 端末で起動ごとに作る乱数。流れの復元に使う
  area        text not null check (area in ('vocab','grammar','text')),
  action      text not null check (action in ('answer','view','open')),
  target_type text not null,                 -- §5 の一覧
  target_id   text not null,
  correct     boolean,                       -- answer のみ
  chosen      text,                          -- answer のみ。選んだ選択肢（単語は qid、文法は選択肢の文字列）
  format      text,                          -- 出題形式
  route       text,                          -- どこから来たか
  ctx         jsonb                          -- 補足（提示した選択肢、教材 slug、応答時間 など）
);

create index if not exists idx_le_user_at on learning_events (user_id, at);
create index if not exists idx_le_target  on learning_events (target_type, target_id);
create index if not exists idx_le_at      on learning_events (at);

alter table learning_events enable row level security;
create policy "own_le_insert" on learning_events for insert
  with check (auth.uid()::text = user_id);
-- select / update / delete のポリシーは作らない（教員画面は service_role で読む）
```

あわせて `merge_user_progress`（011）に1行足す。端末統合のとき、匿名側の出来事を登録済みアカウントへ付け替える。

```sql
update learning_events set user_id = to_uid where user_id = from_uid;
```

## 5. 記録する出来事

`action` は3種類だけにする。

| action | 意味 | 例 |
|---|---|---|
| `answer` | 問いに答えた | 単語クイズ、文法ドリル、例文集クイズ |
| `view` | ページや動画を開いた | 教材、読解ガイド、単語カード、文法トピック、講義動画 |
| `open` | 教材の本文中で解説を開いた | 語彙解説、助動詞などのヒント |

### 5.1 出来事の一覧と記録箇所

担当欄は `CLAUDE.md` の並行作業表による。「—」は表に記載がないファイル。

| area | action | target_type : target_id | 追加で残すもの | 記録箇所 | 担当 |
|---|---|---|---|---|---|
| vocab | answer | `word` : qid | chosen=選んだ qid、format=`word`/`polysemy`、ctx.choices | `src/App.tsx:1189` handleAnswer | CODEX |
| vocab | answer | `word` : qid | format=`truefalse`、chosen=`true`/`false` | `src/App.tsx:1215` | CODEX |
| vocab | answer | `word` : qid | format=`writing`、ctx.score | `src/App.tsx:1252` | CODEX |
| vocab | answer | `word` : qid | format=`polysemy` | `src/App.tsx:1401` | CODEX |
| grammar | answer | `drill` : drill.id | chosen=選択肢、format=ドリルの kind、ctx.role=本問/補助/再挑戦 | `src/components/grammar/DrillSession.tsx:99` | CODEX |
| grammar | answer | `drill` : drill.id | 今日の文法のドリルの段は route=`today`（`DrillSession` の省略できる引数 route。省いたときは今までと同じ行。2026-12-14 段階1 W3） | `src/pages/GrammarToday.tsx` → `src/components/grammar/DrillSession.tsx` | — |
| grammar | answer | `aux-meaning` : 語×意味の鍵（例 `jm:mu-1`。組み合わせの問題は最初の部分の鍵） | 助動詞の意味のカード。correct=全部の部分が正しいとき真、chosen=選んだ選択肢、format=`aux-card`、route=`today`／`review`／`text`、ctx.src（drill／manual／auto）・keys・partOk・text・token・no・drill・choices・box（答える前の箱）・first（その回でその鍵の最初の答えか）。srs_state・word_stats には鍵を qid として、その回の最初の答えだけ書く。カードの中のドリルではドリルの id を書かない（2026-12-14 段階1 W3） | `src/components/grammar/AuxCardSession.tsx`（中身は `src/lib/kobun/todayGrammar.ts` の `auxAnswerRecord`） | — |
| grammar | open | `grammar-today` : `today` か `text:<教材ID>` | 今日の文法の1回を始めた。ctx.n（問題数）・drills・aux（2026-12-14 段階1 W3）。2026-12-14 入口の改訂 S2（X2）から、`/read/grammar`（問題の画面＝道場の入口）で1回分を組むたびに送る（開いたとき・「つづける」・範囲を変えたとき）。ctx.range＝その回の範囲（`all`／`units:<はじめの単元>-<おわりの単元>`／`text:<教材ID>`。`src/lib/kobun/dojoRange.ts` の `dojoRangeCtx`）。範囲は端末に覚える（`kobun.dojo.range`）だけで、DB には置かない | `src/pages/GrammarToday.tsx` | — |
| grammar | answer | `reibun` : reibun.id | chosen | `src/pages/ReibunQuiz.tsx:131` | — |
| grammar | answer | `drill` : drill.id | 「先生と学ぶ」の節の問い。ctx.mode=`lesson`、ctx.topic・section・choices（SRS・到達度には入れない。2026-11-15） | `src/components/grammar/LessonSession.tsx` | — |
| grammar | answer | `lesson-q` : 単元ID:節:位置 | 今見せた表・接続の行からの1問。format=`lesson-quick`、ctx.prompt・section・choices | `src/components/grammar/LessonSession.tsx` | — |
| grammar | view | `lesson` : topic_id | ctx.step=`start`（sections）／`done`（correct・answered） | `src/components/grammar/LessonSession.tsx` | — |
| grammar | open | `lesson-section` : 単元ID:見出し | ctx.mode=`explain`／`skip`（分かっている節は問題だけ）、ctx.recommended | `src/components/grammar/LessonSession.tsx` | — |
| grammar | open | `gloss` : 用語 | 「〜って？」で用語の意味を聞いた。ctx.mode=`lesson`、ctx.topic | `src/components/grammar/LessonSession.tsx` | — |
| grammar | view | `video` : topic_id | — | `src/pages/GrammarDojoTopic.tsx:208` | CODEX |
| grammar | view | `topic` : topic_id | 解説の位置（`#kaisetsu`）を開いたときは route=`kaisetsu`（2026-12-27。教材の「文法解説」など） | `src/pages/GrammarDojoTopic.tsx` | CODEX |
| text | view | `text` : slug | ctx.layer | `src/lib/kobun/progress.ts` initProgress / setCurrentLayer | — |
| text | view | `guide` : slug | — | `src/pages/TextGuide.tsx:48` | — |
| text | open | `lemma` : 見出し語 | ctx.text=slug | `src/lib/kobun/progress.ts` recordVocabOpen | — |
| text | open | `token` : tokenId | ctx.text=slug、t=表層、base=基本形、pos=品詞、ref=文法リファレンス | `src/lib/kobun/progress.ts` recordHintOpen（`GrammarPopover.tsx` から） | — |
| vocab | view | `lemma` : 見出し語 | ctx.from=直前の閲覧 | `src/pages/VocabCard.tsx:63` | — |

- **教材の出来事は `progress.ts` の中だけで足せる**。既存の関数が教材 slug・見出し語・トークン ID を引数で受けているので、呼び出し側のファイルを変えずに済む。
- **回答の出来事は CODEX 担当ファイルの変更が要る**。選んだ選択肢は呼び出し側にしかないため。

### 5.2 route（どこから）

単語クイズの回答には、アプリの出題モードをそのまま入れる: `today`（今日の分）／`normal`（範囲指定）／`weak`（苦手）／`srs`（復習）／`focus`（語を絞った出題）。文法の回答は空。ただし今日の文法（2026-12-14）のドリルの段は `today`、助動詞の意味のカードは `today`（今日の文法）／`review`（道場の復習）／`text`（教材で絞る）。

閲覧（`view`）には `route` を使わず、`ctx.from` に「直前に開いていたもの」（例 `text:azuma-kudari`）を自動で入れる。教材→単語カード、単語カード→本文 といった領域をまたぐ流れは、これと `session_id`・時刻の並びでたどる。リンク元の各画面は変更しない。

### 5.3 送り方

新規ファイル `src/lib/learningEvents.ts` に `logEvent()` を1つ置く。

- 端末内にためて、数件ごと・一定秒ごと・画面が隠れたときにまとめて送る。
- 既存の正誤記録と同じく、ブラウザから Supabase へ直接書く。API 関数は増やさない（Vercel Hobby の関数数上限のため）。
- 失敗した分は捨てる。学習画面にエラーを出さない。

## 6. 3領域をつなぐ鍵

クロス集計は、出来事の `target_id` を次の対応で結んで行う。対応表は DB に置かず、今の利用状況画面と同じく、アプリが持っている教材データから引く。

| つなぐもの | 鍵 | 元データ | 確認状況 |
|---|---|---|---|
| 単語の意味 → 見出し語 | qid（`語番号-意味番号`） | 単語データ | 確認済 |
| ドリル → 文法トピック | drill.id → topic_id | `grammar_drills` | 確認済 |
| 教材の語 → 単語クイズ | トークンの baseForm → qid 群 | `src/lib/vocabLookup.ts:40` getQuizQidsForLemma | 関数の存在は確認済。**どの意味（qid）で使われているか**までは結べるか未確認 |
| 教材の助動詞 → 文法トピック | トークンの `grammarRefId` | `public/texts-v3` | `grammarRefId` が道場の topic_id と同じ体系かは未確認 |

教材ごとの「含まれる見出し語・文法項目」の一覧は、スクリプトで生成物として作る（`public/texts-v3` から再生成でき、手で編集しない）。

## 7. 教員画面の構成

| 画面 | 見るもの | 必要なデータ |
|---|---|---|
| **全体** | 利用人数・回答数・正答率、生徒の層（触れた語数×正答率）、番号帯ごとの人数と正答率 | 既存の表で出せる |
| **苦手単語** | 見出し語ごとの意味別誤答率（人数基準）、箱1に留まる人数、文法トピック別 | 既存の表で出せる |
| **間違いの傾向** | 混同ペア（正解と選ばれた誤答）、出題形式別の正答率、初回と再挑戦の差、間隔と正答率 | 新しい記録が要る |
| **クロス** | 使い方の型、流れ、教材と単語の重なり、出会いと定着（下記） | 単語×文法は既存で可。教材が絡むものは新しい記録が要る |
| **個別の生徒** | 現行の詳細＋クラス絞り込み、領域別の利用 | 既存＋登録情報 |
| **運営** | 月別推移・離脱・復習箱・教材公開（現行の内容を末尾へ） | 既存 |

クロス画面の中身:

1. **使い方の型** — 単語だけ／単語＋文法／3領域の人数と、型ごとの正答率・継続。
2. **流れ** — 教材を開く → 語をタップ → 単語カード → クイズ、の各段に何人残るか。
3. **教材と単語の重なり** — 教材でよく開かれる語と、クイズで誤答率が高い語を並べる。
4. **出会いと定着** — 同じ生徒の中で、教材で出会った語とそうでない語の正答率を比べる。
5. **文法と教材** — 文法トピックを済ませた後、教材でその助動詞のヒントを開く回数が変わるか。
6. **クラス×領域** — クラスごとの領域別利用（登録者のみ）。

4 と 5 は、熱心な生徒ほど全領域を使うので、生徒どうしの比較では効果が言えない。同じ生徒の中での比較・前後比較で示し、画面にもその旨を書く。

### 集計の置き場所

現行の利用状況は、生の行をブラウザへ送って集計している（直近1年で約 2.45MB・7.8 秒、2026-09-12 実測）。出来事の表は行数が増えるので同じ方式にしない。**DB 側の関数で集計し、画面には集計結果だけ返す**。既存の `api/teacher` に action を足し、関数は増やさない。

## 8. 個人情報と保存

- 出来事の表に氏名・メール・学年組番号は入れない。学年組番号は現行どおり `profiles` を教員画面の API 内で復号して突き合わせる。
- 個人の表示は現行ルール（学校コード＋年-組-番号のみ）を守る。
- 行数は、回答が 2026-04〜09 の約5か月で 51,903 件だった実績から、閲覧と解説を含めて年に数十万行と見込む（推定。開始後に実測する）。

## 9. 進め方

| 段階 | 内容 | CODEX 担当ファイル | 本番 DB |
|---|---|---|---|
| A | 「全体」「苦手単語」と単語×文法のクロスを、既存データでローカルのモックにする | 触れない | 読み取りのみ |
| B | 表の追加、送信の仕組み、教材の出来事（`progress.ts` 内） | 触れない | 表の追加（要承認） |
| C | 回答の出来事（選んだ選択肢・出題形式） | 変更が要る（要調整） | — |
| D | 「間違いの傾向」「クロス」画面。記録が数週間たまってから | 触れない | 集計関数の追加（要承認） |

A と B は並行でき、どちらも CODEX の範囲に触れない。記録は始めた日からしか残らないので、B を早く入れるほど使えるデータが増える。

## 10. 決定事項（2026-10-04 daichi）

1. **生徒への知らせ方** — 授業で口頭で伝える。
2. **保存期間** — 卒業まで残す。
3. **未登録（匿名）利用者** — 記録する。
4. **応答時間** — 記録する（`ctx.ms`。問いを出してから回答までのミリ秒。10分超は付けない）。
5. **CODEX 担当ファイル** — 段階 C の差し込みも Claude Code が入れる（記録の呼び出しを足すだけで、既存の動きは変えない）。

## 10.1 実装の状態（2026-10-04）

- 追加: `supabase/migrations/014_learning_events.sql`、`src/lib/learningEvents.ts`、`src/tests/learningEvents.test.ts`
- 差し込み: `src/lib/kobun/progress.ts`、`src/components/kobun/GrammarPopover.tsx`、`src/pages/{TextGuide,VocabCard,ReibunQuiz,GrammarDojoTopic}.tsx`、`src/components/grammar/DrillSession.tsx`、`src/App.tsx`
- 検証済み: 型検査、全テスト、ビルド。014 はローカルの Postgres 互換環境（PGlite）で、冪等性・生徒の権限（本人の書き込みのみ可）・端末統合の付け替えを確認。
- 2026-10-05: 本番 DB へ適用し、実ブラウザ（ローカルのビルド→本番 DB）で全種類の行が入ることと、読み込み直し直前の分が届くことを確認。push 後、本番サイトからの送信（201）も確認。
- 本番は登録必須のため、未登録の自動ブラウザでは本番でクイズまで進めない。回答の記録の確認はローカルのビルドで行った。
- 適用の順序: **先に DB、後からアプリ**。逆でも学習は止まらない（表が無い間は記録が捨てられるだけ）。

## 10.2 「単語と教材」表示（2026-10-08）

- 教員画面の利用状況タブに切り替え「単語と教材｜単語・文法の累計」を足した（既定は「単語と教材」）。領域ごとの利用者・起動回数・操作数・回答と正答率、単語と教材の重なり、日ごとの推移、教材別（よく開かれた語の上位10）、生徒別を出す。
- 集計は DB 関数 `usage_by_area(p_from, p_to)`（`supabase/migrations/015_usage_by_area.sql`、期間は [from, to)、日付は JST）。service_role だけが実行でき、集計結果の jsonb だけを返す。API は `api/teacher?action=usageAreas&from=&to=`（JST の日付・両端を含む）、手元では `scripts/usage-areas.mjs`。
- 検証: PGlite で手計算と一致（JST の日付境界・期間の端・重なり・anon/authenticated の拒否・冪等）。本番適用後、生の行からの数え直しと全項目一致（2026-10-08、全期間 2,792 件・教材別 8 本・日ごと全件）。

## 11. 検証

- 表と権限: 生徒の権限で、他人の ID での書き込み・読み出し・変更・削除がすべて拒否されることを確かめる。
- 記録: 単語・文法・教材をそれぞれ1回操作し、期待した行が入ることを確かめる。通信を切った状態で学習画面が止まらないことも見る。
- 集計: 既存の `word_stats` の正誤数と、同じ期間の出来事の件数が合うかを突き合わせる。
- 端末統合: 匿名側の出来事が登録済みアカウントへ移ることを確かめる。

## 10.3 答え合わせの先生（2026-11-02）

- 単語クイズの答え合わせを LINE 風の吹き出し（右＝自分、左＝先生）にした（設計 `docs/quiz-chat-feedback.md`）。回答の出来事の `ctx` に、そのとき選ばれていた先生を `teacher` として足した。
- 値 = `sei`（清少納言）／`murasaki`（紫式部）／`michizane`（菅原道真）／`tsurayuki`（紀貫之）／`teika`（藤原定家）／`komachi`（小野小町）／`izumi`（和泉式部）／`koshikibu`（小式部内侍）／`ukyo`（建礼門院右京大夫）／`narihira`（在原業平）。komachi 以降の5人は 2026-11-12 追加。既定は `sei`。端末ごとの設定（localStorage `kobun.chat.teacher`。`src/lib/chatTeacher.ts` の `readChatTeacher()` が許可リスト外を既定に丸める）。
- 足したのは呼び出し側だけ：`src/App.tsx` の `handleAnswer`（4択・逆引き・例文から意味・空欄）と `finalizeWriting`（記述）の `logEvent(...)` の `ctx`。`src/lib/learningEvents.ts` と表（014）は変えていない（`ctx` は jsonb）。
- 対象は**単語クイズの `answer` だけ**（`area: 'vocab'`、`format` = word-meaning／word-reverse／sentence-meaning／blank-fill／meaning-writing）。多義語モードの ○×（true-false）・例文理解（example-comprehension）、文法道場・教材の出来事には付けない。多義語の文脈記述（context-writing）は同じ `finalizeWriting` を通るので値は入るが、先生の吹き出しは出ない（集計では `format` で分ける）。
- 先生は答え合わせの見せ方だけで、出題・判定・SRS には関係しない。使い道は、先生ごとの続けやすさ（回答数の推移）や正答率の差を見ること。集計（教員画面）はまだ無い。

## 10.4 読解テスト（2026-11-02）

- 教材の読解テスト（`/read/texts/:textId/test`、`src/pages/ReadingTest.tsx`。設計 `docs/reading-test.md`）の出来事。`src/lib/learningEvents.ts` と表（014）は変えていない。
- 開始：`area: 'text'`、`action: 'open'`、`targetType: 'readtest'`、`targetId` = 教材ID。`ctx` = `{ source: 'auto' | 'manual', n: 問題数 }`（自動問題か手書きの問題ファイルか）。「もう一度」では送らない（同じ画面の中のやり直し）。
- 回答：`area: 'text'`、`action: 'answer'`、`targetType: 'readq'`、`targetId` = `教材ID:問題番号`、`correct`、`chosen` = 選んだ選択肢の文字列、`format` = 問題の種類（`vocab`／`grammar`／`joshi`／`subject`／`kakari`／`reading`／`yaku`／`keigo`）。`ctx` = `{ tokenIds: 傍線に重なるトークン, span: [文の中の開始, 終了], source, ms }`（`ms` は `markQuestionShown()` からの応答時間で、`logEvent` が付ける）。
- 問題番号は生成の結果なので、自動問題のデータ（教材・単語帳・決め手）が変わると同じ番号でも別の問題になりうる。集計で問題を同定するときは `ctx.tokenIds` と `ctx.span` を使う。
- 2026-11-15〜 分類（助動詞・助詞｜単語｜訳・読解）で選べる。開始の `ctx.group` = `aux`／`joshi`／`grammar`（助動詞・助詞を合わせた分類）／`vocab`／`read`／`all`（分類の画面が出ない教材も `all`）。回答の `targetId` の問題番号は**教材の問題全体での番号**（`srcNo`。画面の番号ではない）、画面の番号は `ctx.no`、分類は `ctx.group`。同日、火鼠の皮衣（5954a8d9eb）は問題を15→33問に増やして番号を振り直したので、それより前の記録の番号は今の番号と別の問題を指す（`ctx.span` で同定する）。

## 10.5 利用状況タブの組み直し（2026-11-10）

教員画面の利用状況タブを、先生の問いの順に1画面へ並べ直した（ユーザー指示）。上から 絞り込み（期間・学校・年・組）→ 概況 → 何でつまずいているか → 誰が、どの範囲を、どの程度やっているか（クラス別・生徒別）→ 教材別 → 日ごと（折りたたみ）。以前の累計表示（word_stats。登録前を含む）は末尾の折りたたみに残した。

決めたこと（ユーザー指示）:

- 対象は**登録済みの生徒だけ**。匿名 ID の行は出さない。
- 誤答は**選んだ期間の learning_events だけ**で数える。累計の表（word_stats）は混ぜない。開いたときの期間は直近30日。
- **誤答率だけで見ない**。語・ドリルごとに 間違えた人／解いた人、初回の誤答（各生徒の期間内の最初の1回）、2回以上間違えた人、何と間違えたか（単語は選んだ別の意味、文法は選んだ選択肢）を並べる。行を押すと、解いた生徒と誤答の回数。
- 「もう一度」の再出題（単語 `ctx.retry`、ドリル `ctx.role = retry`）は数えない。出す下限は 回答5件・3人（組で絞ったときは 3件・2人）。
- 生徒別は「やった量と範囲」（単語の番号帯50語ごと・文法の単元・教材）を出す。**使っていないことは身についていないことを意味しない**ので、未利用の強調・止まった人の抽出・順位づけはしない。並びは組・番号順が既定。

作り:

- `supabase/migrations/016_usage_stumbles.sql` … `usage_by_area` に `p_users` を足し（2引数の旧関数は落とす。旧呼び出しは既定値で受ける）、`usage_stumbles`・`usage_stumble_users`・`usage_ranges` を新設。組・番号は暗号化されていて DB では絞れないので、API が復号して該当する生徒の user_id を `p_users` に渡す。
- API … `api/_teacher_usageAreas.ts`（絞り込み・範囲・学校年組ごとの登録人数 `roster`）、`api/_teacher_usageStumbles.ts`（新規。`action=usageStumbles`、`&type=word|drill|topic&id=` で「誰が」）、共通部品は `api/_usageIdentity.ts`（`parseUsageFilter`・`pickUsers`・`buildRoster`）。
- 画面 … `src/pages/Teacher.tsx` の `UsageView`・`UsageStumblesSection`・`UsagePeopleSection`・`UsageTextsSection`。文法の単元の題は `/grammar/<id>.json` から引く。
- 適用の順序は **先に DB、後からアプリ**（旧アプリは 016 適用後もそのまま動く）。

検証（2026-11-10）: 016 を PGlite で手計算と突き合わせ全項目一致（再出題の除外・初回・2回以上・混同先・期間の端と JST 境界・p_users・空配列・旧2引数の呼び出し・anon/authenticated の拒否・冪等）。型検査・全テスト・ビルド。画面は作り物のデータを同じ関数に通した確認用サーバーで、表示・行の展開・学校→年→組の絞り込み・390px 幅を確かめた。**本番 DB への適用と実データでの確認はまだ**。

2026-11-10 追記（ユーザー指示「これはどういう表？」「直して」「グラフもあるとよい」）: クラス別は、スマホでは1組ずつ縦に並べ、PC では列を 単語（使った人・回答数・正答率）／文法（同）／教材（開いた人）に分けた。組ごとに横棒4本（登録した人のうち 全体・単語・文法・教材 を使った割合。部品 `UsageBar`）。表の上に「登録は在籍数ではない・回答数は組の合計」と書いた。

2026-11-11 追記（ユーザー指示「各クラスをタップすると、そのクラスの生徒が見えるように」「全体の利用者グラフも見たい。時系列の」）: 概況の下に折れ線グラフ「日ごとの使った人」を足した。「全体」はその日に単語・文法・教材のどれかを使った人で、同じ人は1人と数える（領域別の人数を足すと重なるので、日ごとに重複なく数える関数 `usage_daily_users` を migration 017 で足した。追加だけで既存の関数は変えない。API は `dayUsers` で返し、関数が無いときは領域別の線だけを描く）。記録の無い日は 0 人としてつなぐ。グラフに触れるとその日の人数が出る。クラス別は、組を押すとその組で使った生徒の表が開く（生徒別と同じ表。行を押すと範囲の内訳）。検証: 017 を PGlite で、行を取り出して手で数えた結果と一致（全員・一部の生徒・期間あり・空の配列・anon は実行不可・2回流しても同じ）。画面は作り物のデータでスマホ幅・PC幅とも確認。

## 10.6 変更の案内（2026-12-15 に廃止）

ホームの先生が画面の変更を一度だけ言う案内は、先生の指示「お知らせ機能はなくそう」で外した。記録には送っていなかったので、集計への影響は無い。

## 10.7 単語クイズの出題の控え（2026-12-22）

判定と選択肢の見直し（`E:\確認用\2026-12-22_古文単_判定と選択肢の見直し_計画案.md`）のため、単語クイズ（単語モード）の answer に、どの例文を出し、画面にどの文字の選択肢を並べたかを足す。**分析だけに使い、出題・判定・SRS・word_stats には使わない**。今までの鍵（mode・choices・teacher・retry・answer ほか）は変えない。作るのは `src/lib/quiz/wordQuiz.ts` の `quizLogCtx`、付けるのは `src/App.tsx` の選択式の回答と記述の回答。

| 鍵 | 中身 |
|---|---|
| `ex` | 出した例文。`s<番号>`＝単語帳の基本例文、`c<番号>`＝教材の実戦例文、`b<番号>`＝空欄の例文（番号はその意味の例文の並びで0から） |
| `exh` | その例文の本文の短いハッシュ（FNV-1a）。データを作り直して番号がずれても、同じ文かを確かめられる |
| `labels` | 画面に出した選択肢の文字（`choices` と同じ順。1つ24字まで・4つまで）。選択式だけ |
| `kinds` | 選択肢の種類（`choices` と同じ順の1字ずつ。c＝正解・s＝同じ見出し語の別の意味・t＝現代語の罠・o＝別の見出し語）。表記ちがいの見出し語（きこゆ と きこゆ・きこえさす）は o になる |
| `trap` | 現代語の罠を出したときの、その文字 |

- 記述の回答には `ex`・`exh` だけを付ける（生徒の答えは今までどおり `answer` だけ）。多義語モードには付けない。
- 1件あたり 約100〜200 バイト増える（`ctx` の上限は 4,000 バイト＝014 の check）。
- 多義語モードの「例文理解」で、画面に出る文字が同じ意味（きこゆ 156-1・156-3「申し上げ」）は1つのボタンにまとめた（`src/lib/quiz/exampleComprehension.ts`）。まとめたボタンで正解したときは、`chosen` を問われた意味の qid にそろえて記録する（正解を誤答の形で残さない）。例文の数・採点の分母・qid ごとの記録の数は変えていない。

2026-12-26：4択で「わからない」を選んだ回答は、correct=false・chosen は空・ctx.unknown=true（「何と間違えたか」には入らない）。
