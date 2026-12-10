alter table users add column if not exists avatar_type text;
alter table users add column if not exists avatar_bytes bytea;
alter table users add column if not exists avatar_at timestamptz;
