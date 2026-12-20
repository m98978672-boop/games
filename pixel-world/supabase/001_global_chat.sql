-- Isolated global chat. No access to existing application tables is changed.
create table public.pixel_world_chat_messages (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  ip_bucket text not null check (length(ip_bucket) = 64),
  guest text not null check (guest ~ '^Player-[A-F0-9]{6}$'),
  kind text not null check (kind in ('text','phrase','builtPhrase')),
  payload jsonb not null
);
create index pixel_world_chat_recent on public.pixel_world_chat_messages (created_at);
create index pixel_world_chat_rate on public.pixel_world_chat_messages (ip_bucket, created_at desc);
alter table public.pixel_world_chat_messages enable row level security;
revoke all on public.pixel_world_chat_messages from public, anon, authenticated;
revoke all on sequence public.pixel_world_chat_messages_id_seq from public, anon, authenticated;
grant select on public.pixel_world_chat_messages to service_role;

-- Only the Edge Function's service role may call this. Per-IP rate limiting is
-- serialized; the IP itself is never stored. Rows are retained for at most a day
-- when new messages arrive, and are also filtered by age on read.
create function public.pixel_world_chat_send(p_bucket text,p_guest text,p_kind text,p_payload jsonb)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if p_bucket is null or p_bucket !~ '^[a-f0-9]{64}$' or p_guest is null or p_guest !~ '^Player-[A-F0-9]{6}$'
     or p_kind not in ('text','phrase','builtPhrase') or p_payload is null or octet_length(p_payload::text)>2048 then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_bucket, 0));
  if exists(select 1 from public.pixel_world_chat_messages where ip_bucket=p_bucket and created_at>now()-interval '2 seconds')
     or (select count(*) from public.pixel_world_chat_messages where ip_bucket=p_bucket and created_at>now()-interval '1 minute') >= 20 then
    return false;
  end if;
  delete from public.pixel_world_chat_messages where id in
    (select id from public.pixel_world_chat_messages where created_at<now()-interval '24 hours' limit 100);
  insert into public.pixel_world_chat_messages(ip_bucket,guest,kind,payload) values(p_bucket,p_guest,p_kind,p_payload);
  return true;
end $$;
revoke all on function public.pixel_world_chat_send(text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.pixel_world_chat_send(text,text,text,jsonb) to service_role;
