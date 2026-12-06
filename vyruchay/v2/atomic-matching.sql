-- Отклик и принятие синхронизируются с закрытием объявления через блокировку строки tasks.
create function public.vyruchay_v2_request_conversation(p_task bigint,p_helper bigint) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare t public.vyruchay_v2_tasks%rowtype; c public.vyruchay_v2_conversations%rowtype; a integer; b integer;
begin
 select * into t from public.vyruchay_v2_tasks where id=p_task for update;
 if not found or t.status<>'open' or t.owner_id=p_helper then return null; end if;
 a:=public.vyruchay_v2_rank(t.owner_id); b:=public.vyruchay_v2_rank(p_helper);
 if (a<=-10 and b>0) or (b<=-10 and a>0) then return null; end if;
 insert into public.vyruchay_v2_conversations(task_id,owner_id,helper_id) values(t.id,t.owner_id,p_helper)
 on conflict(task_id,helper_id) do nothing returning * into c;
 if not found then return null; end if;
 return to_jsonb(c);
end $$;
create function public.vyruchay_v2_accept_conversation(p_conversation bigint,p_owner bigint) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare tid bigint; t public.vyruchay_v2_tasks%rowtype; c public.vyruchay_v2_conversations%rowtype; a integer; b integer;
begin
 select task_id into tid from public.vyruchay_v2_conversations where id=p_conversation;
 if not found then return null; end if;
 select * into t from public.vyruchay_v2_tasks where id=tid for update;
 if not found or t.status<>'open' or t.owner_id<>p_owner then return null; end if;
 select * into c from public.vyruchay_v2_conversations where id=p_conversation for update;
 if not found or c.owner_id<>p_owner or c.task_id<>tid or c.status<>'pending' then return null; end if;
 a:=public.vyruchay_v2_rank(c.owner_id); b:=public.vyruchay_v2_rank(c.helper_id);
 if (a<=-10 and b>0) or (b<=-10 and a>0) then return null; end if;
 update public.vyruchay_v2_conversations set status='active' where id=c.id returning * into c;
 return to_jsonb(c);
end $$;
revoke all on function public.vyruchay_v2_request_conversation(bigint,bigint),public.vyruchay_v2_accept_conversation(bigint,bigint) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_request_conversation(bigint,bigint),public.vyruchay_v2_accept_conversation(bigint,bigint) to service_role;
