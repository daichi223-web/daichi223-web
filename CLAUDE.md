# kobun-tan（古文単）

古文の単語・文法道場・読解を扱う学習アプリ。Vite + React + TypeScript。
本番 = Vercel、DB = Supabase（動画配信は R2 へ移行中、`VITE_VIDEO_BASE_URL`）。

## データ層の鉄則

- 読解教材の正本 = `public/texts-v3/*.json`（meaning）＋ reading ＋ kokugo-vault の MD の並行層。修正は該当層すべてに反映する
- 単語データの正本 Excel = `E:\古文単語テストリスト (回復済み).xlsx`（2026-12-13 に F: の控えから移した）。**qid は不変**（変えるとユーザーの学習履歴が壊れる）
- 文法道場の投入 = `scripts/apply-drills.mjs`、例文集の全置換 = `scripts/apply-reibun.mjs`、動画 = `scripts/grammar-video.mjs`

## 作業前に必ず確認

データ修正の多くは確立済みの手順スキルがある。`.claude/skills/` を先に見る:
点検系（token-alignment / conjugation-form / jodoshi-quiz / kakari-check / meaning-label）、
付与系（token-hints / cultural-context / text-deciders / canonical-verification）、
調整系（grammar-level-calibration）。
ユーザーレベルにも /kobun-text-clean・/kobun-vocab-alias・/kobun-reibun-corpus・/kobun-tsu-nu-kakujutsu がある。

## 進め方の決まり

- `main` に入れて本番へ出す PC の会話は、同じ時間には1つだけ（2027-01-02、先生が決めた）。ほかの会話は自分の枝に commit するところまでにして、枝の名前と変えた内容を3行で先生に伝える。機械でも止めている（`~/.claude/scripts/dasu-ban.cjs`）
- vitest と検査の全部を流すのは、出す直前の1回。途中は、変えた所に関わる物だけを流す
- 新しい形（画面の部品・クイズの型・データの型）は、1つ作って先生に見せ、決まってから数を増やす
- 先生への承認の問いは、「直す・commit・push・本番」を、対象を名指しして1回にまとめる
- 会話は役割で分ける（2027-01-02、先生が決めた）。計画の会話は、先生と話してゴールの札を書くだけで、実装しない（`/goal-kimeru`）。実装の会話は、札を読んでゴールまで進める（`/goal-susumeru`）。決まり・フック・係の直しは、仕組みの会話だけが行う。気づいた手戻りの型は、自分で決まりを足さず、札の「出てきた事」に書く
- 頼まれた作業が残っている間は、区切りの報告で止まらない。承認の問いを出したあとも、答えに左右されない次の作業を進める。止まるのは、先生にしか決められない事で先へ進めないときだけ
- 係をまとめて動かす見直し（Workflow）は、先生が頼んだときと、出す直前の1回だけ。途中の確かめは、変えた所を自分で1回見るだけにする。同じ試験を続けて流し直す前に、落ちた理由を読む
- 生成物（`public/example-bank/`・`public/bunpou/jodoshi/`・実戦例文など）が `main` と重なったら、手でつながず、元の表を合わせてから台本で作り直す
- **担当外のファイルは add もコミットもしない**。`git add -A` / `git add .` は使わず名指しで add する
- 肖像の原本（`assets-src/portraits/`）は **git で持つ**（`.gitignore` に入れない）。
  PNG は1世代 約139MB で履歴は縮まないので、試作は入れず採用版だけ commit する
- 作業が終わったら `docs/tantou-hyou.md` の行を更新する

## どの機能にも効く決まり

担当表から、1つの機能に限らない決まりを抜き出したもの。行の終わりの番号は `docs/tantou-hyou.md` の目次の番号で、経過と理由はその行にある。

- `logEvent(...)`・`markQuestionShown()` の呼び出しは分析用の記録なので、画面を直すときも消さずに残す（5）
- 問題ごとの状態を戻すのに useEffect を使わない（描く前に戻す）。学習の記録を数えて出す画面は `src/hooks/useLearningVersion.ts` を useEffect の依存に入れる（22・48）
- 生成物（`senseOverlap.ts`・`example-context.json` など）は手で編集しない。正本を直し、台本で作り直す（6・7・12・16・18・19・29・30・37・42）
- 例文の本文を直す・足す・差し替えるときは、`data/enrich/example-cues.jsonl` のその例文の行も直す（合わないと検査が止まる）（19）
- 記録の鍵になる id（問題・出来事・賜り物・襲・都の段階）は変えない。問題の並べ替え・途中への挿入もしない（34・37・40・44・49・50）
- 意味を出す画面を足すときは `src/lib/senseText.ts` を通す（senseNorm をそのまま出さない）。位階の点数を出す所を足すときは `withWeekBonus` を通す（47・53）
- 問いと選択肢は単語クイズと同じ見せ方にする（`ChoiceQuestion.tsx`）。新しい問題の画面と範囲のシートには `quiz-big` を付ける（37）
- シャッフルは `src/lib/shuffle.ts` を使う。正誤の色は固定の `--rw-ok`・`--rw-ng` で、テーマに連動させない（18）
- 先生を足したら台詞とあいさつも足す。台詞を出す所を足すときは `useToneReady(teacher)` を呼び、`stage: bondStage(teacher)` を渡す（29・37）
- 教員 API の action を学校の先生に開くときは、自校に絞ってから `SCHOOL_ACTIONS` とテストに足す（43）。API が読む `src/lib` は `.js` つきで import する（36）
- 本番に適用済みのマイグレーションは直さない（32）。集計関数で生徒の ID の配列を絞るときは `in (select unnest(…))` と書く（26）
- `convert-to-v3.mjs` は和歌4本に流さない（25）。`build-grammar-lessons.mjs --write`・`build-reibun-seed.mjs` は流すと助動詞の名前の直しが戻る（34）
- 文法の単元を足した・題名や要約を変えたら `npm run build:grammar-index`、読解テストを直したら `npm run build:aux-index` を流す（28・47）
- 教材の訳と hint は単語帳の語義で訳す（14）。助動詞の意味の名前は『明快古典文法』にそろえ、括弧の注を付けない（34）
- このリポジトリは公開なので、非公開の中身は暗号化したものだけを置く（54）。生徒向けのお知らせを足さない（35）

