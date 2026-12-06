-- Reserve the maximum int for the owner's ∞ rank, with other ranks clamped below it.
-- The owner ID is intentionally explicit: changing the admin identity requires a migration.
create or replace function public.vyruchay_v2_rank(p_user_id bigint) returns integer
language sql stable security invoker set search_path=public,pg_temp as $$
 select case when p_user_id=5896173336 then 2147483647 else
 greatest(-1000000::bigint, least(1000000::bigint,
 coalesce((select sum(stars::integer-3) from public.vyruchay_v2_ratings where subject_id=p_user_id),0)
 - coalesce((select sum(penalty) from public.vyruchay_v2_refusals where user_id=p_user_id),0)))::integer end;
$$;
