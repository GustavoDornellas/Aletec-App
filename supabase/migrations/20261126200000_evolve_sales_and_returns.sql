-- ============================================================================
-- Migration: Evolucao de Vendas e Devolucoes
-- Objetivo:
--   1. Separar previsao_recebimento de data_recebimento em public.sales.
--   2. Registrar origem da venda ('manual' | 'mercadolivre') e pedido externo.
--   3. Diferenciar solicitacao de devolucao ('requested') de devolucao
--      efetivamente confirmada ('confirmed') ou cancelada ('canceled').
--   4. Permitir revenda futura de uma unidade cuja venda anterior teve
--      devolucao confirmada, bloqueando apenas vendas ativas duplicadas.
-- ============================================================================

alter table public.sales
  add column if not exists previsao_recebimento date,
  add column if not exists origem text not null default 'manual',
  add column if not exists external_order_id text;

alter table public.sales
  drop constraint if exists sales_origem_check;

alter table public.sales
  add constraint sales_origem_check
  check (origem in ('manual', 'mercadolivre'));

alter table public.sales
  drop constraint if exists sales_expected_receipt_after_sale_check;

alter table public.sales
  add constraint sales_expected_receipt_after_sale_check
  check (previsao_recebimento is null or previsao_recebimento >= data_venda);

create unique index if not exists idx_sales_external_order_id_unique
  on public.sales(external_order_id)
  where external_order_id is not null;

create index if not exists idx_sales_previsao_recebimento
  on public.sales(previsao_recebimento);

-- Substitui a constraint global UNIQUE(unit_id) por validacao que permite
-- novo registro historico somente se todas as vendas anteriores da unidade
-- possuirem devolucao confirmada.
alter table public.sales
  drop constraint if exists sales_unit_id_key;

create or replace function public.check_unit_active_sale()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1
    from public.sales existing_sale
    left join public.returns existing_return
      on existing_return.sale_id = existing_sale.id
    where existing_sale.unit_id = new.unit_id
      and existing_sale.id is distinct from new.id
      and coalesce(existing_return.status, 'none') <> 'confirmed'
  ) then
    raise exception 'unit_has_active_sale: Esta unidade ja possui uma venda ativa.'
      using errcode = '23505';
  end if;

  return new;
end;
$$;

-- Evolucao da tabela public.returns
alter table public.returns
  add column if not exists status text not null default 'confirmed',
  add column if not exists external_claim_id text;

alter table public.returns
  drop constraint if exists returns_status_check;

alter table public.returns
  add constraint returns_status_check
  check (status in ('requested', 'confirmed', 'canceled'));

create unique index if not exists idx_returns_external_claim_id_unique
  on public.returns(external_claim_id)
  where external_claim_id is not null;

create index if not exists idx_returns_status
  on public.returns(status);

drop trigger if exists sales_prevent_duplicate_active_unit on public.sales;
create trigger sales_prevent_duplicate_active_unit
before insert or update of unit_id on public.sales
for each row
execute function public.check_unit_active_sale();

-- Atualiza sincronizacao de status comercial da unidade:
-- Apenas devolucoes CONFIRMADAS na venda mais recente alteram a unidade para
-- 'returned'. Solicitacoes ('requested') ou canceladas ('canceled') preservam
-- a unidade como 'sold'.
create or replace function public.sync_unit_commercial_status(target_unit_id uuid)
returns void
language plpgsql
as $$
declare
  latest_sale_id uuid;
  latest_return_status text;
begin
  if target_unit_id is null then
    return;
  end if;

  select sales.id, returns.status
    into latest_sale_id, latest_return_status
  from public.sales
  left join public.returns on returns.sale_id = sales.id
  where sales.unit_id = target_unit_id
  order by sales.data_venda desc, sales.created_at desc
  limit 1;

  if latest_sale_id is null then
    update public.units
    set status = 'in_stock'
    where id = target_unit_id
      and status in ('sold', 'returned');
    return;
  end if;

  if latest_return_status = 'confirmed' then
    update public.units
    set status = 'returned'
    where id = target_unit_id;
    return;
  end if;

  update public.units
  set status = 'sold'
  where id = target_unit_id;
end;
$$;
