create table if not exists public.queues (
  code        text primary key,
  data        jsonb not null,
  version     integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.queues enable row level security;
