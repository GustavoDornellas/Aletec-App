-- ============================================================================
-- Migration: Endurecimento de Politicas RLS (Row Level Security)
-- Objetivo:
--   Restringir o acesso das tabelas operacionais exclusivamente a usuarios
--   autenticados via Supabase Auth (`authenticated`), bloqueando acesso
--   anonimo nao autenticado com a chave publica ANON_KEY.
--   Observacao: Operacoes backend com SUPABASE_SERVICE_ROLE_KEY continuam
--   funcionando normalmente para webhooks e reconciliacao do Mercado Livre.
-- ============================================================================

alter table public.products enable row level security;
alter table public.units enable row level security;
alter table public.sales enable row level security;
alter table public.returns enable row level security;

drop policy if exists "Allow all products access" on public.products;
drop policy if exists "Authenticated users manage products" on public.products;
create policy "Authenticated users manage products"
  on public.products
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Allow all units access" on public.units;
drop policy if exists "Authenticated users manage units" on public.units;
create policy "Authenticated users manage units"
  on public.units
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Allow all sales access" on public.sales;
drop policy if exists "Authenticated users manage sales" on public.sales;
create policy "Authenticated users manage sales"
  on public.sales
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Allow all returns access" on public.returns;
drop policy if exists "Authenticated users manage returns" on public.returns;
create policy "Authenticated users manage returns"
  on public.returns
  for all
  to authenticated
  using (true)
  with check (true);
