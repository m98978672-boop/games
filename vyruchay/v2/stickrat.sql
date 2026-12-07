-- Independent StickRat slots; pass progress is based on distinct mutually completed partners.
create table public.vyruchay_v2_stickrat (
 user_id bigint primary key,
 head text not null default 'none' check(head in ('none','cap','glasses','wizard','crown','beanie')),
 body text not null default 'none' check(body in ('none','scarf','bow','magiccape','royalcape','bag')),
 updated_at timestamptz not null default now()
);
alter table public.vyruchay_v2_stickrat enable row level security;
revoke all on public.vyruchay_v2_stickrat from public,anon,authenticated;
create function public.vyruchay_v2_stickrat_profile(p_user bigint) returns jsonb
language sql stable security invoker set search_path=public,pg_temp as $$
 select jsonb_build_object('head',coalesce((select head from public.vyruchay_v2_stickrat where user_id=p_user),'none'),
  'body',coalesce((select body from public.vyruchay_v2_stickrat where user_id=p_user),'none'),
  'rank',public.vyruchay_v2_rank(p_user),
  'progress',(select count(distinct case when owner_id=p_user then helper_id else owner_id end)
   from public.vyruchay_v2_conversations where (owner_id=p_user or helper_id=p_user) and owner_done and helper_done));
$$;
create function public.vyruchay_v2_stickrat_wear(p_user bigint,p_slot text,p_item text) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
declare r integer; n integer;
begin
 if p_user is null or p_user<=0 or p_slot not in ('head','body') or p_slot is null or p_item is null then return false; end if;
 if p_slot='head' and p_item not in ('none','cap','glasses','wizard','crown','beanie') then return false; end if;
 if p_slot='body' and p_item not in ('none','scarf','bow','magiccape','royalcape','bag') then return false; end if;
 r:=public.vyruchay_v2_rank(p_user);
 select count(distinct case when owner_id=p_user then helper_id else owner_id end) into n from public.vyruchay_v2_conversations where (owner_id=p_user or helper_id=p_user) and owner_done and helper_done;
 if (p_item in ('glasses','bow') and r<5) or (p_item in ('crown','royalcape') and r<30)
 or (p_item in ('beanie','bag') and n<1) or (p_item in ('wizard','magiccape') and n<3) then return false; end if;
 insert into public.vyruchay_v2_stickrat(user_id,head,body) values(p_user,case when p_slot='head' then p_item else 'none' end,case when p_slot='body' then p_item else 'none' end)
 on conflict(user_id) do update set head=case when p_slot='head' then p_item else vyruchay_v2_stickrat.head end,
 body=case when p_slot='body' then p_item else vyruchay_v2_stickrat.body end, updated_at=now();
 return true;
end $$;
revoke all on function public.vyruchay_v2_stickrat_profile(bigint),public.vyruchay_v2_stickrat_wear(bigint,text,text) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_stickrat_profile(bigint),public.vyruchay_v2_stickrat_wear(bigint,text,text) to service_role;
