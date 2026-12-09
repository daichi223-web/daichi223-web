-- 027_ranking_counts_index.sql
-- ランキングの正解数を速く数えるための索引（2026-12-09 ユーザー「ランキングの読み込みに時間がかかる」）。
--
-- ranking_correct_counts_v2・ranking_window_counts は learning_events から「正解した回答（もう一度の再出題を除く）」を
-- 生徒ごとに数える。いまの索引 (user_id, at) では行ごとに表本体を読みに行くので、しばらく使われずに DB の
-- キャッシュが冷えた最初の1回は 1年生331人で約8.7秒かかっていた（2回目からは約0.17秒）。
-- 数える条件と同じ条件の部分索引に (user_id, at) を持たせ、表本体を読まずに数えられるようにする。
-- 条件の式は関数の where と一字一句同じにしておく（違うと使われない）。
--
-- 書き込みを止めないよう concurrently で作る（トランザクションの中では作れないので、このファイルは1文だけ）。
create index concurrently if not exists learning_events_ranking_correct_idx
  on learning_events (user_id, at)
  where action = 'answer'
    and correct = true
    and coalesce(ctx->>'retry', '') <> 'true'
    and coalesce(ctx->>'role', '')  <> 'retry';
