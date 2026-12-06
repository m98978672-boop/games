-- Ранг по оценкам: 1★ = -2, 2★ = -1, 3★ = 0, 4★ = +1, 5★ = +2.
-- Оценки не являются проверкой личности, а задания — доказательством реального выполнения.
create function public.vyruchay_v2_rank(p_user_id bigint) returns integer
language sql stable security invoker set search_path=public,pg_temp as $$
  select coalesce(sum(stars::integer - 3),0)::integer from public.vyruchay_v2_ratings where subject_id = p_user_id;
$$;
create function public.vyruchay_v2_ranked_catalog(p_user_id bigint,p_category text)
returns table(id bigint,owner_id bigint,description text,rank integer)
language sql stable security invoker set search_path=public,pg_temp as $$
 with my_rank as (select public.vyruchay_v2_rank(p_user_id) as value),
 candidate as (
   select t.id,t.owner_id,t.description,public.vyruchay_v2_rank(t.owner_id) as rank
   from public.vyruchay_v2_tasks t
   where t.status='open' and t.category=p_category and t.owner_id<>p_user_id
 )
 select c.id,c.owner_id,c.description,c.rank from candidate c cross join my_rank m
 where (m.value > -10 or c.rank <= 0)
 order by abs(c.rank::bigint - m.value::bigint), c.id desc limit 10;
$$;
revoke all on function public.vyruchay_v2_rank(bigint), public.vyruchay_v2_ranked_catalog(bigint,text) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_rank(bigint), public.vyruchay_v2_ranked_catalog(bigint,text) to service_role;
