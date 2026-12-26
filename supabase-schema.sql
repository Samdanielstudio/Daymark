-- Run this once in your Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)
create table if not exists daymark_sync (
  sync_key text primary key,
  data jsonb not null,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table daymark_sync enable row level security;

-- Allows the Daymark client (using your anon key + personal sync_key) to read/write its sync row.
-- Use a long, private sync_key passphrase in Settings & backup.
create policy "daymark_sync_rw" on daymark_sync
  for all
  using (true)
  with check (true);
