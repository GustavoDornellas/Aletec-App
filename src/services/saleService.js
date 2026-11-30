'use client';

import { getSupabaseClient, mapSupabaseError } from '@/services/supabaseClient';
import {
  normalizeReturnStatus,
  RETURN_STATUS_CONFIRMED,
  SALE_ORIGIN_MANUAL,
} from '@/utils/produtoConstants';
import { toDateKey, todayKey } from '@/utils/format';
import { createErrorResponse, createSuccessResponse } from '@/utils/serviceResponse';
import { calculateNetFromGross, validateReturn, validateSale } from '@/utils/validateSale';

/*
 * Colunas introduzidas pela migration 20261126200000_evolve_sales_and_returns.sql.
 * Enquanto a migration nao estiver aplicada no projeto Supabase, o servico
 * continua funcionando com o schema antigo (fallback controlado).
 */
const OPTIONAL_SALE_COLUMNS = ['previsao_recebimento'];
const OPTIONAL_RETURN_COLUMNS = ['status'];
const PENDING_MIGRATION_MESSAGE =
  'Aplique a migration 20261126200000_evolve_sales_and_returns.sql no Supabase para usar este recurso.';

const SALE_SELECT = `
  *,
  units (
    id,
    product_id,
    status,
    sn,
    storage_box,
    products (
      id,
      name,
      pn,
      category
    )
  )
`;

function mapSale(row) {
  return {
    id: row.id,
    unitId: row.unit_id,
    soldValue: Number(row.valor_vendido) || 0,
    netValue: Number(row.valor_liquido) || 0,
    saleDate: row.data_venda,
    expectedReceiptDate: row.previsao_recebimento ?? null,
    receiptDate: row.data_recebimento,
    note: row.observacao || '',
    origin: row.origem || SALE_ORIGIN_MANUAL,
    externalOrderId: row.external_order_id || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    unit: row.units
      ? {
          id: row.units.id,
          productId: row.units.product_id,
          status: row.units.status,
          sn: row.units.sn || '',
          box: row.units.storage_box || '',
        }
      : null,
    product: row.units?.products
      ? {
          id: row.units.products.id,
          brand: row.units.products.name,
          name: row.units.products.name,
          pn: row.units.products.pn,
          category: row.units.products.category,
        }
      : null,
  };
}

