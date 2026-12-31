-- ============================================================
-- 038_staff_owners.sql
--
-- 全校の管理者を、共通の ID・パスワードではなく、本人の古文単アカウントで決める（2026-12-31 ユーザー指示「全体の管理は私がしたい」）。
-- この表に行がある人は、/teacher を開くだけで全校の画面に入れる（api/_ownerAccess.ts）。設計 = docs/staff-access-design.md
--
-- 権限: RLS を有効にして policy を作らない＝anon・authenticated からは読めも書けもしない。
--   画面から行を足す・消す操作は作らない（全校の権限が画面の操作で広がらないように）。だれの行かは、公開リポジトリに書かない。
-- 今ある表・関数は変えない。
--
-- 適用: supabase db query --linked -f supabase/migrations/038_staff_owners.sql（db push は使わない）。DB が先・アプリが後
-- ============================================================

begin;

create table if not exists staff_owners (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table staff_owners enable row level security;
revoke all on table staff_owners from anon, authenticated;

notify pgrst, 'reload schema';

commit;
