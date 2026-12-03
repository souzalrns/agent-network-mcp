-- Apply to the existing Supabase database. Command data is server-only.
create table if not exists public.command_missions (
  id uuid primary key default gen_random_uuid(),
  project_id text not null,
  mission jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.command_messages (
  id uuid primary key default gen_random_uuid(),
  project_id text not null,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists command_missions_project_created_idx
  on public.command_missions (project_id, created_at desc, id desc);
create index if not exists command_messages_project_created_idx
  on public.command_messages (project_id, created_at desc, id desc);

alter table public.command_missions enable row level security;
alter table public.command_messages enable row level security;
revoke all on public.command_missions, public.command_messages from public, anon, authenticated;
grant select, insert, update on public.command_missions to service_role;
grant select, insert on public.command_messages to service_role;

-- Compare-and-swap prevents concurrent workers from claiming the same mission.
alter table public.command_missions add column if not exists revision integer not null default 0;
create index if not exists command_missions_queue_idx
  on public.command_missions (project_id, (mission->>'status'), updated_at, id);
