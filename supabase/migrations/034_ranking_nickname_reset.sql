-- 034: 先生がニックネームを外して匿名に戻す（2026-12-22 ユーザー指示
--      「生徒のニックネームに不適切なものがいた場合直すように指示するか、こちらで匿名に戻すかできるか」）
--
-- 教員画面の「みんなの頑張り」タブの「匿名に戻す」（api/_teacher_ranking.ts の resetRankingNickname）が、
-- nickname・nickname_key を null にして、外した時刻と外した名前の鍵をここに残す。
--   nickname_reset_at  … 外した時刻。本人が新しいニックネームを入れたら null に戻す（api/ranking.ts の update）。
--                        null でない間、本人の画面に「先生がニックネームを外しました。入れ直せます」と出す。
--   nickname_reset_keys … 外した名前の鍵（rankingRules.ts の nicknameKey の形）の並び。同じ名前の入れ直しを断るために残す。
--                         画面には返さない。外されるたびに後ろへ足す（api 側で新しい20個まで）。
-- 列を足すだけ。今ある行は null のまま。「非表示にする」（hidden_by_teacher）は今までどおり別に残る。

alter table ranking_members add column if not exists nickname_reset_at timestamptz;
alter table ranking_members add column if not exists nickname_reset_keys text[];

comment on column ranking_members.nickname_reset_at is
  '先生がニックネームを外した時刻。本人が入れ直したら null';
comment on column ranking_members.nickname_reset_keys is
  '先生が外したニックネームの鍵の並び。同じ名前の入れ直しを断る';

notify pgrst, 'reload schema';
