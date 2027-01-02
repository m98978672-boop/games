-- Облачная библиотека страниц для Supabase/PostgreSQL.
-- Локально у пользователя остаётся только catalog.json; эти таблицы живут в интернете.
-- Применять: psql "$DATABASE_URL" -f schema.sql   (или Supabase SQL Editor)

create extension if not exists pgcrypto;

create table if not exists public.librarian_pages (
    id          text primary key check (id ~ '^[A-Za-z0-9_-]{3,64}$'),
    owner_id    uuid not null default auth.uid(),
    title       text not null,
    kind        text not null default 'note'
                check (kind in ('fact', 'dialogue', 'skill', 'note', 'document')),
    tags        text[] not null default '{}',
    summary     text not null default '',
    location    text not null default '',
    content     text not null,
    size        integer not null default 0,
    sha256      text not null default '',
    revision    integer not null default 1,
    pinned      boolean not null default false,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);

create index if not exists librarian_pages_owner_updated
    on public.librarian_pages (owner_id, updated_at desc);

create index if not exists librarian_pages_tags
    on public.librarian_pages using gin (tags);

create index if not exists librarian_pages_search
    on public.librarian_pages
    using gin (to_tsvector('russian', title || ' ' || summary || ' ' || content));

-- Содержимое обновляется триггером, чтобы sha256/revision никогда не разъезжались с телом.
create or replace function public.librarian_touch_page()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    new.size := octet_length(new.content);
    new.sha256 := encode(digest(new.content, 'sha256'), 'hex');
    new.location := 'pages/' || new.id || '.json';
    if tg_op = 'UPDATE' then
        new.revision := coalesce(old.revision, 1) + 1;
        new.created_at := old.created_at;
    end if;
    return new;
end;
$$;

drop trigger if exists librarian_pages_touch on public.librarian_pages;
create trigger librarian_pages_touch
    before insert or update on public.librarian_pages
    for each row execute function public.librarian_touch_page();

-- RLS: каждый видит только свои страницы. Служебный токен агента работает через service_role.
alter table public.librarian_pages enable row level security;

drop policy if exists librarian_pages_own on public.librarian_pages;
create policy librarian_pages_own on public.librarian_pages
    for all
    using (owner_id = auth.uid())
    with check (owner_id = auth.uid());

-- Каталог без тел страниц: именно это скачивает клиент при синхронизации.
create or replace view public.librarian_catalog as
select id, title, kind, tags, summary, location, size, sha256, revision,
       pinned, created_at, updated_at
from public.librarian_pages
where owner_id = auth.uid();
