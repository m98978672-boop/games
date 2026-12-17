create table if not exists public.marketplace_ai_rate_limits (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists marketplace_ai_rate_limits_ip_created_idx
  on public.marketplace_ai_rate_limits (ip_hash, created_at desc);

alter table public.marketplace_ai_rate_limits enable row level security;
revoke all on public.marketplace_ai_rate_limits from public, anon, authenticated;

create or replace function public.marketplace_ai_allow_request(p_ip_hash text, p_limit integer default 5)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  recent_count integer;
begin
  if p_ip_hash is null or length(p_ip_hash) < 32 or p_limit < 1 or p_limit > 20 then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtext(p_ip_hash));
  delete from public.marketplace_ai_rate_limits where created_at < now() - interval '2 hours';
  select count(*) into recent_count
    from public.marketplace_ai_rate_limits
    where ip_hash = p_ip_hash and created_at > now() - interval '1 hour';
  if recent_count >= p_limit then
    return false;
  end if;
  insert into public.marketplace_ai_rate_limits (ip_hash) values (p_ip_hash);
  return true;
end;
$$;

revoke all on function public.marketplace_ai_allow_request(text, integer) from public, anon, authenticated;
grant execute on function public.marketplace_ai_allow_request(text, integer) to service_role;
