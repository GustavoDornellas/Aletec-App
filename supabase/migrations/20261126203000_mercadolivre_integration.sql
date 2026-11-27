-- ============================================================================
-- Migration: Estrutura da Integracao Oficial com o Mercado Livre
-- Objetivo:
--   1. public.ml_accounts: armazena tokens OAuth 2.0 exclusivamente no backend
--      (RLS habilitado SEM policies para anon/authenticated).
--   2. public.ml_listings: espelho dos anuncios publicados no Mercado Livre e
--      vinculo com produtos/unidades fisicas do Aletec.
--   3. public.ml_webhook_events: controle de idempotencia e auditoria de
--      notificacoes recebidas e reconciliacoes executadas.
-- ============================================================================

create table if not exists public.ml_accounts (
  id uuid primary key default gen_random_uuid(),
  ml_user_id bigint not null unique,
  nickname text,
  email text,
  site_id text default 'MLB',
  access_token text not null,
  refresh_token text not null,
  token_expires_at timestamptz not null,
  scope text,
  last_sync_at timestamptz,
  last_reconcile_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists ml_accounts_set_updated_at on public.ml_accounts;
create trigger ml_accounts_set_updated_at
before update on public.ml_accounts
for each row
execute function public.set_updated_at();

-- Tokens NUNCA ficam expostos para o cliente frontend: apenas service_role acessa.
alter table public.ml_accounts enable row level security;

create table if not exists public.ml_listings (
  id uuid primary key default gen_random_uuid(),
  ml_item_id text not null unique,
  ml_user_id bigint not null,
  product_id uuid references public.products(id) on delete set null,
  unit_id uuid references public.units(id) on delete set null,
  title text not null,
  price numeric(12, 2) not null default 0 check (price >= 0),
  available_quantity integer not null default 0 check (available_quantity >= 0),
  sold_quantity integer not null default 0 check (sold_quantity >= 0),
  status text not null default 'active',
  permalink text,
  thumbnail text,
  seller_custom_field text,
  last_synced_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ml_listings_product_id on public.ml_listings(product_id);
create index if not exists idx_ml_listings_unit_id on public.ml_listings(unit_id);
create index if not exists idx_ml_listings_status on public.ml_listings(status);

drop trigger if exists ml_listings_set_updated_at on public.ml_listings;
create trigger ml_listings_set_updated_at
before update on public.ml_listings
for each row
execute function public.set_updated_at();

alter table public.ml_listings enable row level security;

drop policy if exists "Authenticated users view ml_listings" on public.ml_listings;
create policy "Authenticated users view ml_listings"
  on public.ml_listings
  for select
  to authenticated
  using (true);

create table if not exists public.ml_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  topic text not null,
  resource text not null,
  ml_user_id bigint,
  status text not null default 'pending' check (status in ('pending', 'processed', 'ignored', 'error')),
  attempts integer not null default 1 check (attempts >= 1),
  payload jsonb,
  summary text,
  error_message text,
  received_at timestamptz not null default timezone('utc', now()),
  processed_at timestamptz
);

create index if not exists idx_ml_webhook_events_received_at
  on public.ml_webhook_events(received_at desc);

create index if not exists idx_ml_webhook_events_status
  on public.ml_webhook_events(status);

alter table public.ml_webhook_events enable row level security;

drop policy if exists "Authenticated users view ml_webhook_events" on public.ml_webhook_events;
create policy "Authenticated users view ml_webhook_events"
  on public.ml_webhook_events
  for select
  to authenticated
  using (true);
