create table if not exists public.playverse_agent_projects (
  id uuid primary key default gen_random_uuid(),
  project_code_hash text not null unique,
  title text not null default 'Новая игра',
  idea text not null default '',
  repository jsonb,
  html text not null default '',
  summary text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists playverse_agent_projects_updated_at_idx
  on public.playverse_agent_projects (updated_at desc);

alter table public.playverse_agent_projects enable row level security;
revoke all on table public.playverse_agent_projects from anon, authenticated;

create table if not exists public.playverse_agent_rate_limits (
  id bigint generated always as identity primary key,
  scope_hash text not null,
  action text not null check (action in ('create', 'generate', 'revise')),
  created_at timestamptz not null default now()
);

create index if not exists playverse_agent_rate_limits_scope_action_time_idx
  on public.playverse_agent_rate_limits (scope_hash, action, created_at desc);
create index if not exists playverse_agent_rate_limits_created_at_idx
  on public.playverse_agent_rate_limits (created_at);

alter table public.playverse_agent_rate_limits enable row level security;
revoke all on table public.playverse_agent_rate_limits from anon, authenticated;
