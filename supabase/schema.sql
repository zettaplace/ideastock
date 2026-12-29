-- ============================================================================
-- IdeaStock - Supabase PostgreSQL Schema & Row Level Security (RLS)
--
-- Supabase Postgres Best Practices 準拠:
-- - `TO authenticated` で対象ロールを明示し、`anon` からは完全遮断
-- - `(select auth.uid())` で initPlan キャッシュを効かせて高速化
-- - UPDATE ポリシーに `USING` と `WITH CHECK` の両方を付与して user_id 改ざんを防止
-- ============================================================================

-- 1. ラベルテーブル
create table if not exists public.labels (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  color_key text not null default 'sky',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1
);

create index if not exists idx_labels_user_updated
  on public.labels (user_id, updated_at desc);

-- 2. アイデアテーブル
create table if not exists public.ideas (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text not null default '',
  raw_transcript text,
  label_ids jsonb not null default '[]'::jsonb,
  source text not null default 'text' check (source in ('voice', 'text')),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1
);

create index if not exists idx_ideas_user_updated
  on public.ideas (user_id, updated_at desc);

-- 3. Data API 権限設定（未ログイン anon からはアクセス不可、ログイン済み authenticated のみ許可）
revoke all on public.labels from anon;
revoke all on public.ideas from anon;
grant select, insert, update, delete on public.labels to authenticated;
grant select, insert, update, delete on public.ideas to authenticated;

-- 4. Row Level Security（本人のデータのみ閲覧・編集・削除を許可）
alter table public.labels enable row level security;
alter table public.ideas enable row level security;

drop policy if exists "labels_select_own" on public.labels;
create policy "labels_select_own" on public.labels
  for select to authenticated
  using ( (select auth.uid()) = user_id );

drop policy if exists "labels_insert_own" on public.labels;
create policy "labels_insert_own" on public.labels
  for insert to authenticated
  with check ( (select auth.uid()) = user_id );

drop policy if exists "labels_update_own" on public.labels;
create policy "labels_update_own" on public.labels
  for update to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

drop policy if exists "labels_delete_own" on public.labels;
create policy "labels_delete_own" on public.labels
  for delete to authenticated
  using ( (select auth.uid()) = user_id );

drop policy if exists "ideas_select_own" on public.ideas;
create policy "ideas_select_own" on public.ideas
  for select to authenticated
  using ( (select auth.uid()) = user_id );

drop policy if exists "ideas_insert_own" on public.ideas;
create policy "ideas_insert_own" on public.ideas
  for insert to authenticated
  with check ( (select auth.uid()) = user_id );

drop policy if exists "ideas_update_own" on public.ideas;
create policy "ideas_update_own" on public.ideas
  for update to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

drop policy if exists "ideas_delete_own" on public.ideas;
create policy "ideas_delete_own" on public.ideas
  for delete to authenticated
  using ( (select auth.uid()) = user_id );
