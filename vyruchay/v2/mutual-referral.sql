-- Приглашения и условия доступны только доверенному серверу. Никакого авто-перехода по ссылкам.
alter table public.vyruchay_v2_conversations add column referral_ready_at timestamptz;
alter table public.vyruchay_v2_compose add column mode text not null default 'message' check(mode in ('message','ref_link','ref_terms'));
alter table public.vyruchay_v2_compose add column referral_link text;
create table public.vyruchay_v2_referral_offers (
 conversation_id bigint not null references public.vyruchay_v2_conversations(id) on delete cascade,
 user_id bigint not null, link text not null check(char_length(link) between 9 and 1000),
 terms text not null check(char_length(terms) between 3 and 500), viewed_at timestamptz,
 created_at timestamptz not null default now(), primary key(conversation_id,user_id)
);
alter table public.vyruchay_v2_referral_offers enable row level security;
revoke all on public.vyruchay_v2_referral_offers from public,anon,authenticated;

create function public.vyruchay_v2_submit_referral(p_conversation bigint,p_user bigint,p_link text,p_terms text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.vyruchay_v2_conversations%rowtype; category text; n int;
begin
 select * into c from public.vyruchay_v2_conversations where id=p_conversation for update;
 if not found or c.status<>'active' or p_user not in(c.owner_id,c.helper_id) then return null; end if;
 select t.category into category from public.vyruchay_v2_tasks t where t.id=c.task_id;
 if category<>'referral' or p_link !~* '^https://[^[:space:]]+$' or char_length(p_link)>1000 or char_length(trim(p_terms)) not between 3 and 500 then return null; end if;
 if c.referral_ready_at is not null then return jsonb_build_object('ready',true,'already_ready',true); end if;
 insert into public.vyruchay_v2_referral_offers(conversation_id,user_id,link,terms) values(c.id,p_user,p_link,trim(p_terms))
 on conflict(conversation_id,user_id) do update set link=excluded.link,terms=excluded.terms,created_at=now();
 select count(*) into n from public.vyruchay_v2_referral_offers where conversation_id=c.id and user_id in(c.owner_id,c.helper_id);
 if n=2 then update public.vyruchay_v2_conversations set referral_ready_at=now() where id=c.id; end if;
 return jsonb_build_object('ready',n=2,'already_ready',false);
end $$;
create function public.vyruchay_v2_view_referral(p_conversation bigint,p_user bigint) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.vyruchay_v2_conversations%rowtype;
begin
 select * into c from public.vyruchay_v2_conversations where id=p_conversation for update;
 if not found or c.status<>'active' or c.referral_ready_at is null or p_user not in(c.owner_id,c.helper_id) then return false; end if;
 update public.vyruchay_v2_referral_offers set viewed_at=coalesce(viewed_at,now()) where conversation_id=c.id and user_id=p_user;
 return found;
end $$;
create or replace function public.vyruchay_v2_confirm_completion(p_conversation bigint,p_user bigint) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.vyruchay_v2_conversations%rowtype; changed boolean; category text;
begin
 select * into c from public.vyruchay_v2_conversations where id=p_conversation for update;
 if not found or c.status<>'active' or p_user not in(c.owner_id,c.helper_id) then return null; end if;
 select t.category into category from public.vyruchay_v2_tasks t where t.id=c.task_id;
 if category='referral' and (c.referral_ready_at is null or not exists(select 1 from public.vyruchay_v2_referral_offers where conversation_id=c.id and user_id=p_user and viewed_at is not null)) then return jsonb_build_object('needs_view',true); end if;
 changed := not (case when p_user=c.owner_id then c.owner_done else c.helper_done end);
 if changed then update public.vyruchay_v2_conversations set owner_done=case when p_user=c.owner_id then true else owner_done end,helper_done=case when p_user=c.helper_id then true else helper_done end where id=c.id returning * into c; end if;
 return to_jsonb(c) || jsonb_build_object('changed',changed);
end $$;
create or replace function public.vyruchay_v2_decline(p_conversation bigint,p_user bigint) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.vyruchay_v2_conversations%rowtype; n int; loss int; category text; seen timestamptz; grace boolean;
begin
 select * into c from public.vyruchay_v2_conversations where id=p_conversation for update;
 if not found or p_user not in(c.owner_id,c.helper_id) or c.status<>'active' or (c.owner_done and c.helper_done) then return null; end if;
 select t.category into category from public.vyruchay_v2_tasks t where t.id=c.task_id;
 select viewed_at into seen from public.vyruchay_v2_referral_offers where conversation_id=c.id and user_id=p_user;
 grace := category='referral' and (c.referral_ready_at is null or seen is null or now()<=seen+interval '25 seconds');
 if grace then update public.vyruchay_v2_conversations set status='stopped' where id=c.id; return jsonb_build_object('id',c.id,'owner_id',c.owner_id,'helper_id',c.helper_id,'penalty',0,'grace',true); end if;
 insert into public.vyruchay_v2_refusal_accounts(user_id) values(p_user) on conflict do nothing;
 perform 1 from public.vyruchay_v2_refusal_accounts where user_id=p_user for update;
 select count(*) into n from public.vyruchay_v2_refusals where user_id=p_user and created_at>now()-interval '24 hours';
 loss := case when n>=3 then 1 else 0 end;
 insert into public.vyruchay_v2_refusals(conversation_id,user_id,penalty) values(c.id,p_user,loss);
 update public.vyruchay_v2_conversations set status='stopped' where id=c.id;
 return jsonb_build_object('id',c.id,'owner_id',c.owner_id,'helper_id',c.helper_id,'penalty',loss,'count',n+1,'grace',false);
end $$;
revoke all on function public.vyruchay_v2_submit_referral(bigint,bigint,text,text),public.vyruchay_v2_view_referral(bigint,bigint) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_submit_referral(bigint,bigint,text,text),public.vyruchay_v2_view_referral(bigint,bigint) to service_role;