## 機能の一覧（詳しくは docs/tantou-hyou.md）

機能を直す前に、`docs/tantou-hyou.md` の該当の行を全部読む。作業が終わったら、その行を更新する（経過は docs の側に書き、この一覧には名前とファイルだけを書く）。
番号は `docs/tantou-hyou.md` の目次と同じで、表の行を上から数えた順である。機能を足すときは、表の終わりに行を足し、目次とこの一覧にも1行ずつ足す。
並びは「番号｜機能の名前｜主なファイルかフォルダー」。

- 1｜単語ホームUI・復習判定・文法の再挑戦｜`src/components/HomeReiwa.*`・`src/App.tsx`・`src/lib/srsEngine.ts`
- 2｜位階システム｜`src/lib/nobleData.ts`・`src/components/noble/`・`assets-src/portraits/`
- 3｜読解教材データ・接頭語接尾語一覧｜`public/texts-v3/`・`scripts/check-texts.mjs`・`public/affixes.json`
- 4｜登録必須化＋暗号化プロフィール｜`api/profile.ts`・`api/_pii.ts`・`src/components/RequireAccount.tsx`
- 5｜学習の出来事の記録｜`src/lib/learningEvents.ts`・`docs/learning-events-design.md`
- 6｜記述（意味を書く）の判定｜`src/lib/writingJudge.ts`・`src/components/quiz/`・`scripts/target_marks.py`
- 7｜単語の出題データ｜`data/sense-overlap.json`・`src/lib/senseEquivalence.ts`・`data/enrich/`
- 8｜品詞分解プリント・逐語訳｜`src/pages/TextPrint.tsx`・`public/chikugo/`・`scripts/check-chikugo.mjs`
- 9｜教材の識別レイヤー｜`src/lib/kobun/shikibetsu.ts`・`src/components/kobun/ShikibetsuQuiz.tsx`
- 10｜学び始め｜`src/pages/Manabinaoshi.tsx`・`src/lib/kobun/manabinaoshi.ts`
- 11｜先生のガイド｜`src/components/quiz/TeacherGuide.tsx`・`src/lib/kobun/teacherGuide.ts`
- 12｜文法道場「先生と学ぶ」レッスン｜`src/lib/kobun/dojoLesson.ts`・`docs/grammar-lessons/`
- 13｜浮かぶ解説カード｜`src/components/kobun/WordCard.tsx`・`src/lib/kobun/wordCardLayout.ts`
- 14｜単語帳の語義での訳・対応表・教材一覧｜`src/lib/vocabAlias.ts`・`scripts/check-vocab-gloss.ts`
- 15｜位階の判定｜`src/lib/nobleData.ts`・`src/lib/fieldMastery.ts`・`docs/noble-rank-system.md`
- 16｜LINE 風の答え合わせ・先生10人｜`src/lib/quiz/chatThread.ts`・`src/lib/teachers.ts`・`public/teachers/`
- 17｜教材の読解テスト｜`src/pages/ReadingTest.tsx`・`src/lib/kobun/readingTest.ts`・`public/reading-tests/`
- 18｜単語クイズの出題と選択肢｜`src/lib/quiz/`・`data/enrich/example-context.jsonl`・`src/lib/todaySession.ts`
- 19｜例文の「意味を決める手がかり」｜`data/enrich/example-cues.jsonl`・`scripts/build-example-context.mjs`
- 20｜単語カードの会話式・入口まわり｜`src/pages/VocabCard.tsx`・`src/lib/kobun/vocabCardChat.ts`
- 21｜文法道場の見直し｜`src/pages/GrammarDojoTopic.tsx`・`src/components/grammar/DrillSession.tsx`
- 22｜単語の状態遷移の見直し｜`src/lib/srsEngine.ts`・`src/lib/quizSelector.ts`・`docs/state-transition-review.md`
- 23｜和歌教材の表示｜`public/waka/`・`src/lib/kobun/wakaLayout.ts`・`src/pages/TextReader.tsx`
- 24｜学び始め 段0「文法用語になれる」｜`src/lib/kobun/grammarTerms.ts`・`src/pages/Manabinaoshi.tsx`
- 25｜和歌教材の歌ごとの解説｜`scripts/build-poem-guides.mjs`・`src/pages/TextGuide.tsx`・`public/guides/`
- 26｜利用状況タブの組み直し｜`api/_teacher_usageStumbles.ts`・`src/pages/Teacher.tsx`・`supabase/migrations/`
- 27｜単語一覧の索引化と見分け方｜`src/pages/VocabHome.tsx`・`src/lib/kobun/vocabIndexList.ts`
- 28｜単語クイズの出題を速くする作り直し｜`src/lib/quiz/wordQuiz.ts`・`src/lib/learningSnapshot.ts`・`vite.config.ts`
- 29｜教材の先生・官職を選ぶ・位階表｜`src/lib/workTeachers.ts`・`src/lib/kanshoku.ts`・`src/pages/KanniTable.tsx`
- 30｜読解の庭｜`src/pages/GardenPage.tsx`・`src/lib/garden.ts`・`assets-src/garden/`
- 31｜まちがい・要望を送る｜`src/components/FeedbackLink.tsx`・`src/lib/feedback.ts`・`api/feedback.ts`
- 32｜ランキング（みんなの頑張り）・出家｜`api/ranking.ts`・`src/pages/RankingPage.tsx`・`docs/ranking-design.md`
- 33｜ランキングの称号（バッジ）・二つ名｜`src/lib/rankingBadges.ts`・`src/lib/rankingFutatsuna.ts`
- 34｜助動詞の意味の名前（明快古典文法）｜`src/lib/kobun/reibunData.ts`・`public/grammar/`・`supabase/seeds/`
- 35｜文法道場の入口・答え合わせ・変更の案内｜`src/pages/GrammarToday.tsx`・`public/bunpou/jodoshi/`
- 36｜みんなの平城京／平安京の地図｜`src/pages/KyotoPage.tsx`・`src/lib/miyako/`・`src/lib/kyoto.ts`
- 37｜表現のクイズ・先生の口調（7段）｜`src/pages/HyougenQuiz.tsx`・`public/hyougen/`・`src/lib/teacherTone.ts`
- 38｜教材「木曾の最期」と先生3人｜教材 `b09dfcc20b`・`src/lib/workTeachers.ts`・`E:\A2A\_work\kiso-saigo\`
- 39｜都に自分の家を建てる｜`src/lib/miyako/ie.ts`・`src/pages/KyotoPage.tsx`
- 40｜平城宮の中の建物・平城京の段階追加｜`src/lib/miyako/heijokyu.ts`・`src/lib/kyoto.ts`
- 41｜都の地図の寺社・邸宅の5段階｜`src/lib/kyoto.ts`・`src/lib/miyako/world.ts`
- 42｜出世の女性版「宮仕えの道」｜`src/lib/sugata.ts`・`src/lib/kanshokuJoseiData.ts`・`src/components/noble/`
- 43｜管理画面を学校ごとに分ける｜`api/_staffAccess.ts`・`api/teacher.ts`・`docs/staff-access-design.md`
- 44｜町で見つける出来事と図鑑｜`src/lib/miyako/dekigoto.ts`・`src/tests/dekigoto.test.ts`
- 45｜ホームの「アカウント」のリンク｜`src/components/FeedbackLink.tsx`・`src/lib/homeAccountLink.ts`
- 46｜修行の道の絵｜`src/lib/shugyoArt.ts`・`src/components/ranking/ShugyoParts.tsx`・`assets-src/shugyo/`
- 47｜意味の文の（ ）｜`src/lib/senseText.ts`・`src/tests/senseText.test.ts`
- 48｜答えが一瞬見える不具合・銀杏の葉｜`src/components/quiz/WordQuizContent.tsx`・`public/effects/ginkgo-leaf.webp`
- 49｜文法道場「助動詞「き」」の単元｜`public/grammar/jodoshi-ki.json`・`supabase/seeds/grammar-jodoshi-ki.json`
- 50｜賜り物・襲の衣箱｜`src/lib/tamawari.ts`・`src/lib/kasane.ts`・`src/components/kasane/Kasane.tsx`
- 51｜宿題｜`supabase/migrations/033_homework.sql`・`api/_teacher_homework.ts`
- 52｜今日の暦と正月の行事｜`src/lib/miyako/koyomi.ts`・`src/lib/miyako/gyoji.ts`
- 53｜「わからない」・週のボーナス得点｜`src/lib/rankingRules.ts`・`src/lib/weekBonus.ts`
- 54｜清涼殿・東三条殿を歩く（先生だけ）｜`src/pages/ArukuPage.tsx`・`api/_teacher_aruku.ts`・`aruku/*.bin`

## 注意

- ルート直下の `test-*.html`・`kobun-app-*.html`・`範囲選択*.txt` は過去の試行の残骸。参照も編集もしない
- Supabase egress に注意：大きなバイナリ（動画等）は Supabase Storage に置かない（R2 へ）
