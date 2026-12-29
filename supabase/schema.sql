-- ============================================================================
-- IdeaStock - Supabase PostgreSQL Schema & Row Level Security (RLS)
--
-- Supabase ダッシュボードの「SQL Editor」に貼り付けてそのまま実行してください。
-- Row Level Security により、ログインした本人のデータのみアクセス可能になります。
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

-- 3. Row Level Security（本人のデータのみ閲覧・編集・削除を許可）
alter table public.labels enable row level security;
alter table public.ideas enable row level security;

drop policy if exists "labels_select_own" on public.labels;
create policy "labels_select_own" on public.labels
  for select using (auth.uid() = user_id);

drop policy if exists "labels_insert_own" on public.labels;
create policy "labels_insert_own" on public.labels
  for insert with check (auth.uid() = user_id);

drop policy if exists "labels_update_own" on public.labels;
create policy "labels_update_own" on public.labels
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "labels_delete_own" on public.labels;
create policy "labels_delete_own" on public.labels
  for delete using (auth.uid() = user_id);

drop policy if exists "ideas_select_own" on public.ideas;
create policy "ideas_select_own" on public.ideas
  for select using (auth.uid() = user_id);

drop policy if exists "ideas_insert_own" on public.ideas;
create policy "ideas_insert_own" on public.ideas
  for insert with check (auth.uid() = user_id);

drop policy if exists "ideas_update_own" on public.ideas;
create policy "ideas_update_own" on public.ideas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "ideas_delete_own" on public.ideas;
create policy "ideas_delete_own" on public.ideas
  for delete using (auth.uid() = user_id);
