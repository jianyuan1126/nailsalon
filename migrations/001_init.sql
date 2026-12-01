create table technicians (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index technicians_stage_idx on technicians (stage, active, name);

create table customers (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  name text not null,
  phone text not null,
  birth_month smallint not null check (birth_month between 1 and 12),
  birth_day smallint not null check (birth_day between 1 and 31),
  created_at timestamptz not null default now(),
  constraint customers_birthday_check check (
    (birth_month in (1, 3, 5, 7, 8, 10, 12) and birth_day <= 31)
    or (birth_month in (4, 6, 9, 11) and birth_day <= 30)
    or (birth_month = 2 and birth_day <= 29)
  )
);

create index customers_stage_name_idx on customers (stage, name);

create table appointments (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  customer_id text not null references customers (id),
  technician_id text not null references technicians (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text not null default '',
  status text not null default 'booked' check (status in ('booked', 'done', 'cancelled')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index appointments_stage_start_idx on appointments (stage, starts_at);

create table payments (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  customer_id text not null references customers (id),
  technician_id text not null references technicians (id),
  appointment_id text references appointments (id),
  method text not null check (method in ('cash', 'tng')),
  total_cents integer not null check (total_cents >= 0),
  paid_at timestamptz not null default now()
);

create index payments_stage_paid_idx on payments (stage, paid_at desc);

create table payment_items (
  id text primary key,
  payment_id text not null references payments (id) on delete cascade,
  service_key text not null,
  label text not null,
  amount_cents integer not null check (amount_cents >= 0),
  position smallint not null
);

create index payment_items_payment_idx on payment_items (payment_id, position);