function mapReturn(row) {
  return {
    id: row.id,
    saleId: row.sale_id,
    status: normalizeReturnStatus(row.status ?? RETURN_STATUS_CONFIRMED),
    hadCost: Boolean(row.teve_custo),
    lossValue: Number(row.valor_prejuizo) || 0,
    reason: row.motivo,
    note: row.observacao || '',
    returnDate: row.data_devolucao,
    externalClaimId: row.external_claim_id || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getMissingColumn(error, candidates) {
  const text = `${error?.message ?? ''} ${error?.details ?? ''} ${error?.hint ?? ''}`.toLowerCase();
  const isMissingColumnError =
    error?.code === 'PGRST204' || error?.code === '42703' || text.includes('column');

  if (!isMissingColumnError) {
    return null;
  }

  return candidates.find((column) => text.includes(column)) || null;
}

function mapSaleError(error, fallbackMessage) {
  const text = String(error?.message ?? '').toLowerCase();

  if (text.includes('sales_unit_id_key') || text.includes('unit_has_active_sale')) {
    return createErrorResponse('Esta unidade ja possui uma venda ativa registrada.', {
      code: 'duplicate_sale',
    });
  }

  if (text.includes('returns_sale_id_key')) {
    return createErrorResponse('Esta venda ja possui uma devolucao registrada.', {
      code: 'duplicate_return',
    });
  }

  if (text.includes('violates foreign key') && text.includes('returns')) {
    return createErrorResponse(
      'Esta venda possui devolucao vinculada e nao pode ser excluida. O historico e preservado.',
      { code: 'sale_has_return' }
    );
  }

  return mapSupabaseError(error, fallbackMessage);
}

/**
 * Executa um insert/update e, se o banco ainda nao tiver alguma coluna opcional,
 * repete a operacao sem ela.
 */
async function runWithOptionalColumns(operation, payload, optionalColumns) {
  let currentPayload = { ...payload };
  const removedColumns = [];

  for (let attempt = 0; attempt <= optionalColumns.length; attempt += 1) {
    const response = await operation(currentPayload);

    if (!response.error) {
      return { ...response, removedColumns };
    }

    const missingColumn = getMissingColumn(response.error, optionalColumns);

    if (!missingColumn || !(missingColumn in currentPayload)) {
      return { ...response, removedColumns };
    }

    removedColumns.push(missingColumn);
    currentPayload = Object.fromEntries(
      Object.entries(currentPayload).filter(([column]) => column !== missingColumn)
    );
  }

  return { data: null, error: new Error('Nao foi possivel concluir a operacao.'), removedColumns };
}

function buildSalePayload(sale, values) {
  return {
    unit_id: sale.unitId,
    valor_vendido: values.soldValue,
    valor_liquido: values.netValue,
    data_venda: sale.saleDate,
    previsao_recebimento: sale.expectedReceiptDate || null,
    data_recebimento: sale.receiptDate || null,
    observacao: String(sale.note ?? '').trim() || null,
  };
}

export async function listSales() {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('sales')
      .select(SALE_SELECT)
      .order('data_venda', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      return mapSupabaseError(error, 'Nao foi possivel carregar as vendas.');
    }

    return createSuccessResponse((data || []).map(mapSale));
  } catch (error) {
    return mapSupabaseError(error, 'Nao foi possivel carregar as vendas.');
  }
}

export async function listReturns() {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('returns')
      .select('*')
      .order('data_devolucao', { ascending: false });

    if (error) {
      return mapSupabaseError(error, 'Nao foi possivel carregar as devolucoes.');
    }

    return createSuccessResponse((data || []).map(mapReturn));
  } catch (error) {
    return mapSupabaseError(error, 'Nao foi possivel carregar as devolucoes.');
  }
}

export async function createSale(sale) {
  const validation = validateSale(sale);

  if (!validation.isValid) {
    return createErrorResponse('Revise os dados da venda antes de salvar.', {
      code: 'validation_error',
      fields: validation.errors,
    });
  }

  try {
    const supabase = getSupabaseClient();
    const payload = buildSalePayload(sale, validation.values);

    const { data, error, removedColumns } = await runWithOptionalColumns(
      (nextPayload) => supabase.from('sales').insert(nextPayload).select(SALE_SELECT).single(),
      payload,
      OPTIONAL_SALE_COLUMNS
    );

    if (error) {
      return mapSaleError(error, 'Nao foi possivel registrar a venda.');
    }

    return createSuccessResponse(
      mapSale(data),
      removedColumns.length > 0
        ? `Venda registrada. A previsao de recebimento nao foi salva: ${PENDING_MIGRATION_MESSAGE}`
        : 'Venda registrada com sucesso.'
    );
  } catch (error) {
    return mapSaleError(error, 'Nao foi possivel registrar a venda.');
  }
}

export async function updateSale(saleId, sale) {
  const validation = validateSale(sale);

  if (!validation.isValid) {
    return createErrorResponse('Revise os dados da venda antes de salvar.', {
      code: 'validation_error',
      fields: validation.errors,
    });
  }

  try {
    const supabase = getSupabaseClient();
    const payload = buildSalePayload(sale, validation.values);

    const { data, error, removedColumns } = await runWithOptionalColumns(
      (nextPayload) =>
        supabase.from('sales').update(nextPayload).eq('id', saleId).select(SALE_SELECT).single(),
      payload,
      OPTIONAL_SALE_COLUMNS
    );

    if (error) {
      return mapSaleError(error, 'Nao foi possivel atualizar a venda.');
    }

    return createSuccessResponse(
      mapSale(data),
      removedColumns.length > 0
        ? `Venda atualizada. A previsao de recebimento nao foi salva: ${PENDING_MIGRATION_MESSAGE}`
        : 'Venda atualizada com sucesso.'
    );
  } catch (error) {
    return mapSaleError(error, 'Nao foi possivel atualizar a venda.');
  }
}

