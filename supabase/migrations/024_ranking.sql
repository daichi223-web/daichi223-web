-- ============================================================
-- 024_ranking.sql
--
-- ランキング（出世争い）（2026-12-09 ユーザー指示。設計 = docs/ranking-design.md）。
--   生徒の要望「ほかのみんなの学習状況や位を見られるように。競うものがあるとモチベになる」に応える。
--   比べる範囲は同じ学校・同じ学年。ボードは 今週の正解数（月曜0時 JST で区切る）／累計の正解数／出世争い（位階）。
--
-- 表:
--   ranking_members    … 参加した生徒（ニックネーム・出る／出ない・先生の非表示・学校コードと学年・位階の点数）
--   ranking_promotions … 昇進の記録（段ごとに1行。出世争いの図の階段の線に使う）
-- 関数:
--   ranking_correct_counts(p_users, p_week_start) … 正解数（今週・累計）。learning_events から数える
--   ranking_score_cap(p_user)                     … 位階の点数の上限 = min(3960, 12 × word_stats で correct>0 の qid の数)
--
-- 個人情報: メール・組・番号は持たない。学校コード（KU/UW…）と学年だけを、参加時・更新時に
--   本人の profiles 行から復号して平文で持つ（api/ranking.ts）。画面に出す ID は pid（user_id は返さない）。
-- 権限: RLS を有効にして policy を作らない＝anon・authenticated からは読めも書けもしない。
--   読み書きは /api/ranking と教員画面（/api/teacher の listRankingMembers・setRankingHidden）だけ（service_role）。
--
-- 適用: supabase db query --linked -f supabase/migrations/024_ranking.sql（db push は使わない）
--   ※ 2026-12-09 時点ではファイルを作っただけ。本番には流していない（流すまで /api/ranking は 500）。
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. 参加した生徒
-- ------------------------------------------------------------
create table if not exists ranking_members (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  -- 画面に出す公開 ID（好敵手の印などに使う）。user_id は外に出さない
  pid               uuid not null unique default gen_random_uuid(),
  -- NFKC・前後の空白を除いたもの（api/_rankingInput.ts が検査する）
  nickname          text not null check (char_length(nickname) between 1 and 12),
  -- 重複の判定用（大小・全半角・空白を同一視した形。src/lib/rankingRules.ts の nicknameKey）
  nickname_key      text not null check (char_length(nickname_key) between 1 and 24),
  -- 本人が「出ない」を選んだら false（自分の画面には出る）
  visible           boolean not null default true,
  -- 先生が教員画面から非表示にした（不適切なニックネームなど）
  hidden_by_teacher boolean not null default false,
  -- 学校コード（src/lib/schools.ts の schoolCode）と学年。本人のプロフィールから取り直す
  school            text not null check (char_length(school) between 1 and 20),
  grade             smallint not null check (grade between 1 and 6),
  -- 位階の点数（端末の点数をサーバーが上限で切り詰め、最高値を保つ）と段（点数からサーバーで出し直す）
  rank_score        int not null default 0 check (rank_score between 0 and 3960),
  stage_n           smallint not null default 1 check (stage_n between 1 and 21),
  -- そのとき名乗っている官職（kanshoku.ts の候補か STAGES の既定。サーバーで検査する）
  post              text check (char_length(post) <= 30),
  -- 最後に進みを受け取った時刻（送りすぎ対策）
  progress_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- 同じ学校・同じ学年でニックネームの重複を許さない
create unique index if not exists ranking_members_nickname_uq on ranking_members (school, grade, nickname_key);
-- ボードの読み出し（学校・学年で絞る）
create index if not exists ranking_members_school_grade_idx on ranking_members (school, grade);

alter table ranking_members enable row level security;
revoke all on table ranking_members from anon, authenticated;

-- ------------------------------------------------------------
-- 2. 昇進の記録（段ごとに最初に届いた1行だけを持つ）
-- ------------------------------------------------------------
create table if not exists ranking_promotions (
  user_id  uuid not null references ranking_members(user_id) on delete cascade,
  stage_n  smallint not null check (stage_n between 1 and 21),
  post     text check (char_length(post) <= 30),
  at       timestamptz not null default now(),
  unique (user_id, stage_n)
);

-- 「今週の除目」で新しい昇進を引く
create index if not exists ranking_promotions_at_idx on ranking_promotions (at desc);

alter table ranking_promotions enable row level security;
revoke all on table ranking_promotions from anon, authenticated;

-- ------------------------------------------------------------
-- 3. 正解数（今週・累計）
--   learning_events の action='answer' かつ correct=true を数える。
--   「もう一度」の再出題（単語 ctx.retry / ドリル ctx.role = retry）は数えない（016 と同じ条件）。
--   生徒の絞り込みは user_id in (select unnest(p_users))（= any(p_users) は遅い。023 参照）。
-- ------------------------------------------------------------
create or replace function ranking_correct_counts(p_users text[], p_week_start timestamptz)
returns table (user_id text, week int, total int)
language sql
stable
set search_path = public
as $$
  select e.user_id,
         (count(*) filter (where e.at >= p_week_start))::int as week,
         count(*)::int                                       as total
    from learning_events e
   where e.user_id in (select unnest(p_users))
     and e.action = 'answer'
     and e.correct = true
     and coalesce(e.ctx->>'retry', '') <> 'true'
     and coalesce(e.ctx->>'role', '')  <> 'retry'
   group by e.user_id
$$;

revoke all on function ranking_correct_counts(text[], timestamptz) from public;
revoke all on function ranking_correct_counts(text[], timestamptz) from anon;
revoke all on function ranking_correct_counts(text[], timestamptz) from authenticated;
grant execute on function ranking_correct_counts(text[], timestamptz) to service_role;

-- ------------------------------------------------------------
-- 4. 位階の点数の上限
--   ★は 1語 0〜12。正解したことのある qid の数 × 12 を超える点数は取れない（330語で 3960）。
--   word_stats.user_id は text（001）。
-- ------------------------------------------------------------
create or replace function ranking_score_cap(p_user text)
returns int
language sql
stable
set search_path = public
as $$
  select least(3960, 12 * count(distinct w.qid))::int
    from word_stats w
   where w.user_id = p_user
     and w.correct > 0
$$;

revoke all on function ranking_score_cap(text) from public;
revoke all on function ranking_score_cap(text) from anon;
revoke all on function ranking_score_cap(text) from authenticated;
grant execute on function ranking_score_cap(text) to service_role;

notify pgrst, 'reload schema';

commit;
