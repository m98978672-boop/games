-- Temporary user-specific write mode. Only references are stored, never message content.
create table public.vyruchay_v2_compose (
 user_id bigint primary key,
 conversation_id bigint not null references public.vyruchay_v2_conversations(id) on delete cascade,
 expires_at timestamptz not null default (now() + interval '30 minutes')
);
alter table public.vyruchay_v2_compose enable row level security;
revoke all on public.vyruchay_v2_compose from public,anon,authenticated;
