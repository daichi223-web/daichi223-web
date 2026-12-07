-- ============================================================
-- まちがい・要望の投稿（2026-12-07 ユーザー指示「気付いたところから送れるように、すべてのページの下部にさりげなく」）
-- ============================================================
-- 全ページ下部の「まちがい・要望を送る」から届いたものを持つ表。
-- 書き込みは /api/feedback（service_role。本人確認と入力の検査をしてから insert）、
-- 読み書きは教員画面「要望」タブ（/api/teacher の listFeedback・setFeedbackStatus）だけ。
-- RLS を有効にして policy を作らない＝anon・authenticated からは読めも書けもしない（018_guest_access.sql と同じ考え方）。
-- メールアドレスは持たない（user_id だけ。教員画面では年・組・番号に直して見せる）。

create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid,
  -- 匿名セッション（お試し端末など）から届いたもの
  is_guest boolean not null default false,
  kind text not null check (kind in ('mistake', 'request', 'other')),
  body text not null check (char_length(body) between 1 and 1000),
  -- アプリ内のパス＋クエリ＋ハッシュ（例 /read/texts/xxxx?layer=2#t=s3）
  page text not null check (page like '/%' and char_length(page) <= 300),
  -- 画面に出ていたもの（出題中の語の番号・単元ID など）。受け付ける鍵は api/_feedbackInput.ts が決める
  context jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'done')),
  handled_at timestamptz
);

create index if not exists feedback_created_at_idx on feedback (created_at desc);
-- 送りすぎ対策（同じ人が直近10分に何件か）の数え上げ用
create index if not exists feedback_user_created_idx on feedback (user_id, created_at desc);

alter table feedback enable row level security;
