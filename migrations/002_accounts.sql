create table users (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  username text not null,
  display_name text not null,
  password_hash text not null,
  role text not null check (role in ('admin', 'staff')),
  created_at timestamptz not null default now(),
  unique (stage, username)
);

create table sessions (
  id text primary key,
  user_id text not null references users (id),
  stage text not null check (stage in ('production', 'preview')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index sessions_user_idx on sessions (user_id);
