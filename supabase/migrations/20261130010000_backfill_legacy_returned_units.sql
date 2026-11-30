-- ============================================================================
-- Migration: Backfill de Placas ja Marcadas como Devolvidas (Legado)
-- Objetivo:
--   Garantir que todas as unidades em public.units com status = 'returned'
--   possuam:
--     1. Registro historico em public.sales (caso ainda nao exista), aplicando
--        valor_liquido = round(valor_vendido * 0.87, 2) (-13% ML).
--     2. Registro confirmado em public.returns vinculado a ultima venda da
--        unidade, preservando rastreabilidade em Devolucoes, Dashboard e
--        Relatorios sem inflar o faturamento concluido.
--   Operacao idempotente: pode ser executada mais de uma vez sem duplicar.
-- ============================================================================

do $$
declare
  rec record;
  target_sale_id uuid;
  derived_date date;
  gross_val numeric(12, 2);
  net_val numeric(12, 2);
begin
  for rec in
    select
      u.id as unit_id,
      u.updated_at,
      u.created_at,
      coalesce(p.price, 0.01) as product_price
    from public.units u
    join public.products p on p.id = u.product_id
    where u.status = 'returned'
  loop
    derived_date := (coalesce(rec.updated_at, rec.created_at, now()) at time zone 'America/Sao_Paulo')::date;
    gross_val := greatest(rec.product_price, 0.01);
    net_val := round(gross_val * 0.87, 2);
    target_sale_id := null;

    -- Verifica a venda mais recente da unidade
    select s.id
      into target_sale_id
    from public.sales s
    where s.unit_id = rec.unit_id
    order by s.data_venda desc, s.created_at desc
    limit 1;

    -- Caso nao exista nenhuma venda para esta unidade devolvida, cria a venda historica
    if target_sale_id is null then
      insert into public.sales (
        unit_id,
        valor_vendido,
        valor_liquido,
        data_venda,
        previsao_recebimento,
        data_recebimento,
        origem,
        observacao
      ) values (
        rec.unit_id,
        gross_val,
        net_val,
        derived_date,
        derived_date,
        derived_date,
        'manual',
        'Venda historica sincronizada junto da devolucao (-13% ML)'
      )
      returning id into target_sale_id;
    end if;

    -- Garante que a venda mais recente possua devolucao confirmada
    if exists (select 1 from public.returns r where r.sale_id = target_sale_id) then
      update public.returns
      set status = 'confirmed'
      where sale_id = target_sale_id
        and coalesce(status, 'confirmed') <> 'confirmed';
    else
      insert into public.returns (
        sale_id,
        status,
        teve_custo,
        valor_prejuizo,
        motivo,
        observacao,
        data_devolucao
      ) values (
        target_sale_id,
        'confirmed',
        false,
        0,
        'Devolucao sincronizada a partir do estoque',
        null,
        derived_date
      );
    end if;
  end loop;
end;
$$;
