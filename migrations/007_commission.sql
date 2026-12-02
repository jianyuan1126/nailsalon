create table if not exists commission_tiers (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  position smallint not null,
  min_cents integer not null check (min_cents >= 0),
  max_cents integer not null check (max_cents >= min_cents),
  rate_bps integer not null check (rate_bps >= 0 and rate_bps <= 10000),
  unique (stage, position)
);
