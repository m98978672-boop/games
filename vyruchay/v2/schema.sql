-- Вторая версия: отдельные таблицы, не изменяет текущие задачи.
create table public.vyruchay_v2_tasks (
 id bigint generated always as identity primary key, owner_id bigint not null,
 category text not null check (category in ('referral','testing','advice','other')),
 description text not null check (char_length(description) between 10 and 500),
 status text not null default 'open' check (status in ('open','closed')),
 created_at timestamptz not null default now()
);
create index on public.vyruchay_v2_tasks (category, id desc) where status = 'open';
create table public.vyruchay_v2_conversations (
 id bigint generated always as identity primary key,
 task_id bigint not null references public.vyruchay_v2_tasks(id),
 owner_id bigint not null, helper_id bigint not null,
 status text not null default 'pending' check (status in ('pending','active','stopped')),
 owner_done boolean not null default false, helper_done boolean not null default false,
 created_at timestamptz not null default now(),
 check(owner_id <> helper_id), unique(task_id,helper_id)
);
create table public.vyruchay_v2_ratings (
 conversation_id bigint not null references public.vyruchay_v2_conversations(id),
 rater_id bigint not null, subject_id bigint not null,
 stars smallint not null check(stars between 1 and 5), created_at timestamptz not null default now(),
 primary key(conversation_id,rater_id), check(rater_id <> subject_id)
);
create table public.vyruchay_v2_reports (
 id bigint generated always as identity primary key, reporter_id bigint not null,
 task_id bigint references public.vyruchay_v2_tasks(id),
 conversation_id bigint references public.vyruchay_v2_conversations(id),
 reason text not null check(char_length(reason) between 3 and 500), created_at timestamptz not null default now(),
 check((task_id is not null)::integer + (conversation_id is not null)::integer = 1)
);
create table public.vyruchay_v2_drafts (
 user_id bigint primary key, state text not null check(state in ('choose_category','write_description')),
 category text check(category in ('referral','testing','advice','other')), created_at timestamptz not null default now()
);
-- До публикации API все обращения идут только через доверенный сервер.
alter table public.vyruchay_v2_tasks enable row level security;
alter table public.vyruchay_v2_conversations enable row level security;
alter table public.vyruchay_v2_ratings enable row level security;
alter table public.vyruchay_v2_reports enable row level security;
alter table public.vyruchay_v2_drafts enable row level security;
revoke all on public.vyruchay_v2_tasks, public.vyruchay_v2_conversations, public.vyruchay_v2_ratings, public.vyruchay_v2_reports, public.vyruchay_v2_drafts from anon, authenticated;
revoke all on sequence public.vyruchay_v2_tasks_id_seq, public.vyruchay_v2_conversations_id_seq, public.vyruchay_v2_reports_id_seq from anon, authenticated;
-- Простейшее ограничение частоты сообщений, атомарно на пользователя.
create table public.vyruchay_v2_rate_limits (
 user_id bigint primary key, window_start timestamptz not null default now(), count integer not null default 0
);
alter table public.vyruchay_v2_rate_limits enable row level security;
revoke all on public.vyruchay_v2_rate_limits from anon, authenticated;
create function public.vyruchay_v2_consume_rate(p_user_id bigint) returns boolean
language plpgsql security invoker set search_path = public, pg_temp as $$
declare n integer;
begin
 insert into public.vyruchay_v2_rate_limits(user_id,window_start,count) values (p_user_id,now(),1)
 on conflict (user_id) do update set
 window_start = case when vyruchay_v2_rate_limits.window_start < now() - interval '1 minute' then now() else vyruchay_v2_rate_limits.window_start end,
 count = case when vyruchay_v2_rate_limits.window_start < now() - interval '1 minute' then 1 else least(vyruchay_v2_rate_limits.count + 1, 1000000) end
 returning count into n;
 return n <= 20;
end $$;
revoke all on function public.vyruchay_v2_consume_rate(bigint) from public, anon, authenticated;
grant execute on function public.vyruchay_v2_consume_rate(bigint) to service_role;
