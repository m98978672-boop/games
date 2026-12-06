-- Ссылка автора хранится отдельно от публичного описания; в каталог не попадает.
alter table public.vyruchay_v2_drafts drop constraint vyruchay_v2_drafts_state_check;
alter table public.vyruchay_v2_drafts add constraint vyruchay_v2_drafts_state_check check(state in ('choose_category','write_description','ref_link','ref_terms'));
alter table public.vyruchay_v2_drafts add column referral_link text;
alter table public.vyruchay_v2_tasks add column referral_link text;
create function public.vyruchay_v2_publish_referral(p_user bigint,p_terms text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare d public.vyruchay_v2_drafts%rowtype; t public.vyruchay_v2_tasks%rowtype;
begin
 if char_length(trim(p_terms)) not between 10 and 500 then return null; end if;
 delete from public.vyruchay_v2_drafts where user_id=p_user and state='ref_terms' and category='referral' and referral_link ~* '^https://[^[:space:]]+$' and char_length(referral_link)<=1000 returning * into d;
 if not found then return null; end if;
 insert into public.vyruchay_v2_tasks(owner_id,category,description,referral_link) values(p_user,'referral',trim(p_terms),d.referral_link) returning * into t;
 return jsonb_build_object('id',t.id,'category',t.category);
end $$;
revoke all on function public.vyruchay_v2_publish_referral(bigint,text) from public,anon,authenticated;
grant execute on function public.vyruchay_v2_publish_referral(bigint,text) to service_role;
-- Новые сделки получают заранее введённые условия автора; старые остаются совместимыми.
create function public.vyruchay_v2_seed_referral_offer() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if old.status='pending' and new.status='active' then
  insert into public.vyruchay_v2_referral_offers(conversation_id,user_id,link,terms)
  select new.id,new.owner_id,t.referral_link,t.description from public.vyruchay_v2_tasks t
  where t.id=new.task_id and t.owner_id=new.owner_id and t.category='referral' and t.referral_link is not null
  on conflict(conversation_id,user_id) do nothing;
 end if;
 return new;
end $$;
revoke all on function public.vyruchay_v2_seed_referral_offer() from public,anon,authenticated;
create trigger vyruchay_v2_seed_referral_offer after update of status on public.vyruchay_v2_conversations for each row execute function public.vyruchay_v2_seed_referral_offer();
