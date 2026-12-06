-- Изолированные таблицы MVP. Применять только в выбранном проекте Supabase.
create table if not exists public.vyruchay_tasks (
  id bigint generated always as identity primary key,
  owner_id bigint not null,
  description text not null check (char_length(description) between 10 and 500),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists vyruchay_tasks_open_idx on public.vyruchay_tasks (id desc) where status = 'open';
create table if not exists public.vyruchay_drafts (
  user_id bigint primary key,
  created_at timestamptz not null default now()
);
create table if not exists public.vyruchay_responses (
  task_id bigint not null references public.vyruchay_tasks(id) on delete cascade,
  user_id bigint not null,
  created_at timestamptz not null default now(),
  primary key(task_id, user_id)
);
create table if not exists public.vyruchay_reports (
  id bigint generated always as identity primary key,
  task_id bigint not null references public.vyruchay_tasks(id),
  reporter_id bigint not null,
  reason text not null check (char_length(reason) between 3 and 500),
  created_at timestamptz not null default now()
);
-- Таблицы недоступны пользователям PostgREST с anon/authenticated ключами.
alter table public.vyruchay_tasks enable row level security;
alter table public.vyruchay_drafts enable row level security;
alter table public.vyruchay_responses enable row level security;
alter table public.vyruchay_reports enable row level security;
revoke all on public.vyruchay_tasks, public.vyruchay_drafts, public.vyruchay_responses, public.vyruchay_reports from anon, authenticated;
revoke all on sequence public.vyruchay_tasks_id_seq, public.vyruchay_reports_id_seq from anon, authenticated;
