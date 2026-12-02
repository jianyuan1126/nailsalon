alter table users add column if not exists calendar_token text;
alter table users add column if not exists remind_minutes integer not null default 60;

create unique index if not exists users_calendar_token_idx on users (calendar_token) where calendar_token is not null;
