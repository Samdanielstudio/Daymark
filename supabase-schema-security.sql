-- =============================================================================
-- Daymark Security Architecture (Supabase-Only · Incremental Migration)
-- Run in Supabase Dashboard -> SQL Editor.
-- Does NOT drop or overwrite existing `daymark_sync` or user data.
-- =============================================================================

-- 1. Core authenticated tables
create table if not exists profiles (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null,
  color text not null default '#5D7296',
  is_admin boolean not null default false,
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
  created_by text not null references profiles(id) on delete cascade,
  assigned_to text[] not null default array[]::text[],
  recurrence jsonb not null default '{"freq":"none"}'::jsonb,
  completed_dates jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Security audit log (NEVER store passwords, tokens, or recovery secrets here)
create table if not exists security_audit_log (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  actor_uid uuid references auth.users(id) on delete set null,
  target_profile_id text references profiles(id) on delete set null,
  status text not null check (status in ('success', 'failure')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 2. Auto-update `updated_at` trigger
create or replace function daymark_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated on profiles;
create trigger trg_profiles_updated before update on profiles
  for each row execute function daymark_touch_updated_at();

drop trigger if exists trg_profile_settings_updated on profile_settings;
create trigger trg_profile_settings_updated before update on profile_settings
  for each row execute function daymark_touch_updated_at();

drop trigger if exists trg_dashboard_layouts_updated on dashboard_layouts;
create trigger trg_dashboard_layouts_updated before update on dashboard_layouts
  for each row execute function daymark_touch_updated_at();

drop trigger if exists trg_shared_tasks_updated on shared_tasks;
create trigger trg_shared_tasks_updated before update on shared_tasks
  for each row execute function daymark_touch_updated_at();

-- 3. Enable Row Level Security (RLS) on every sensitive table
alter table profiles enable row level security;
alter table profile_settings enable row level security;
alter table dashboard_layouts enable row level security;
alter table shared_tasks enable row level security;
alter table security_audit_log enable row level security;

-- 4. Strict ownership & membership policies
create policy "profiles_select_own" on profiles
  for select using (auth.uid() = owner_id);
create policy "profiles_insert_own" on profiles
  for insert with check (auth.uid() = owner_id);
create policy "profiles_update_own" on profiles
  for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "profiles_delete_own" on profiles
  for delete using (auth.uid() = owner_id);

create policy "profile_settings_own_all" on profile_settings
  for all
  using (exists (select 1 from profiles p where p.id = profile_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from profiles p where p.id = profile_id and p.owner_id = auth.uid()));

create policy "dashboard_layouts_own_all" on dashboard_layouts
  for all
  using (exists (select 1 from profiles p where p.id = profile_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from profiles p where p.id = profile_id and p.owner_id = auth.uid()));

create policy "shared_tasks_member_rw" on shared_tasks
  for all
  using (exists (
    select 1 from profiles p
    where p.owner_id = auth.uid() and (p.id = created_by or p.id = any(assigned_to))
  ))
  with check (exists (
    select 1 from profiles p
    where p.owner_id = auth.uid() and (p.id = created_by or p.id = any(assigned_to))
  ));

create policy "audit_log_read_own" on security_audit_log
  for select using (
    actor_uid = auth.uid()
    or exists (select 1 from profiles p where p.id = target_profile_id and p.owner_id = auth.uid())
  );
create policy "audit_log_insert_authenticated" on security_audit_log
  for insert with check (auth.uid() is not null);

-- 5. Private Storage bucket for attachments & avatars (never public)
insert into storage.buckets (id, name, public)
values ('daymark-attachments', 'daymark-attachments', false)
on conflict (id) do nothing;

create policy "attachments_own_rw" on storage.objects
  for all
  using (bucket_id = 'daymark-attachments' and auth.uid()::text = (storage.foldername(name))[1])
  with check (bucket_id = 'daymark-attachments' and auth.uid()::text = (storage.foldername(name))[1]);

-- 6. Checklist to complete in Supabase Dashboard:
--   • Auth -> Providers -> Email: enable email/password auth, minimum password length 12.
--   • Auth -> MFA: enable TOTP MFA for the dedicated administrator recovery account.
--   • Database -> Backups: verify scheduled backups are active for your plan.
--   • Never expose `service_role` keys in frontend code or public env vars.
--   • After Sam & Vino create their Supabase Auth accounts, tighten `daymark_sync` RLS
--     so each user can only access their own `sync_key`.
