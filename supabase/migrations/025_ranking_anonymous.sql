-- 025_ranking_anonymous.sql — ランキングを「基本全員参加・匿名」にする（2026-12-09）
--
-- ユーザー指示「基本全員参加。匿名で。ニックネームを入れたら名前が変わる」。
--   登録した生徒は、ランキングを開いた・位階の点数を送ったときに自動で ranking_members の行ができる
--   （api/ranking.ts の ensureMember。nickname は null）。
--   nickname が null の人は「匿名 N」（N = 同じ学校・学年で参加した順。src/lib/rankingRules.ts の anonNumbers）で出る。
--   ニックネームを消すと null に戻る（匿名に戻る）。
--
-- 024 は本番に適用済みなので、024 のファイルは直さずここで変える。
-- 変えるのは nickname・nickname_key の not null を外すことだけ。
--   ・char_length の check は null では通る（null は check を満たす）ので、そのまま残す。
--   ・一意の索引 ranking_members_nickname_uq (school, grade, nickname_key) は、null どうしを重複と見なさない
--     （Postgres の既定 NULLS DISTINCT）ので、匿名の人が何人いてもぶつからない。そのまま残す。
-- 権限・RLS は 024 のまま（anon・authenticated からは読めも書けもしない）。

alter table ranking_members alter column nickname drop not null;
alter table ranking_members alter column nickname_key drop not null;

-- ニックネームと重複判定の形は、両方あるか両方無いか
alter table ranking_members drop constraint if exists ranking_members_nickname_pair;
alter table ranking_members
  add constraint ranking_members_nickname_pair check ((nickname is null) = (nickname_key is null));

comment on column ranking_members.nickname is
  'NFKC・前後の空白を除いたニックネーム（1〜12字）。null = まだ入れていない（画面では「匿名 N」）';
comment on column ranking_members.nickname_key is
  '重複の判定用（src/lib/rankingRules.ts の nicknameKey）。nickname と一緒に null';
