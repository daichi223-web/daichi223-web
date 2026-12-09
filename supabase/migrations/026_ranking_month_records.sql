-- 026_ranking_month_records.sql
-- ランキングに「今月」を足し、週間・月間の上位10人を記録として残す（2026-12-09 ユーザー指示
-- 「週間と累計だけでなく、月間も入れて。週間、月間単語上位10名は記録として残しておく」）。
--
-- * 正解数の数え方は 024 の ranking_correct_counts と同じ（learning_events の answer かつ correct、
--   「もう一度」の再出題は数えない）。024 の関数は古い版の API のために残す。
-- * 記録は、週・月が終わったあとに最初に板が読まれたとき api/ranking.ts が決めて入れる（同じ期間は1回だけ）。
--   記録に持つのは user_id と正解数と順位だけ。名前は見せるときに今のニックネーム（無ければ「匿名 N」）で出す。
--   本人が「出家」（visible=false）した・先生が非表示にした人は、記録でも名前を出さない（api/ranking.ts）。

-- ------------------------------------------------------------
-- 1. 正解数（今週・今月・累計）
-- ------------------------------------------------------------
create or replace function ranking_correct_counts_v2(p_users text[], p_week_start timestamptz, p_month_start timestamptz)
returns table (user_id text, week int, month int, total int)
language sql
stable
set search_path = public
as $$
  select e.user_id,
         (count(*) filter (where e.at >= p_week_start))::int  as week,
         (count(*) filter (where e.at >= p_month_start))::int as month,
         count(*)::int                                        as total
    from learning_events e
   where e.user_id in (select unnest(p_users))
     and e.action = 'answer'
     and e.correct = true
     and coalesce(e.ctx->>'retry', '') <> 'true'
     and coalesce(e.ctx->>'role', '')  <> 'retry'
   group by e.user_id
$$;

revoke all on function ranking_correct_counts_v2(text[], timestamptz, timestamptz) from public;
revoke all on function ranking_correct_counts_v2(text[], timestamptz, timestamptz) from anon;
revoke all on function ranking_correct_counts_v2(text[], timestamptz, timestamptz) from authenticated;
grant execute on function ranking_correct_counts_v2(text[], timestamptz, timestamptz) to service_role;

-- 終わった期間 [p_from, p_to) の正解数（記録を決めるとき）
create or replace function ranking_window_counts(p_users text[], p_from timestamptz, p_to timestamptz)
returns table (user_id text, n int)
language sql
stable
set search_path = public
as $$
  select e.user_id, count(*)::int as n
    from learning_events e
   where e.user_id in (select unnest(p_users))
     and e.at >= p_from
     and e.at <  p_to
     and e.action = 'answer'
     and e.correct = true
     and coalesce(e.ctx->>'retry', '') <> 'true'
     and coalesce(e.ctx->>'role', '')  <> 'retry'
   group by e.user_id
$$;

revoke all on function ranking_window_counts(text[], timestamptz, timestamptz) from public;
revoke all on function ranking_window_counts(text[], timestamptz, timestamptz) from anon;
revoke all on function ranking_window_counts(text[], timestamptz, timestamptz) from authenticated;
grant execute on function ranking_window_counts(text[], timestamptz, timestamptz) to service_role;

-- ------------------------------------------------------------
-- 2. 週間・月間の上位10人の記録
-- ------------------------------------------------------------
-- 決め終わった期間（上位に誰もいなかった期間も、決め直さないように印を残す）
create table if not exists ranking_record_periods (
  school        text not null check (char_length(school) between 1 and 20),
  grade         smallint not null check (grade between 1 and 6),
  period        text not null check (period in ('week', 'month')),
  -- JST の日付（週＝月曜、月＝1日）
  period_start  date not null,
  closed_at     timestamptz not null default now(),
  primary key (school, grade, period, period_start)
);

create table if not exists ranking_records (
  school        text not null,
  grade         smallint not null,
  period        text not null,
  period_start  date not null,
  user_id       uuid not null references ranking_members(user_id) on delete cascade,
  -- 同じ正解数は同じ順位（1, 2, 2, 4）。10位までの人を全員入れる
  place         smallint not null check (place between 1 and 10),
  correct       int not null check (correct > 0),
  primary key (school, grade, period, period_start, user_id),
  foreign key (school, grade, period, period_start)
    references ranking_record_periods (school, grade, period, period_start) on delete cascade
);

create index if not exists ranking_records_read_idx on ranking_records (school, grade, period, period_start desc);

alter table ranking_record_periods enable row level security;
revoke all on table ranking_record_periods from anon, authenticated;
alter table ranking_records enable row level security;
revoke all on table ranking_records from anon, authenticated;
