create table if not exists bookmarks (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  name text not null,
  color text not null check (color in ('green', 'rose', 'blue', 'amber', 'violet', 'red')),
  created_at timestamptz not null default now(),
  unique (stage, name)
);

create table if not exists bookmark_marks (
  id text primary key,
  bookmark_id text not null references bookmarks (id) on delete cascade,
  technician_id text references technicians (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create index if not exists bookmark_marks_span_idx on bookmark_marks (starts_on, ends_on);
