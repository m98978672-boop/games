-- A shared daily limit for the public builder; only the service role may consume it.
create table if not exists public.playverse_create_daily_quota (
  quota_day date primary key,
  used integer not null default 0 check (used >= 0)
);
alter table public.playverse_create_daily_quota enable row level security;
revoke all on public.playverse_create_daily_quota from public, anon, authenticated;

create or replace function public.playverse_create_consume_quota()
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare consumed integer;
begin
  insert into public.playverse_create_daily_quota (quota_day, used)
    values ((now() at time zone 'UTC')::date, 1)
  on conflict (quota_day) do update
    set used = playverse_create_daily_quota.used + 1
    where playverse_create_daily_quota.used < 20
  returning used into consumed;
  return consumed is not null;
end;
$$;
revoke all on function public.playverse_create_consume_quota() from public, anon, authenticated;
grant execute on function public.playverse_create_consume_quota() to service_role;
