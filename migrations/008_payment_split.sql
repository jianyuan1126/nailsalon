alter table payment_items add column if not exists technician_id text references technicians (id) on delete set null;

create index if not exists payment_items_technician_idx on payment_items (technician_id);
