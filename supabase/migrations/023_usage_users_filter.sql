-- ============================================================
-- 023_usage_users_filter.sql
--
-- 教員画面「利用状況」が statement timeout（8秒）で開けなくなったのを直す（2026-12-08）。
--   画面: {"error":"usage_by_area: canceling statement due to statement timeout"}
--
-- 原因:
--   集計関数（016・017・019・020・021）は、生徒の絞り込みを
--       (p_users is null or user_id = any(p_users))
--   と書いている。SQL 関数の中では p_users が定数にならないので、PostgreSQL は1行ごとに
--   配列の先頭から順に比べる（登録366人 × 直近30日 約12万行）。本番の実測で、この条件だけで
--   1回の走査に 0.75〜2.7 秒かかっていた（絞り込みなしは 0.03〜0.2 秒）。
--   利用状況タブは4つの関数を同時に呼ぶので、合計が上限の8秒（authenticator の statement_timeout。
--   service_role はこれを引き継ぐ）に届いた。直近7日で記録が約6.4万行増えたことで表に出た。
--
-- 直し方:
--       (p_users is null or user_id in (select unnest(p_users)))
--   に変える。PostgreSQL は副問い合わせの結果をハッシュ表にして1回で引く（同じ条件の実測で約 0.07 秒）。
--   意味は同じ（user_id は not null。配列が空なら0件、null なら全員）。
--
-- やり方:
--   関数の本体を写し直さず、いまある定義（pg_get_functiondef）のこの1か所だけを置き換えて作り直す。
--   こうすると、ほかの行は1字も変わらない。create or replace なので実行権（service_role だけ）もそのまま。
--   対象 = usage_by_area / usage_ranges / usage_daily_users / usage_daily_counts /
--          usage_stumbles / usage_stumble_users / usage_writing_answers（各1か所）
--   何度流しても同じ結果になる（置き換える所が無ければ何もしない）。
--
-- 適用: supabase db query --linked -f supabase/migrations/023_usage_users_filter.sql（db push は使わない）
-- ============================================================

begin;

do $$
declare
  r record;
  def text;
  newdef text;
  n int := 0;
begin
  for r in
    select p.oid, p.proname
      from pg_proc p
      join pg_namespace ns on ns.oid = p.pronamespace
     where ns.nspname = 'public'
       and p.proname in ('usage_by_area', 'usage_ranges', 'usage_daily_users', 'usage_daily_counts',
                         'usage_stumbles', 'usage_stumble_users', 'usage_writing_answers')
     order by p.proname
  loop
    def := pg_get_functiondef(r.oid);
    newdef := replace(def, '= any(p_users)', 'in (select unnest(p_users))');
    if newdef <> def then
      execute newdef;
      n := n + 1;
    end if;
  end loop;
  raise notice '023: 書き換えた関数 = %', n;
end $$;

notify pgrst, 'reload schema';

commit;
