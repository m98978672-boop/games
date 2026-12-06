-- Расширяем категории, не изменяя существующие задачи.
alter table public.vyruchay_v2_tasks drop constraint vyruchay_v2_tasks_category_check;
alter table public.vyruchay_v2_tasks add constraint vyruchay_v2_tasks_category_check check(category in ('referral','testing','advice','other','learning','creative','local'));
alter table public.vyruchay_v2_drafts drop constraint vyruchay_v2_drafts_category_check;
alter table public.vyruchay_v2_drafts add constraint vyruchay_v2_drafts_category_check check(category in ('referral','testing','advice','other','learning','creative','local'));

-- Блокировка строки предотвращает потерю одновременных подтверждений.
create function public.vyruchay_v2_confirm_completion(p_conversation bigint, p_user bigint) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.vyruchay_v2_conversations%rowtype; changed boolean;
begin
 select * into c from public.vyruchay_v2_conversations where id=p_conversation for update;
 if not found or c.status<>'active' or p_user not in(c.owner_id,c.helper_id) then return null; end if;
 changed := not (case when p_user=c.owner_id then c.owner_done else c.helper_done end);
 if changed then
  update public.vyruchay_v2_conversations set owner_done=case when p_user=c.owner_id then true else owner_done end,
   helper_done=case when p_user=c.helper_id then true else helper_done end where id=c.id returning * into c;
 end if;
 return to_jsonb(c) || jsonb_build_object('changed',changed);
end $$;

-- Загрузка каталога и рейтингов одним запросом вместо одного запроса на каждую карточку.
create function public.vyruchay_v2_catalog_fast(p_user_id bigint,p_category text)
returns table(id bigint,owner_id bigint,description text,rank integer,rating_count bigint,rating_average numeric)
language sql stable security invoker set search_path=public,pg_temp as $$
 with my_rank as (select public.vyruchay_v2_rank(p_user_id) as value), candidate as (
  select t.id,t.owner_id,t.description,public.vyruchay_v2_rank(t.owner_id) as rank
  from public.vyruchay_v2_tasks t where t.status='open' and t.category=p_category and t.owner_id<>p_user_id
 ), chosen as (
  select c.* from candidate c cross join my_rank m where (m.value > -10 or c.rank <= 0)
  order by abs(c.rank::bigint-m.value::bigint),c.id desc limit 10
 )
 select c.id,c.owner_id,c.description,c.rank,r.rating_count,r.rating_average
 from chosen c cross join my_rank m cross join lateral (
  select count(*) as rating_count,avg(x.stars) as rating_average from (
   select stars from public.vyruchay_v2_ratings where subject_id=c.owner_id order by created_at desc limit 100
  ) x
 ) r order by abs(c.rank::bigint-m.value::bigint),c.id desc;
$$;
revoke all on function public.vyruchay_v2_confirm_completion(bigint,bigint),public.vyruchay_v2_catalog_fast(bigint,text) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_confirm_completion(bigint,bigint),public.vyruchay_v2_catalog_fast(bigint,text) to service_role;
