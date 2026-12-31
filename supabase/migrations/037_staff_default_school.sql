-- ============================================================
-- 037_staff_default_school.sql
--
-- 浦和高校（default）の先生も、管理画面に招待できるようにする（2026-12-31 ユーザー指示「浦和高校の他の先生も招待する」）。
-- 032 の check のうち「default を入れない」だけを外す。学校の名前の形の決まりは残す。
-- default の教材公開は全校に出るので、浦和高校の先生には見るだけにする（api/textPublications.ts）。
--
-- 今ある行・関数・権限は変えない。何度流しても同じ結果になる。
-- 適用: supabase db query --linked -f supabase/migrations/037_staff_default_school.sql（db push は使わない）。DB が先・アプリが後
-- ============================================================

begin;

alter table staff_access drop constraint if exists staff_access_cohort_check;
alter table staff_access add constraint staff_access_cohort_check check (cohort ~ '^[A-Za-z0-9_-]{1,40}$');

alter table staff_invites drop constraint if exists staff_invites_cohort_check;
alter table staff_invites add constraint staff_invites_cohort_check check (cohort ~ '^[A-Za-z0-9_-]{1,40}$');

commit;
