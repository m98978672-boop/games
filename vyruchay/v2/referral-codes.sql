-- Поле link хранит либо HTTPS-ссылку, либо реферальный код, не код входа.
alter table public.vyruchay_v2_referral_offers drop constraint vyruchay_v2_referral_offers_link_check;
alter table public.vyruchay_v2_referral_offers add constraint vyruchay_v2_referral_offers_link_check check(char_length(link) between 3 and 1000);
create or replace function public.vyruchay_v2_publish_referral(p_user bigint,p_terms text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare d public.vyruchay_v2_drafts%rowtype; t public.vyruchay_v2_tasks%rowtype;
begin
 if char_length(trim(p_terms)) not between 10 and 500 then return null; end if;
 delete from public.vyruchay_v2_drafts where user_id=p_user and state='ref_terms' and category='referral'
 and ((referral_link ~* '^https://[^[:space:]]+$' and char_length(referral_link)<=1000) or referral_link ~ '^[A-Za-z0-9_-]{3,80}$') returning * into d;
 if not found then return null; end if;
 insert into public.vyruchay_v2_tasks(owner_id,category,description,referral_link) values(p_user,'referral',trim(p_terms),d.referral_link) returning * into t;
 return jsonb_build_object('id',t.id,'category',t.category);
end $$;
create or replace function public.vyruchay_v2_submit_referral(p_conversation bigint,p_user bigint,p_link text,p_terms text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.vyruchay_v2_conversations%rowtype; category text; n int;
begin
 select * into c from public.vyruchay_v2_conversations where id=p_conversation for update;
 if not found or c.status<>'active' or p_user not in(c.owner_id,c.helper_id) then return null; end if;
 select t.category into category from public.vyruchay_v2_tasks t where t.id=c.task_id;
 if category<>'referral' or p_link is null or not ((p_link ~* '^https://[^[:space:]]+$' and char_length(p_link)<=1000) or p_link ~ '^[A-Za-z0-9_-]{3,80}$') or char_length(trim(p_terms)) not between 3 and 500 then return null; end if;
 if c.referral_ready_at is not null then return jsonb_build_object('ready',true,'already_ready',true); end if;
 insert into public.vyruchay_v2_referral_offers(conversation_id,user_id,link,terms) values(c.id,p_user,p_link,trim(p_terms))
 on conflict(conversation_id,user_id) do update set link=excluded.link,terms=excluded.terms,created_at=now();
 select count(*) into n from public.vyruchay_v2_referral_offers where conversation_id=c.id and user_id in(c.owner_id,c.helper_id);
 if n=2 then update public.vyruchay_v2_conversations set referral_ready_at=now() where id=c.id; end if;
 return jsonb_build_object('ready',n=2,'already_ready',false);
end $$;
