-- 036: ランキングの二つ名（前の言葉＋後ろの言葉）を本人が選ぶ（2026-12-30 ユーザー決定）。
--
-- 言葉の一覧と、持っているかの決まりは src/lib/rankingFutatsuna.ts。ここで足すのは、選んだ組み合わせを覚える列だけ。
--   futatsuna … null＝付けない、ほかは "前の言葉の id|後ろの言葉の id"（例 'yuyushiki|utayomi'）。
--               知らない id・持っていない言葉が入っていても、出すときに外れる（api/ranking.ts）。
-- 流すまでは、だれにも二つ名は出ない（選ぶと「まだ使えません」と出る）。

alter table ranking_members add column if not exists futatsuna text
  check (futatsuna is null or futatsuna ~ '^[a-z]{1,30}\|[a-z]{1,30}$');

comment on column ranking_members.futatsuna is
  '名前の下に出す二つ名。"前の言葉の id|後ろの言葉の id"。null＝付けない';

notify pgrst, 'reload schema';
