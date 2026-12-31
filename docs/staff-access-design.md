# 管理画面を学校ごとに分ける（2026-12-18）

ユーザー指示「教員がほかの学校の先生も管理画面に入れるようにするには？」「生徒の画面をみつつ」→ 設計を承認「設計どおり進めて、教材は今のまま共通で」。対象はいまは浦和西高校だけ。

## 入り方

| 人 | 入り方 | 範囲 |
|---|---|---|
| 全校の管理者 | 自分の古文単アカウント（表 `staff_owners` に行がある人。2026-12-31）。`/teacher` を開くだけ | 全校・すべての操作 |
| 共通の ID を持つ人（予備） | `/teacher` で共通の ID・パスワード | 全校・すべての操作 |
| 学校の先生（浦和高校・浦和西） | 自分の古文単アカウント（@spec.ed.jp）。招待リンクを1回受け取ると、`/account` に「管理画面を開く」が出る（`/teacher?staff=1`） | 自分の学校だけ |

招待 = 全校の人が `/teacher` の「先生」タブで作り、本人に直接渡す。1回だけ・7日で切れる・使う前なら取り消せる。受け取るときは、どのアカウントに付くかを見せてからボタンを押させる（共用の端末で別の人に付くのを防ぐ）。同じタブで停止・再開ができる。止めた先生は、止める前に作った招待では戻れない。

全校の人が自分のアカウントで学校の招待を受け取ると、`/teacher` はその学校の画面を開く。学校の画面のいちばん下の「全校の管理を担当している方」から、共通の ID のログインへ移れる（2026-12-31）。

## 学校の先生ができること

| 画面 | 操作（`/api/teacher` の action） | 絞り方 |
|---|---|---|
| 利用状況・誤答分析 | usageAreas・usageStumbles・usageWritingAnswers | `limitToSchool` で自校の登録者だけにしてから集計する。全校共通の「正解の辞書」の印は出さない |
| みんなの頑張り | listRankingMembers・setRankingHidden | `ranking_members.school`。ほかの学校の生徒は 404 |
| 小テスト範囲 | getQuizRange・setQuizRange | 自校の cohort だけ。ほかを指定されたら断る |
| 教材公開 | `/api/textPublications` | 自校は変えられる。全校共通（default）は見るだけ（浦和高校の先生も見るだけ） |
| 段位プレビュー | なし | |

回答一覧・選択肢候補・正解の辞書・以前の累計・要望・お試し・候補の集計と書き出し・先生の招待は、全校の人だけ。

## 守り方

- 権限は表 `staff_access` だけで決める。メール（登録時に確認していない）と `profiles.cohort`（本人が変えられる）では決めない。
- 学校の先生の端末は、ヘッダ `x-staff-token` に自分のアクセストークンを付ける。**このヘッダがあれば、同じ端末に共通のログインが残っていても学校の先生としてだけ扱う**（`api/_staffAccess.ts` の `requireScope`）。
- 束ね口 `api/teacher.ts` の `SCHOOL_ACTIONS` に無い操作は、ハンドラを呼ばずに断る。**action を足すと、最初は全校の人だけのもの**になる。学校の先生に開くときは、ハンドラを `requireScope` に替えて自校に絞り、`SCHOOL_ACTIONS` と `src/tests/staffAccess.test.ts` に足す。
- default（浦和高校）の先生も招待できる（2026-12-31 ユーザー指示。それまでは不可。DB は `037_staff_default_school.sql`）。default で公開した教材は全校に出るので、教材公開は見るだけにし、API でも断る。
- 全校の管理者の端末は、ヘッダ `x-owner-token` に自分のアクセストークンを付ける。付いているときはこれだけで決める（`api/_requireStaff.ts`・`api/_ownerAccess.ts`）。`x-staff-token` もあれば、狭いほう（学校の先生）として扱う。表に足す・消す操作は画面に作らず、SQL で行う。だれの行かは公開リポジトリに書かない。
- 招待のトークンは SHA-256 のハッシュだけを表に残す。リンクでは `#` の後ろに置き、サーバーの記録に残らないようにする。

## あわせて変えたこと

- 小テスト範囲は、自分の学校の設定だけが生徒に出る（`src/lib/quizRange.ts`）。今までは、浦和西に設定が無いと浦和高校の範囲が出ていた。
- 教材の公開は今のまま（自分の学校 ∪ default）。

## ファイル

DB `supabase/migrations/032_staff_access.sql` ／ API `api/{_staffAccess,_teacher_staff}.ts` ／ 画面 `src/pages/Teacher.tsx`（入口 `Teacher`・`SchoolTeacher`・`OwnerTeacher`）・`src/components/teacher/StaffTab.tsx`・`src/components/StaffAccessSection.tsx`・`src/lib/staffAccess.ts` ／ テスト `src/tests/staffAccess.test.ts`（全操作×権限）・`quizRange.test.ts` ／ 画面の確かめ `E:\A2A\_work\kobun-chat-feedback\pw\check-staff-access.mjs`

学校を足すとき：`src/lib/schools.ts` の `SCHOOLS`・`SCHOOL_CODES` に1行ずつ足すと、招待のボタンも出る。

反映の順番：DB（032）→ アプリ。アプリが先でも、学校の先生が入れないだけで、全校の人の画面と生徒の画面は今までどおり動く（「先生」タブだけエラーになる）。