export async function confirmSaleReceipt(saleId, receiptDate) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('sales')
      .update({ data_recebimento: receiptDate })
      .eq('id', saleId)
      .select(SALE_SELECT)
      .single();

    if (error) {
      return mapSaleError(error, 'Nao foi possivel confirmar o recebimento.');
    }

    return createSuccessResponse(mapSale(data), 'Recebimento confirmado.');
  } catch (error) {
    return mapSaleError(error, 'Nao foi possivel confirmar o recebimento.');
  }
}

export async function deleteSale(saleId) {
  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('sales').delete().eq('id', saleId);

    if (error) {
      return mapSaleError(error, 'Nao foi possivel excluir a venda.');
    }

    return createSuccessResponse(true, 'Venda excluida. A unidade voltou para o estoque.');
  } catch (error) {
    return mapSaleError(error, 'Nao foi possivel excluir a venda.');
  }
}

function buildReturnPayload(returnRecord, values) {
  return {
    sale_id: returnRecord.saleId,
    status: normalizeReturnStatus(returnRecord.status),
    teve_custo: values.hadCost,
    valor_prejuizo: values.hadCost ? values.lossValue : 0,
    motivo: String(returnRecord.reason ?? '').trim(),
    observacao: String(returnRecord.note ?? '').trim() || null,
    data_devolucao: returnRecord.returnDate,
  };
}

async function saveReturnRecord(operation, returnRecord, fallbackMessage) {
  const validation = validateReturn(returnRecord);

  if (!validation.isValid) {
    return createErrorResponse('Revise os dados da devolucao antes de salvar.', {
      code: 'validation_error',
      fields: validation.errors,
    });
  }

  const payload = buildReturnPayload(returnRecord, validation.values);
  const { data, error, removedColumns } = await runWithOptionalColumns(
    operation,
    payload,
    OPTIONAL_RETURN_COLUMNS
  );

  if (error) {
    return mapSaleError(error, fallbackMessage);
  }

  if (removedColumns.includes('status') && payload.status !== RETURN_STATUS_CONFIRMED) {
    return createSuccessResponse(
      mapReturn(data),
      `Devolucao salva como confirmada. Para registrar solicitacoes em aberto: ${PENDING_MIGRATION_MESSAGE}`
    );
  }

  return createSuccessResponse(mapReturn(data), 'Devolucao salva com sucesso.');
}

function deriveUnitSaleDate(unit, maxDateKey = null) {
  const rawTimestamp = unit?.updatedAt || unit?.createdAt;
  let dateKey = todayKey();

  if (rawTimestamp) {
    const parsed = new Date(rawTimestamp);

    if (!Number.isNaN(parsed.getTime())) {
      dateKey = toDateKey(parsed);
    }
  }

  if (maxDateKey && dateKey > maxDateKey) {
    return maxDateKey;
  }

  return dateKey;
}

/**
 * Sincroniza em lote as unidades marcadas como `Vendida` no estoque que ainda nao
 * possuem registro ativo em `public.sales`, aplicando -13% (taxa padrao ML) no liquido.
 */
