create table if not exists labels (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  name text not null,
  color text not null check (color in ('green', 'rose', 'blue', 'amber', 'violet')),
  created_at timestamptz not null default now(),
  unique (stage, name)
);

alter table appointments add column if not exists label_id text references labels (id) on delete set null;
