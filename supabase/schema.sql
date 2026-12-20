-- Run this once in Supabase > SQL Editor (new project, or after dropping the old garments table).
-- Login uses Supabase Auth (Authentication > Providers > Email). Every row belongs to a user.

create table if not exists garments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  image_url text not null,
  storage_path text,
  category text not null default 'unknown',
  colors text[] not null default '{}',
  pattern text not null default 'other',
  formality int not null default 2 check (formality between 1 and 5),
  seasons text[] not null default '{}',
  is_available boolean not null default true,
  user_verified boolean not null default false,
  embedding float8[],                       -- search vector for "Ask Your Wardrobe", filled by the API
  created_at timestamptz not null default now()
);
create index if not exists garments_user_idx on garments (user_id);

create table if not exists saved_outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  occasion text not null default '',
  item_ids uuid[] not null,
  explanation text not null default '',
  score int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists saved_outfits_user_idx on saved_outfits (user_id);

-- RLS on with no policies: only the server's secret key can read/write (the app talks to our API).
alter table garments enable row level security;
alter table saved_outfits enable row level security;

-- Newer Supabase projects do NOT give the API roles access to new tables automatically
-- ("permission denied for table garments"). Our server uses the secret (service_role) key, so grant it.
-- The app itself never touches these tables directly (RLS above blocks anon/authenticated).
grant usage on schema public to service_role;
grant all on table garments, saved_outfits to service_role;

-- Public photo bucket (file names are random UUIDs under the user's id).
insert into storage.buckets (id, name, public) values ('garments', 'garments', true)
  on conflict (id) do nothing;
