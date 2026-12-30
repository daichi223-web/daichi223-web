-- 035: ランキングの称号（バッジ）で、名前の横に出すものを本人が選ぶ（2026-12-30 ユーザー決定）。
--
-- 称号そのものは、週間・月間の上位10人の記録（026 の ranking_records）から毎回数える（src/lib/rankingBadges.ts）。
-- ここで足すのは、本人が選んだ1つを覚える列だけ。
--   badge … null＝おまかせ（色のいちばん上のもの）、'none'＝付けない、ほかは称号の種類。
--           持っていない種類が入っていても、出すときにおまかせに戻る（api/ranking.ts）。
-- 流すまでは、全員おまかせで出る（選び直しだけが使えない）。

alter table ranking_members add column if not exists badge text
  check (badge is null or badge in ('none', 'tsuki', 'ichi', 'meishobu', 'chitabi', 'tokimeku'));

comment on column ranking_members.badge is
  '名前の横に出す称号。null＝おまかせ、none＝付けない';

notify pgrst, 'reload schema';
