alter table technicians add column if not exists phone text not null default '';
alter table technicians add column if not exists email text not null default '';
alter table technicians add column if not exists position text not null default '';
alter table technicians add column if not exists joined_on date;

alter table users add column if not exists technician_id text references technicians (id);

alter table customers add column if not exists notes text not null default '';
alter table customers add column if not exists phone_digits text not null default '';
alter table customers alter column birth_month drop not null;
alter table customers alter column birth_day drop not null;
update customers set phone_digits = regexp_replace(phone, '[^0-9]', '', 'g') where phone_digits = '';

do $$
begin
  if not exists (
    select 1 from customers
    where phone_digits <> ''
    group by stage, phone_digits
    having count(*) > 1
  ) then
    execute 'create unique index if not exists customers_phone_digits_idx on customers (stage, phone_digits) where phone_digits <> ''''';
  end if;
end $$;

create table if not exists service_categories (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  name text not null,
  sort_order integer not null default 0,
  unique (stage, name)
);

create table if not exists services (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  key text not null,
  name text not null,
  price_cents integer,
  duration_minutes integer not null default 0 check (duration_minutes >= 0 and duration_minutes <= 480),
  category_id text not null references service_categories (id),
  manual_price boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (stage, key),
  check (manual_price or price_cents is not null)
);

create index if not exists services_stage_idx on services (stage, active, sort_order);

create table if not exists staff_hours (
  technician_id text not null references technicians (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  working boolean not null default true,
  start_time text not null,
  end_time text not null,
  break_start text,
  break_end text,
  primary key (technician_id, weekday)
);

create table if not exists staff_leave (
  id text primary key,
  technician_id text not null references technicians (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  note text not null default '',
  check (ends_on >= starts_on)
);

create index if not exists staff_leave_tech_idx on staff_leave (technician_id, starts_on);

do $$
declare
  cname text;
begin
  for cname in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'appointments'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%booked%'
  loop
    execute format('alter table appointments drop constraint %I', cname);
  end loop;
end $$;

update appointments set status = 'confirmed' where status = 'booked';
update appointments set status = 'completed' where status = 'done';
alter table appointments alter column status set default 'confirmed';

do $$
begin
  if not exists (
    select 1
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    where rel.relname = 'appointments' and con.conname = 'appointments_status_check'
  ) then
    alter table appointments
      add constraint appointments_status_check
      check (status in ('pending', 'confirmed', 'completed', 'cancelled', 'no_show'));
  end if;
end $$;

alter table appointments add column if not exists walk_in boolean not null default false;

create table if not exists appointment_services (
  id text primary key,
  appointment_id text not null references appointments (id) on delete cascade,
  service_id text,
  service_key text not null,
  name text not null,
  price_cents integer,
  duration_minutes integer not null default 0,
  manual_price boolean not null default false,
  position smallint not null
);

create index if not exists appointment_services_appointment_idx on appointment_services (appointment_id, position);
create index if not exists appointments_staff_span_idx on appointments (stage, technician_id, starts_at, ends_at);

do $$
begin
  create extension if not exists btree_gist;
exception when others then
  null;
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'btree_gist')
     and not exists (
       select 1 from pg_constraint where conname = 'appointments_no_overlap'
     ) then
    alter table appointments
      add constraint appointments_no_overlap
      exclude using gist (
        stage with =,
        technician_id with =,
        tstzrange(starts_at, ends_at, '[)') with &&
      ) where (status in ('pending', 'confirmed', 'completed'));
  end if;
exception when others then
  null;
end $$;

alter table payments add column if not exists status text not null default 'paid';
alter table payments add column if not exists subtotal_cents integer not null default 0;
alter table payments add column if not exists charges_cents integer not null default 0;
update payments set subtotal_cents = total_cents where subtotal_cents = 0 and total_cents > 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    where rel.relname = 'payments' and con.conname = 'payments_status_check'
  ) then
    alter table payments add constraint payments_status_check check (status in ('paid', 'void'));
  end if;
end $$;

alter table payment_items add column if not exists kind text not null default 'service';
alter table payment_items add column if not exists duration_minutes integer not null default 0;

create table if not exists customer_photos (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  customer_id text not null references customers (id) on delete cascade,
  content_type text not null,
  bytes bytea not null,
  caption text not null default '',
  created_at timestamptz not null default now(),
  check (octet_length(bytes) <= 1500000)
);

create index if not exists customer_photos_customer_idx on customer_photos (customer_id, created_at desc);

create table if not exists birthday_reminders (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  customer_id text not null references customers (id) on delete cascade,
  year smallint not null,
  contacted_at timestamptz,
  contacted_by text,
  unique (stage, customer_id, year)
);

create table if not exists audit_logs (
  id text primary key,
  stage text not null check (stage in ('production', 'preview')),
  actor_id text,
  action text not null,
  entity text not null,
  entity_id text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_stage_idx on audit_logs (stage, created_at desc);
