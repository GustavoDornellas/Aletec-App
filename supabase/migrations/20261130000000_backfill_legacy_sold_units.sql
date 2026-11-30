-- ============================================================================
-- Migration: Backfill de Placas ja Marcadas como Vendidas (Legado)
-- Objetivo:
--   Criar registros correspondentes em public.sales para todas as unidades em
--   public.units que ja estavam com status = 'sold' antes da criacao da tabela
--   de vendas, aplicando o valor base do produto e desconto padrao de 13% do
--   Mercado Livre (valor_liquido = round(valor_vendido * 0.87, 2)).
--   Operacao idempotente: ignora unidades que ja possuam venda ativa.
-- ============================================================================

insert into public.sales (
  unit_id,
  valor_vendido,
  valor_liquido,
  data_venda,
  previsao_recebimento,
  data_recebimento,
  origem,
  observacao
)
select
  u.id as unit_id,
  greatest(coalesce(p.price, 0.01), 0.01) as valor_vendido,
  round(greatest(coalesce(p.price, 0.01), 0.01) * 0.87, 2) as valor_liquido,
  (coalesce(u.updated_at, u.created_at, now()) at time zone 'America/Sao_Paulo')::date as data_venda,
  (coalesce(u.updated_at, u.created_at, now()) at time zone 'America/Sao_Paulo')::date as previsao_recebimento,
  (coalesce(u.updated_at, u.created_at, now()) at time zone 'America/Sao_Paulo')::date as data_recebimento,
  'manual' as origem,
  'Venda historica sincronizada a partir do estoque (-13% ML)' as observacao
from public.units u
join public.products p on p.id = u.product_id
where u.status = 'sold'
  and not exists (
    select 1
    from public.sales s
    left join public.returns r on r.sale_id = s.id
    where s.unit_id = u.id
      and coalesce(r.status, 'none') <> 'confirmed'
  );
