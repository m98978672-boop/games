-- Explicit opt-out of an active, incomplete deal; /stop stays penalty-free as a safety exit.
create table public.vyruchay_v2_refusal_accounts (user_id bigint primary key);
create table public.vyruchay_v2_refusals (
 id bigint generated always as identity primary key,
 conversation_id bigint not null unique references public.vyruchay_v2_conversations(id),
 user_id bigint not null, created_at timestamptz not null default now(), penalty integer not null check(penalty in (0,1))
);
create index on public.vyruchay_v2_refusals(user_id,created_at desc);
alter table public.vyruchay_v2_refusal_accounts enable row level security;
alter table public.vyruchay_v2_refusals enable row level security;
revoke all on public.vyruchay_v2_refusal_accounts,public.vyruchay_v2_refusals from public,anon,authenticated;
revoke all on sequence public.vyruchay_v2_refusals_id_seq from public,anon,authenticated;
create function public.vyruchay_v2_decline(p_conversation bigint,p_user bigint) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.vyruchay_v2_conversations%rowtype; n integer; loss integer;
begin
 select * into c from public.vyruchay_v2_conversations where id=p_conversation for update;
 if not found or p_user not in (c.owner_id,c.helper_id) or c.status <> 'active' or (c.owner_done and c.helper_done) then return null; end if;
 insert into public.vyruchay_v2_refusal_accounts(user_id) values(p_user) on conflict do nothing;
 perform 1 from public.vyruchay_v2_refusal_accounts where user_id=p_user for update;
 select count(*) into n from public.vyruchay_v2_refusals where user_id=p_user and created_at > now() - interval '24 hours';
 loss := case when n>=3 then 1 else 0 end;
 insert into public.vyruchay_v2_refusals(conversation_id,user_id,penalty) values(c.id,p_user,loss);
 update public.vyruchay_v2_conversations set status='stopped' where id=c.id;
 return jsonb_build_object('id',c.id,'owner_id',c.owner_id,'helper_id',c.helper_id,'penalty',loss,'count',n+1);
end $$;
create or replace function public.vyruchay_v2_rank(p_user_id bigint) returns integer
language sql stable security invoker set search_path=public,pg_temp as $$
 select (coalesce((select sum(stars::integer-3) from public.vyruchay_v2_ratings where subject_id=p_user_id),0)
 - coalesce((select sum(penalty) from public.vyruchay_v2_refusals where user_id=p_user_id),0))::integer;
$$;
revoke all on function public.vyruchay_v2_decline(bigint,bigint) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_decline(bigint,bigint) to service_role;
-- Publish and consume the draft in one transaction; retries cannot duplicate a task.
create function public.vyruchay_v2_publish_task(p_user bigint,p_description text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare d public.vyruchay_v2_drafts%rowtype; t public.vyruchay_v2_tasks%rowtype;
begin
 if char_length(p_description) not between 10 and 500 then raise exception 'invalid description'; end if;
 delete from public.vyruchay_v2_drafts where user_id=p_user and state='write_description' returning * into d;
 if not found then return null; end if;
 insert into public.vyruchay_v2_tasks(owner_id,category,description) values(p_user,d.category,p_description) returning * into t;
 return jsonb_build_object('id',t.id,'category',t.category);
end $$;
revoke all on function public.vyruchay_v2_publish_task(bigint,text) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_publish_task(bigint,text) to service_role;
