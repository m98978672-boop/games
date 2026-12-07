-- One-use referral-request invitation.
create table public.vyruchay_v2_private_links (
 task_id bigint primary key references public.vyruchay_v2_tasks(id) on delete cascade,
 token text not null unique default replace(gen_random_uuid()::text,'-',''),
 used_at timestamptz, created_at timestamptz not null default now()
);
alter table public.vyruchay_v2_private_links enable row level security;
revoke all on public.vyruchay_v2_private_links from public,anon,authenticated;
alter table public.vyruchay_v2_conversations add column private_link_task_id bigint references public.vyruchay_v2_private_links(task_id);
create function public.vyruchay_v2_get_private_link(p_task bigint,p_owner bigint) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare t public.vyruchay_v2_tasks%rowtype; l public.vyruchay_v2_private_links%rowtype;
begin
 select * into t from public.vyruchay_v2_tasks where id=p_task for update;
 if not found or t.owner_id<>p_owner or t.status<>'open' or t.category<>'referral' then return null; end if;
 insert into public.vyruchay_v2_private_links(task_id) values(t.id) on conflict(task_id) do nothing;
 select * into l from public.vyruchay_v2_private_links where task_id=t.id;
 if l.used_at is not null then return jsonb_build_object('used',true); end if;
 return jsonb_build_object('token',l.token,'used',false);
end $$;
create function public.vyruchay_v2_resolve_private(p_token text,p_user bigint) returns jsonb
language sql stable security invoker set search_path=public,pg_temp as $$
 select jsonb_build_object('id',t.id,'owner_id',t.owner_id,'description',t.description)
 from public.vyruchay_v2_private_links l join public.vyruchay_v2_tasks t on t.id=l.task_id
 where l.token=p_token and l.used_at is null and t.status='open' and t.owner_id<>p_user and t.category='referral';
$$;
create function public.vyruchay_v2_request_private(p_token text,p_helper bigint) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare tid bigint; t public.vyruchay_v2_tasks%rowtype; l public.vyruchay_v2_private_links%rowtype; c jsonb;
begin
 select task_id into tid from public.vyruchay_v2_private_links where token=p_token;
 if not found then return null; end if;
 select * into t from public.vyruchay_v2_tasks where id=tid for update;
 if not found or t.status<>'open' or t.category<>'referral' or t.owner_id=p_helper then return null; end if;
 select * into l from public.vyruchay_v2_private_links where task_id=tid for update;
 if not found or l.used_at is not null or l.token<>p_token then return null; end if;
 c:=public.vyruchay_v2_request_conversation(tid,p_helper);
 if c is null then return null; end if;
 update public.vyruchay_v2_conversations set private_link_task_id=tid where id=(c->>'id')::bigint;
 return c;
end $$;
create or replace function public.vyruchay_v2_accept_conversation(p_conversation bigint,p_owner bigint) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare tid bigint; t public.vyruchay_v2_tasks%rowtype; c public.vyruchay_v2_conversations%rowtype; l public.vyruchay_v2_private_links%rowtype; a integer; b integer;
begin
 select task_id into tid from public.vyruchay_v2_conversations where id=p_conversation;
 if not found then return null; end if;
 select * into t from public.vyruchay_v2_tasks where id=tid for update;
 if not found or t.status<>'open' or t.owner_id<>p_owner then return null; end if;
 select * into c from public.vyruchay_v2_conversations where id=p_conversation for update;
 if not found or c.owner_id<>p_owner or c.task_id<>tid or c.status<>'pending' then return null; end if;
 a:=public.vyruchay_v2_rank(c.owner_id); b:=public.vyruchay_v2_rank(c.helper_id);
 if (a<=-10 and b>0) or (b<=-10 and a>0) then return null; end if;
 if c.private_link_task_id is not null then
  select * into l from public.vyruchay_v2_private_links where task_id=c.private_link_task_id for update;
  if not found or l.used_at is not null or l.task_id<>tid then return null; end if;
  update public.vyruchay_v2_private_links set used_at=now() where task_id=tid;
 end if;
 update public.vyruchay_v2_conversations set status='active' where id=c.id returning * into c;
 return to_jsonb(c);
end $$;
revoke all on function public.vyruchay_v2_get_private_link(bigint,bigint), public.vyruchay_v2_resolve_private(text,bigint),public.vyruchay_v2_request_private(text,bigint) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_get_private_link(bigint,bigint), public.vyruchay_v2_resolve_private(text,bigint),public.vyruchay_v2_request_private(text,bigint) to service_role;
