-- ============================================================
-- 033_homework.sql
--
-- 宿題（2026-12-21、ユーザー指示「宿題に出したいので、進捗をこまかく確認できるようにしたい。コホートごとに」）。
--   先生が学校（cohort）ごとに宿題を出す。中身は 単語の番号範囲 と 文法道場の単元（どちらか一方でもよい）。
--   進み具合は、出した日から締切日までの learning_events だけで数える（word_stats などの累計は混ぜない）。
--   済み＝範囲の意味（qid）をすべて1回は正解 かつ 単元の問題をすべて1回は正解。判定は画面側（src/lib/homeworkRules.ts）。
--
--   表   homeworks              … 学校ごとに何件でも持てる（過去の宿題も残す）。生徒は有効なものだけ読める
--   関数 homework_progress      … 教員画面（service_role だけ）。生徒ごとの数だけを返す（生の記録は返さない）
--   関数 my_homework_progress   … 生徒のホーム（本人だけ）。自分が正解した qid と問題 id を返す
--
-- 数える答え:
--   単語 … p_word_formats の形式だけ（選択式と記述。○×は入れない）。「もう一度」の再出題は数えない
--   文法 … grammar_drills の問題で、単元が p_topics に入るもの。「もう一度」は数えない
-- 生徒の絞り込みは 023 と同じく in (select unnest(...))。一時表には ctx を持たせない（029 と同じ）。
--
-- 適用: supabase db query --linked -f supabase/migrations/033_homework.sql（db push は使わない）
-- ============================================================

begin;

create table if not exists homeworks (
  id          uuid primary key default gen_random_uuid(),
  cohort      text not null default 'default',
  title       text not null check (char_length(title) between 1 and 60),
  grade       int check (grade between 1 and 3),            -- 対象の学年（null は学年を問わない）
  word_from   int,
  word_to     int,
  topics      text[] not null default '{}',
  start_date  date not null,                                 -- 出した日（JST。この日の 0 時から数える）
  due_date    date not null,                                 -- 締切（JST。この日の終わりまで数える）
  note        text check (char_length(note) <= 200),
  active      boolean not null default true,
  created_by  text,
  updated_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint homeworks_words_valid check (
    (word_from is null and word_to is null)
    or (word_from is not null and word_to is not null and word_from >= 1 and word_to >= word_from and word_to <= 999)),
  constraint homeworks_has_content check (word_from is not null or cardinality(topics) > 0),
  constraint homeworks_topics_max check (cardinality(topics) <= 20),
  constraint homeworks_dates_valid check (due_date >= start_date)
);

create index if not exists idx_homeworks_cohort on homeworks (cohort, due_date desc);

alter table homeworks enable row level security;

-- 有効な宿題は誰でも読める（生徒のホームで使う。小テスト範囲 012 と同じ）
drop policy if exists "Anyone can read active homeworks" on homeworks;
create policy "Anyone can read active homeworks" on homeworks for select using (active = true);

-- 書き込みは service_role だけ（/api/teacher?action=setHomework）
revoke insert, update, delete on table homeworks from anon, authenticated;

