-- FITTRACK cloud foundation
-- Execute in Supabase SQL Editor. User-owned rows are protected by RLS.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  notes text,
  plan_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid references public.workout_plans(id) on delete set null,
  performed_at timestamptz not null default now(),
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  notes text,
  session_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  measured_at timestamptz not null default now(),
  measurement_type text not null,
  value numeric not null check (value >= 0),
  unit text not null,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.progress_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  caption text,
  storage_path text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.fit_ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable RLS on every table.
alter table public.profiles enable row level security;
alter table public.workout_plans enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.measurements enable row level security;
alter table public.progress_entries enable row level security;
alter table public.fit_ai_conversations enable row level security;

-- Profiles use id as the auth user ID.
drop policy if exists "Users manage own profile" on public.profiles;
create policy "Users manage own profile" on public.profiles
  for all to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Other tables use user_id.
drop policy if exists "Users manage own workout plans" on public.workout_plans;
create policy "Users manage own workout plans" on public.workout_plans
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own workout sessions" on public.workout_sessions;
create policy "Users manage own workout sessions" on public.workout_sessions
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own measurements" on public.measurements;
create policy "Users manage own measurements" on public.measurements
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own progress entries" on public.progress_entries;
create policy "Users manage own progress entries" on public.progress_entries
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own FIT AI conversations" on public.fit_ai_conversations;
create policy "Users manage own FIT AI conversations" on public.fit_ai_conversations
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists workout_plans_user_idx on public.workout_plans(user_id);
create index if not exists workout_sessions_user_date_idx on public.workout_sessions(user_id, performed_at desc);
create index if not exists measurements_user_date_idx on public.measurements(user_id, measured_at desc);
create index if not exists progress_entries_user_date_idx on public.progress_entries(user_id, recorded_at desc);
create index if not exists fit_ai_conversations_user_idx on public.fit_ai_conversations(user_id);

-- Private photo bucket. Never make progress photos public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-private', 'progress-private', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Users access own progress photos" on storage.objects;
create policy "Users access own progress photos" on storage.objects
for all to authenticated
using (bucket_id = 'progress-private' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'progress-private' and (storage.foldername(name))[1] = auth.uid()::text);
