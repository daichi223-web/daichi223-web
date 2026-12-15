-- 030: みんなの頑張りの「入学年度」（2026-12-15 ユーザー指示「みんなの頑張りで京都が発展していくことにしようか」「学年ごとのコホート作る」）
--
-- 京都（src/lib/kyoto.ts）は入学年度ごとの代（学校×入学年度）で育てる。学年が上がっても同じ京都を育て続けるため、
-- 学年から毎回出し直さず、行に入学年度を持たせる（4月に学年を登録し直すのが遅れた生徒も、元の代に残る）。
-- 決め方は api/ranking.ts：行を作るとき・学年が変わったときに「その時点の年度（4月はじまり・JST）− 学年 + 1」。
-- profiles.cohort（学校の割り当て）とは別のもの。名前が紛らわしいので entry_year にした。
--
-- 今ある行は 2026 年度（2026-04〜2027-03）の学年から埋める（このファイルを流すのは 2026-12）。

alter table ranking_members add column if not exists entry_year smallint;

update ranking_members
   set entry_year = 2026 - grade + 1
 where entry_year is null;

create index if not exists ranking_members_school_entry_year_idx
  on ranking_members (school, entry_year);
