-- Outfit planner: one row per user per day. Run once in Supabase > SQL Editor (free tier is fine).
create table if not exists planner_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date_str text not null,                 -- YYYY-MM-DD
  garment_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, date_str)
);
create index if not exists planner_entries_user_idx on planner_entries (user_id, date_str);

alter table planner_entries enable row level security;
grant all on table planner_entries to service_role;
