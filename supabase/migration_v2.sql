-- Run this in Supabase > SQL Editor to ensure all columns & tables exist for:
-- 1) Garment size & wear rotation (size, last_worn_at, wear_logs)
-- 2) Body Measurements & Fit profile (profiles)

alter table garments add column if not exists size text;
alter table garments add column if not exists last_worn_at timestamptz;
alter table garments add column if not exists image_hash text;

create table if not exists wear_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid not null references garments(id) on delete cascade,
  worn_at timestamptz not null default now()
);
create index if not exists wear_logs_user_idx on wear_logs (user_id);

create or replace function update_garment_last_worn()
returns trigger as $$
begin
  update garments
     set last_worn_at = new.worn_at
   where id = new.item_id
     and user_id = new.user_id;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_wear_logs_last_worn on wear_logs;
create trigger trg_wear_logs_last_worn
after insert on wear_logs
for each row execute function update_garment_last_worn();

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  preferred_unit text not null default 'in',
  city text not null default 'Lahore',
  fit_preference text not null default 'regular',
  height_cm float8,
  chest_cm float8,
  shoulder_cm float8,
  waist_cm float8,
  hip_cm float8,
  shirt_size text,
  collar_size text,
  pant_waist text,
  pant_type text,
  updated_at timestamptz not null default now()
);

alter table wear_logs enable row level security;
alter table profiles enable row level security;

grant all on table wear_logs, profiles to service_role;
