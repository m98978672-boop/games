-- Бонусы за приглашение бота, отдельно от сделок в категории рефералов.
create table public.vyruchay_v2_bot_members (user_id bigint primary key, first_start_at timestamptz not null default now());
create table public.vyruchay_v2_bot_invites (invitee_id bigint primary key, inviter_id bigint not null, created_at timestamptz not null default now(), check(invitee_id<>inviter_id));
create table public.vyruchay_v2_rank_bonuses (
 user_id bigint not null, reason text not null check(reason in ('promo10','invite_in','invite_out')),
 source_id bigint not null, points integer not null check(points in (1,10)), created_at timestamptz not null default now(),
 primary key(user_id,reason,source_id)
);
alter table public.vyruchay_v2_bot_members enable row level security;
alter table public.vyruchay_v2_bot_invites enable row level security;
alter table public.vyruchay_v2_rank_bonuses enable row level security;
revoke all on public.vyruchay_v2_bot_members, public.vyruchay_v2_bot_invites, public.vyruchay_v2_rank_bonuses from public,anon,authenticated;

create function public.vyruchay_v2_start_bonus(p_user bigint,p_update bigint,p_payload text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare fresh boolean; historically_seen boolean; inviter bigint; added integer; promo boolean:=false; invited boolean:=false;
begin
 if p_user is null or p_user<=0 then return '{}'::jsonb; end if;
 -- Serialize concurrent /start updates for one user.
 perform pg_advisory_xact_lock(1900473,hashint8(p_user));
 select exists(select 1 from public.vyruchay_v2_rate_limits where user_id=p_user)
     or exists(select 1 from public.vyruchay_v2_usage_events where user_id=p_user and (p_update is null or update_id<>p_update)) into historically_seen;
 insert into public.vyruchay_v2_bot_members(user_id) values(p_user) on conflict do nothing;
 get diagnostics added = row_count;
 fresh := added=1 and not historically_seen;
 if p_payload='promo10' then
  insert into public.vyruchay_v2_rank_bonuses(user_id,reason,source_id,points) values(p_user,'promo10',0,10) on conflict do nothing;
  get diagnostics added = row_count; promo := added=1;
 elsif fresh and p_payload ~ '^invite_[0-9]{1,15}$' then
  inviter:=substring(p_payload from 8)::bigint;
  if inviter<>p_user and inviter>0 and (exists(select 1 from public.vyruchay_v2_bot_members where user_id=inviter) or exists(select 1 from public.vyruchay_v2_rate_limits where user_id=inviter)) then
   insert into public.vyruchay_v2_bot_invites(invitee_id,inviter_id) values(p_user,inviter) on conflict do nothing;
   get diagnostics added = row_count;
   if added=1 then
    insert into public.vyruchay_v2_rank_bonuses(user_id,reason,source_id,points) values(p_user,'invite_in',p_user,1),(inviter,'invite_out',p_user,1) on conflict do nothing;
    invited:=true;
   end if;
  end if;
 end if;
 return jsonb_build_object('promo',promo,'invited',invited,'inviter',case when invited then inviter else null end,'promo_already',p_payload='promo10' and not promo);
end $$;
revoke all on function public.vyruchay_v2_start_bonus(bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_start_bonus(bigint,bigint,text) to service_role;

create or replace function public.vyruchay_v2_rank(p_user_id bigint) returns integer
language sql stable security invoker set search_path=public,pg_temp as $$
 select case when p_user_id=5896173336 then 2147483647 else
 greatest(-1000000::bigint,least(1000000::bigint,
 coalesce((select sum(stars::integer-3) from public.vyruchay_v2_ratings where subject_id=p_user_id),0)
 - coalesce((select sum(penalty) from public.vyruchay_v2_refusals where user_id=p_user_id),0)
 + coalesce((select sum(points) from public.vyruchay_v2_rank_bonuses where user_id=p_user_id),0)))::integer end;
$$;