export async function syncOrphanSoldUnits(orphanItems = []) {
  if (!Array.isArray(orphanItems) || orphanItems.length === 0) {
    return createSuccessResponse({ syncedCount: 0 }, 'Nenhuma venda pendente para sincronizar.');
  }

  try {
    const supabase = getSupabaseClient();
    const [{ data: existingSales, error: salesError }, { data: existingReturns, error: returnsError }] =
      await Promise.all([
        supabase.from('sales').select('id, unit_id'),
        supabase.from('returns').select('sale_id, status'),
      ]);

    if (salesError) {
      return mapSaleError(salesError, 'Nao foi possivel verificar as vendas existentes.');
    }

    if (returnsError) {
      return mapSaleError(returnsError, 'Nao foi possivel verificar as devolucoes existentes.');
    }

    const confirmedReturnSaleIds = new Set(
      (existingReturns || [])
        .filter((row) => normalizeReturnStatus(row.status ?? RETURN_STATUS_CONFIRMED) === RETURN_STATUS_CONFIRMED)
        .map((row) => row.sale_id)
    );

    const activeUnitIds = new Set(
      (existingSales || [])
        .filter((row) => !confirmedReturnSaleIds.has(row.id))
        .map((row) => row.unit_id)
    );

    const pendingItems = orphanItems.filter(
      (item) => item?.unit?.id && !activeUnitIds.has(item.unit.id)
    );

    if (pendingItems.length === 0) {
      return createSuccessResponse({ syncedCount: 0 }, 'Todas as placas vendidas ja estao sincronizadas.');
    }

    const rows = pendingItems.map(({ unit, product }) => {
      const gross = Math.max(0.01, Number(product?.price) || 0.01);
      const net = calculateNetFromGross(gross);
      const saleDate = deriveUnitSaleDate(unit);

      return {
        unit_id: unit.id,
        valor_vendido: gross,
        valor_liquido: net,
        data_venda: saleDate,
        previsao_recebimento: saleDate,
        data_recebimento: saleDate,
        observacao: 'Sincronizada a partir do estoque (-13% ML)',
      };
    });

    let includeExpected = true;
    let insertResult = await supabase.from('sales').insert(rows).select('id');

    if (insertResult.error && getMissingColumn(insertResult.error, OPTIONAL_SALE_COLUMNS)) {
      includeExpected = false;
      const fallbackRows = rows.map((row) =>
        Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'previsao_recebimento'))
      );
      insertResult = await supabase.from('sales').insert(fallbackRows).select('id');
    }

    if (insertResult.error) {
      return mapSaleError(insertResult.error, 'Nao foi possivel sincronizar as placas vendidas.');
    }

    const syncedCount = insertResult.data?.length || rows.length;
    return createSuccessResponse(
      { syncedCount, includeExpected },
      `${syncedCount} venda(s) sincronizada(s) com desconto padrao de 13% no valor liquido.`
    );
  } catch (error) {
    return mapSaleError(error, 'Nao foi possivel sincronizar as placas vendidas.');
  }
}

export async function createReturn(returnRecord) {
  try {
    const supabase = getSupabaseClient();
    let resolvedSaleId = String(returnRecord.saleId ?? '').trim();

    // Caso a devolucao seja aberta sobre uma placa Vendida antiga ainda sem linha em `sales`,
    // cria primeiro o registro historico da venda preservando a rastreabilidade.
    if (resolvedSaleId.startsWith('orphan:')) {
      const orphanUnitId = resolvedSaleId.slice(7);
      const gross = Math.max(0.01, Number(returnRecord.orphanGrossValue) || 0.01);
      const net = calculateNetFromGross(gross);
      const saleDate = deriveUnitSaleDate(returnRecord.orphanUnit, returnRecord.returnDate);

      const salePayload = {
        unit_id: orphanUnitId,
        valor_vendido: gross,
        valor_liquido: net,
        data_venda: saleDate,
        previsao_recebimento: saleDate,
        data_recebimento: saleDate,
        observacao: 'Venda historica registrada ao abrir devolucao (-13% ML)',
      };

      const createdSale = await runWithOptionalColumns(
        (nextPayload) => supabase.from('sales').insert(nextPayload).select('id').single(),
        salePayload,
        OPTIONAL_SALE_COLUMNS
      );

      if (createdSale.error || !createdSale.data?.id) {
        return mapSaleError(
          createdSale.error,
          'Nao foi possivel vincular a venda historica desta unidade antes da devolucao.'
        );
      }

      resolvedSaleId = createdSale.data.id;
    }

    return await saveReturnRecord(
      (payload) => supabase.from('returns').insert(payload).select('*').single(),
      { ...returnRecord, saleId: resolvedSaleId },
      'Nao foi possivel registrar a devolucao.'
    );
  } catch (error) {
    return mapSaleError(error, 'Nao foi possivel registrar a devolucao.');
  }
}

export async function updateReturn(returnId, returnRecord) {
  try {
    const supabase = getSupabaseClient();
    return await saveReturnRecord(
      (payload) => supabase.from('returns').update(payload).eq('id', returnId).select('*').single(),
      returnRecord,
      'Nao foi possivel atualizar a devolucao.'
    );
  } catch (error) {
    return mapSaleError(error, 'Nao foi possivel atualizar a devolucao.');
  }
}
