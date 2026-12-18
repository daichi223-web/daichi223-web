-- ============================================================
-- 032_staff_access.sql
--
-- 管理画面を学校ごとに分ける（2026-12-18 ユーザー指示。設計 = docs/staff-access-design.md）。
--   共通の ID・パスワードで入る人は、これまでどおり全校のすべての操作ができる。
--   ほかの学校の先生は、自分の古文単アカウント（@spec.ed.jp）で入り、自分の学校の分だけを扱う。
--   その権限は、本人が変えられる profiles.cohort（学校）やメールではなく、この表だけで決める。
--
-- 表:
--   staff_access  … 先生のアカウントと、扱える学校（cohort）。active=false で止める
--   staff_invites … 招待（1回だけ・期限つき）。トークンは SHA-256 のハッシュだけを持つ
-- 関数:
--   accept_staff_invite(p_hash, p_user) … 招待を1回だけ使って権限を付ける。使えない招待なら null
--
-- 権限: RLS を有効にして policy を作らない＝anon・authenticated からは読めも書けもしない。
--   読み書きは /api/teacher（api/_teacher_staff.ts・api/_staffAccess.ts。service_role）だけ。
-- 今ある表・関数は変えない。
--
-- 適用: supabase db query --linked -f supabase/migrations/032_staff_access.sql（db push は使わない）
-- ============================================================

begin;

create table if not exists staff_access (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  -- 画面に出す ID（user_id は外に出さない）
  sid        uuid not null unique default gen_random_uuid(),
  -- default は全校共通の教材を兼ねるので、学校の先生の権限には使わない
  cohort     text not null check (cohort ~ '^[A-Za-z0-9_-]{1,40}$' and cohort <> 'default'),
  active     boolean not null default true,
  stopped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists staff_invites (
  id         uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  cohort     text not null check (cohort ~ '^[A-Za-z0-9_-]{1,40}$' and cohort <> 'default'),
  created_by text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  used_at    timestamptz,
  used_by    uuid references auth.users(id) on delete set null
);

create index if not exists staff_invites_used_by_idx on staff_invites (used_by);

alter table staff_access enable row level security;
alter table staff_invites enable row level security;
revoke all on table staff_access, staff_invites from anon, authenticated;

-- 同時に2回使われても、行のロックで片方だけが通る。
-- 権限を止めた先生は、止める前に作られた招待では戻れない（新しい招待が要る）。
create or replace function accept_staff_invite(p_hash text, p_user uuid)
returns text
language plpgsql
set search_path = public
as $$
declare
  v_id uuid;
  v_cohort text;
begin
  select i.id, i.cohort into v_id, v_cohort
    from staff_invites i
   where i.token_hash = p_hash
     and i.used_at is null
     and i.revoked_at is null
     and i.expires_at > now()
     and not exists (
       select 1 from staff_access a
        where a.user_id = p_user and not a.active and a.stopped_at >= i.created_at)
   for update of i;
  if v_id is null then
    return null;
  end if;

  update staff_invites set used_at = now(), used_by = p_user where id = v_id;
  insert into staff_access (user_id, cohort) values (p_user, v_cohort)
  on conflict (user_id) do update
    set cohort = excluded.cohort, active = true, stopped_at = null, updated_at = now();
  return v_cohort;
end;
$$;

revoke all on function accept_staff_invite(text, uuid) from public, anon, authenticated;
grant execute on function accept_staff_invite(text, uuid) to service_role;

notify pgrst, 'reload schema';

commit;
