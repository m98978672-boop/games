-- Privacy-preserving usage statistics: IDs and update IDs only; no message text.
create table public.vyruchay_v2_usage_events (
 update_id bigint primary key, user_id bigint not null, created_at timestamptz not null default now()
);
create index on public.vyruchay_v2_usage_events(user_id);
alter table public.vyruchay_v2_usage_events enable row level security;
revoke all on public.vyruchay_v2_usage_events from public, anon, authenticated;
create function public.vyruchay_v2_record_event(p_update_id bigint, p_user_id bigint) returns void
language sql security invoker set search_path=public,pg_temp as $$
 insert into public.vyruchay_v2_usage_events(update_id,user_id) values(p_update_id,p_user_id) on conflict (update_id) do nothing;
$$;
create function public.vyruchay_v2_usage_summary(p_exclude bigint) returns jsonb
language sql stable security invoker set search_path=public,pg_temp as $$
 select jsonb_build_object(
  'users', (select count(*) from (select user_id from public.vyruchay_v2_rate_limits union select user_id from public.vyruchay_v2_usage_events) u where user_id<>p_exclude),
  'operations', (select count(*) from public.vyruchay_v2_usage_events where user_id<>p_exclude),
  'since', (select min(created_at) from public.vyruchay_v2_usage_events)
 );
$$;
revoke all on function public.vyruchay_v2_record_event(bigint,bigint), public.vyruchay_v2_usage_summary(bigint) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_record_event(bigint,bigint), public.vyruchay_v2_usage_summary(bigint) to service_role;
