-- NexCoin — схема для Supabase (когда дашь superbase)
-- Запуск: Supabase Dashboard -> SQL Editor -> вставить и Run
-- Dropbox будет использоваться для хранения артефактов модов/плагинов, не для базы.

create table if not exists nexcoin_servers (
  id text primary key,
  name text not null,
  address text not null,
  version text,
  api_key_hash text not null,
  online boolean default true,
  players int default 0,
  created_at timestamptz default now()
);

create table if not exists nexcoin_wallets (
  device_id text primary key,
  address text unique not null,
  nickname text,
  balance bigint default 0,
  shards int default 0,
  energy int default 100,
  last_ip text,
  frozen_until timestamptz,
  created_at timestamptz default now()
);

create table if not exists nexcoin_bounties (
  id text primary key,
  creator_device text references nexcoin_wallets(device_id),
  title text not null,
  description text,
  reward bigint not null,
  target_server_id text default 'ANY' references nexcoin_servers(id),
  required int default 1,
  progress int default 0,
  type text default 'kill',
  status text default 'open', -- open | in_progress | completed | cancelled
  accepted_by text references nexcoin_wallets(device_id),
  created_at timestamptz default now()
);

create table if not exists nexcoin_ledger (
  index bigint primary key,
  hash text unique not null,
  prev_hash text not null,
  type text not null,
  from_ref text,
  to_ref text,
  amount bigint default 0,
  meta jsonb default '{}',
  ts timestamptz default now()
);

create table if not exists nexcoin_escrows (
  id text primary key,
  from_device text references nexcoin_wallets(device_id),
  to_device text references nexcoin_wallets(device_id),
  server_id text references nexcoin_servers(id),
  items jsonb default '[]',
  status text default 'waiting_confirm',
  created_at timestamptz default now()
);

-- RLS: только service_role пишет, anon только читает ledger/servers
alter table nexcoin_servers enable row level security;
alter table nexcoin_wallets enable row level security;
alter table nexcoin_bounties enable row level security;
alter table nexcoin_ledger enable row level security;
alter table nexcoin_escrows enable row level security;
create policy "public read servers" on nexcoin_servers for select using (true);
create policy "public read ledger" on nexcoin_ledger for select using (true);
create policy "public read bounties" on nexcoin_bounties for select using (true);
