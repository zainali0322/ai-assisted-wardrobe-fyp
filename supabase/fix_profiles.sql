-- Run in Supabase > SQL Editor AFTER schema.sql, migration_v2.sql and planner.sql. Safe to run twice.
alter table profiles add column if not exists shoe_size text;
alter table profiles add column if not exists foot_length_cm float8;
notify pgrst, 'reload schema';