-- ------------------------------------------------------------
-- 教員画面：生徒ごとの進み具合
-- ------------------------------------------------------------
create or replace function homework_progress(
  p_from timestamptz,
  p_to timestamptz,               -- null は「今まで」（締切のあとの分も含める）
  p_users text[],
  p_word_from int,
  p_word_to int,
  p_topics text[],
  p_word_formats text[]
)
returns jsonb
language sql
stable
set search_path = public
as $$
  with ev as materialized (
    select e.user_id, e.at, e.target_type, e.target_id, e.correct, e.format
      from learning_events e
     where e.user_id in (select unnest(p_users))
       and e.at >= p_from
       and (p_to is null or e.at < p_to)
       and e.action = 'answer'
       and e.correct is not null
       and e.target_type in ('word', 'drill')
       and coalesce(e.ctx->>'retry', '') <> 'true'
       and coalesce(e.ctx->>'role', '')  <> 'retry'
  ),
  w as (
    select user_id, target_id as qid,
           bool_or(correct) as ok,
           count(*) filter (where not correct) as ng,
           max(at) as last_at
      from ev
     where target_type = 'word'
       and p_word_from is not null
       -- 番号は4桁まで（parseWordRange と同じ）。int に入らない番号の行で集計全体が止まらないよう、形を確かめてから数に直す
       and (case when target_id ~ '^[0-9]{1,4}-[0-9]+$' then split_part(target_id, '-', 1)::int end)
           between p_word_from and p_word_to
       and format in (select unnest(p_word_formats))
     group by 1, 2
  ),
  d as (
    select ev.user_id, g.topic_id as topic, ev.target_id as drill,
           bool_or(ev.correct) as ok,
           max(ev.at) as last_at
      from ev
      join grammar_drills g on g.id = ev.target_id
     where ev.target_type = 'drill'
       and g.topic_id in (select unnest(p_topics))
     group by 1, 2, 3
  )
  select jsonb_build_object(
    'words', coalesce((
      select jsonb_agg(jsonb_build_object('uid', user_id, 'answered', answered, 'correct', correct,
                                          'wrong2', wrong2, 'last', last_at) order by user_id)
        from (select user_id,
                     count(*) as answered,
                     count(*) filter (where ok) as correct,
                     count(*) filter (where ng >= 2) as wrong2,
                     max(last_at) as last_at
                from w group by 1) x), '[]'::jsonb),
    'grammar', coalesce((
      select jsonb_agg(jsonb_build_object('uid', user_id, 'topic', topic, 'answered', answered,
                                          'correct', correct, 'last', last_at) order by user_id, topic)
        from (select user_id, topic,
                     count(*) as answered,
                     count(*) filter (where ok) as correct,
                     max(last_at) as last_at
                from d group by 1, 2) y), '[]'::jsonb),
    'topicTotals', coalesce((
      select jsonb_object_agg(topic_id, n)
        from (select topic_id, count(*) as n
                from grammar_drills
               where topic_id in (select unnest(p_topics))
               group by 1) t), '{}'::jsonb)
  );
$$;

revoke all on function homework_progress(timestamptz, timestamptz, text[], int, int, text[], text[]) from public;
revoke all on function homework_progress(timestamptz, timestamptz, text[], int, int, text[], text[]) from anon;
revoke all on function homework_progress(timestamptz, timestamptz, text[], int, int, text[], text[]) from authenticated;
grant execute on function homework_progress(timestamptz, timestamptz, text[], int, int, text[], text[]) to service_role;

-- ------------------------------------------------------------
-- 生徒のホーム：自分の進み具合（本人の記録だけ）
--   返すのは、期間内に正解した 範囲の qid と 単元の問題 id、単元ごとの問題数。
--   範囲の意味の数（分母）は画面が単語データから数える。
-- ------------------------------------------------------------
create or replace function my_homework_progress(p_id uuid, p_word_formats text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me  text := auth.uid()::text;
  h   homeworks%rowtype;
  t0  timestamptz;
  t1  timestamptz;
begin
  if me is null then
    return null;
  end if;
  select * into h from homeworks where id = p_id and active = true;
  if not found then
    return null;
  end if;
  t0 := (h.start_date::timestamp) at time zone 'Asia/Tokyo';
  t1 := ((h.due_date + 1)::timestamp) at time zone 'Asia/Tokyo';

  return jsonb_build_object(
    'words', coalesce((
      select jsonb_agg(distinct e.target_id)
        from learning_events e
       where e.user_id = me
         and e.at >= t0 and e.at < t1
         and e.action = 'answer' and e.correct = true
         and e.target_type = 'word'
         and h.word_from is not null
         and e.format in (select unnest(p_word_formats))
         and coalesce(e.ctx->>'retry', '') <> 'true'
         and coalesce(e.ctx->>'role', '')  <> 'retry'
         and (case when e.target_id ~ '^[0-9]{1,4}-[0-9]+$' then split_part(e.target_id, '-', 1)::int end)
             between h.word_from and h.word_to), '[]'::jsonb),
    'drills', coalesce((
      select jsonb_agg(distinct e.target_id)
        from learning_events e
        join grammar_drills g on g.id = e.target_id
       where e.user_id = me
         and e.at >= t0 and e.at < t1
         and e.action = 'answer' and e.correct = true
         and e.target_type = 'drill'
         and coalesce(e.ctx->>'retry', '') <> 'true'
         and coalesce(e.ctx->>'role', '')  <> 'retry'
         and g.topic_id = any(h.topics)), '[]'::jsonb),
    'topicTotals', coalesce((
      select jsonb_object_agg(topic_id, n)
        from (select topic_id, count(*) as n from grammar_drills
               where topic_id = any(h.topics) group by 1) t), '{}'::jsonb)
  );
end;
$$;

revoke all on function my_homework_progress(uuid, text[]) from public;
revoke all on function my_homework_progress(uuid, text[]) from anon;
grant execute on function my_homework_progress(uuid, text[]) to authenticated;

commit;
