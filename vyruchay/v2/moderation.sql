-- Moderation extension, applied after schema.sql. All RPCs are service-role only.
create table public.vyruchay_v2_moderation_accounts (
 user_id bigint primary key, ban_until timestamptz, ban_issued_at timestamptz, ban_level integer not null default 0 check (ban_level between 0 and 20),
 last_report_at timestamptz, strike_reset_at timestamptz not null default '-infinity'
);
create table public.vyruchay_v2_cases (
 id bigint generated always as identity primary key, conversation_id bigint not null references public.vyruchay_v2_conversations(id),
 reporter_id bigint not null, subject_id bigint not null, severity text not null check (severity in ('light','serious')),
 reason text not null check (char_length(reason) between 3 and 500), created_at timestamptz not null default now(),
 check (reporter_id <> subject_id)
);
create index on public.vyruchay_v2_cases(subject_id, created_at desc);
create table public.vyruchay_v2_appeals (
 id bigint generated always as identity primary key, user_id bigint not null, reason text not null check (char_length(reason) between 3 and 500),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(), reviewed_at timestamptz
);
create unique index on public.vyruchay_v2_appeals(user_id) where status = 'pending';
alter table public.vyruchay_v2_moderation_accounts enable row level security;
alter table public.vyruchay_v2_cases enable row level security;
alter table public.vyruchay_v2_appeals enable row level security;
revoke all on public.vyruchay_v2_moderation_accounts, public.vyruchay_v2_cases, public.vyruchay_v2_appeals from public, anon, authenticated;
revoke all on sequence public.vyruchay_v2_cases_id_seq, public.vyruchay_v2_appeals_id_seq from public, anon, authenticated;

create function public.vyruchay_v2_file_case(p_conversation bigint, p_reporter bigint, p_severity text, p_reason text)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.vyruchay_v2_conversations%rowtype; a public.vyruchay_v2_moderation_accounts%rowtype;
 target bigint; n integer; case_id bigint; new_ban timestamptz; level integer;
begin
 if p_severity not in ('light','serious') or char_length(trim(p_reason)) not between 3 and 500 then raise exception 'invalid case'; end if;
 select * into c from public.vyruchay_v2_conversations where id=p_conversation and status in ('active','stopped');
 if not found or p_reporter not in (c.owner_id,c.helper_id) then raise exception 'forbidden'; end if;
 target := case when p_reporter=c.owner_id then c.helper_id else c.owner_id end;
 insert into public.vyruchay_v2_moderation_accounts(user_id) values(target) on conflict do nothing;
 select * into a from public.vyruchay_v2_moderation_accounts where user_id=target for update;
 -- One complaint per reporter against the same person within 24h, regardless of severity.
 if exists(select 1 from public.vyruchay_v2_cases where reporter_id=p_reporter and subject_id=target and created_at>now()-interval '24 hours') then
  return jsonb_build_object('duplicate',true);
 end if;
 if a.last_report_at is null or (a.last_report_at <= now()-interval '7 days' and (a.ban_until is null or a.ban_until <= now())) then
  a.ban_level := 0; a.strike_reset_at := now();
 end if;
 insert into public.vyruchay_v2_cases(conversation_id,reporter_id,subject_id,severity,reason)
 values(p_conversation,p_reporter,target,p_severity,trim(p_reason)) returning id into case_id;
 select count(distinct reporter_id) into n from public.vyruchay_v2_cases
 where subject_id=target and severity='light' and created_at>now()-interval '24 hours' and created_at>=a.strike_reset_at;
 level := a.ban_level; new_ban := a.ban_until;
 if p_severity='light' and n>3 and (new_ban is null or new_ban<=now()) then
  -- Maximum 20 doublings prevents integer overflow; past bans persist even after expiry until seven quiet days.
  new_ban := now() + make_interval(hours => 8 * (2 ^ least(level,20))::integer);
  level := least(level+1,20);
 end if;
 update public.vyruchay_v2_moderation_accounts set ban_level=level,ban_until=new_ban,ban_issued_at=case when new_ban is distinct from a.ban_until then now() else a.ban_issued_at end,last_report_at=now(),strike_reset_at=a.strike_reset_at where user_id=target;
 return jsonb_build_object('duplicate',false,'case_id',case_id,'subject_id',target,'strikes',n,'ban_until',new_ban,'new_ban',new_ban is distinct from a.ban_until);
end $$;

create function public.vyruchay_v2_submit_appeal(p_user bigint,p_reason text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare a public.vyruchay_v2_appeals%rowtype; account public.vyruchay_v2_moderation_accounts%rowtype; n integer;
begin
 if char_length(trim(p_reason)) not between 3 and 500 then raise exception 'invalid reason'; end if;
 select * into account from public.vyruchay_v2_moderation_accounts where user_id=p_user for update;
 if account.ban_until is null or account.ban_until<=now() then return jsonb_build_object('not_banned',true); end if;
 -- Recheck evidence as of ban issuance, never current 24h window: later expiry must not shorten a valid ban.
 select count(distinct reporter_id) into n from public.vyruchay_v2_cases
 where subject_id=p_user and severity='light' and created_at>account.ban_issued_at-interval '24 hours'
   and created_at<=account.ban_issued_at and created_at>=account.strike_reset_at;
 if account.ban_issued_at is not null and n < 4 then
  update public.vyruchay_v2_moderation_accounts set ban_until=null,strike_reset_at=now() where user_id=p_user;
  return jsonb_build_object('auto_approved',true);
 end if;
 insert into public.vyruchay_v2_appeals(user_id,reason) values(p_user,trim(p_reason)) on conflict (user_id) where status='pending' do nothing returning * into a;
 if a.id is null then return jsonb_build_object('duplicate',true); end if;
 return jsonb_build_object('id',a.id);
end $$;

create function public.vyruchay_v2_resolve_appeal(p_id bigint,p_approved boolean) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare a public.vyruchay_v2_appeals%rowtype;
begin
 update public.vyruchay_v2_appeals set status=case when p_approved then 'approved' else 'rejected' end,reviewed_at=now()
 where id=p_id and status='pending' returning * into a;
 if a.id is null then return null; end if;
 if p_approved then update public.vyruchay_v2_moderation_accounts set ban_until=null,strike_reset_at=now() where user_id=a.user_id; end if;
 return jsonb_build_object('id',a.id,'user_id',a.user_id,'status',a.status);
end $$;
revoke all on function public.vyruchay_v2_file_case(bigint,bigint,text,text), public.vyruchay_v2_submit_appeal(bigint,text), public.vyruchay_v2_resolve_appeal(bigint,boolean) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_file_case(bigint,bigint,text,text), public.vyruchay_v2_submit_appeal(bigint,text), public.vyruchay_v2_resolve_appeal(bigint,boolean) to service_role;
