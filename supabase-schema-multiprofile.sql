-- Optional relational multi-profile schema with Supabase Auth & Row Level Security (RLS).
-- The existing `daymark_sync` table continues to work untouched for instant per-profile cloud sync
-- (`samdaniel-main` for Sam, `vino-main` for Vino).
-- Run this in your Supabase SQL Editor when enabling authenticated multi-profile RLS tables.

create table if not exists profiles (
  id text primary key,
  owner_id uuid references auth.users(id) on delete cascade,
  display_name text not null,
  color text not null default '#5D7296',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists profile_settings (
  profile_id text primary key references profiles(id) on delete cascade,
  currency text not null default 'INR',
  notify boolean not null default false,
  maint_thresholds jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists dashboard_layouts (
  profile_id text primary key references profiles(id) on delete cascade,
  widgets jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists shared_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category_id text not null default 'task-other',
  assigned_to text[] not null default array['samdaniel-main', 'vino-main'],
  recurrence jsonb not null default '{"freq":"none"}'::jsonb,
  completed_dates jsonb not null default '{}'::jsonb,
  created_by text references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table profiles enable row level security;
alter table profile_settings enable row level security;
alter table dashboard_layouts enable row level security;
alter table shared_tasks enable row level security;

create policy "profiles_owner_rw" on profiles
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "profile_settings_owner_rw" on profile_settings
  for all using (
    exists (select 1 from profiles p where p.id = profile_id and p.owner_id = auth.uid())
  ) with check (
    exists (select 1 from profiles p where p.id = profile_id and p.owner_id = auth.uid())
  );

create policy "dashboard_layouts_owner_rw" on dashboard_layouts
  for all using (
    exists (select 1 from profiles p where p.id = profile_id and p.owner_id = auth.uid())
  ) with check (
    exists (select 1 from profiles p where p.id = profile_id and p.owner_id = auth.uid())
  );

create policy "shared_tasks_member_rw" on shared_tasks
  for all using (
    exists (select 1 from profiles p where p.owner_id = auth.uid() and p.id = any(assigned_to))
  ) with check (
    exists (select 1 from profiles p where p.owner_id = auth.uid() and p.id = any(assigned_to))
  );

-- Seed Sam and Vino once (idempotent)
insert into profiles (id, display_name, color)
values
  ('samdaniel-main', 'Sam', '#5D7296'),
  ('vino-main', 'Vino', '#B57B8C')
on conflict (id) do nothing;
