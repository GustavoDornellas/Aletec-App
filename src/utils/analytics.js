import {
  normalizeReturnStatus,
  normalizeUnitStatus,
  RETURN_STATUS_CONFIRMED,
  RETURN_STATUS_REQUESTED,
  UNIT_STATUS_ANNOUNCED,
  UNIT_STATUS_IN_STOCK,
  UNIT_STATUS_RETURNED,
  UNIT_STATUS_SOLD,
  UNIT_STATUS_OPTIONS,
  getUnitStatusLabel,
  getUnitStatusTone,
} from '@/utils/produtoConstants';
import { computeVariation, parseDateOnly, startOfToday, toDateKey } from '@/utils/format';

/*
 * Regras de negocio (calculadas exclusivamente a partir do banco):
 * - Venda concluida: venda sem devolucao CONFIRMADA. Solicitacoes em aberto ou
 *   canceladas nao retiram a venda dos totais.
 * - Faturamento: soma de `valor_vendido` (bruto) das vendas concluidas.
 * - Recebido: soma de `valor_liquido` com `data_recebimento` ate hoje.
 * - A receber: `valor_liquido` sem data de recebimento ou com data futura.
 */

export function buildReturnBySaleId(returns) {
  return new Map((Array.isArray(returns) ? returns : []).map((item) => [item.saleId, item]));
}

export function isReturnConfirmed(returnRecord) {
  return Boolean(returnRecord) && normalizeReturnStatus(returnRecord.status) === RETURN_STATUS_CONFIRMED;
}

export function getCompletedSales(sales, returns) {
  const returnBySaleId = buildReturnBySaleId(returns);

  return (Array.isArray(sales) ? sales : []).filter(
    (sale) => sale?.id && !isReturnConfirmed(returnBySaleId.get(sale.id))
  );
}

function isWithin(date, from, to) {
  return Boolean(date) && date >= from && date <= to;
}

function monthRange(reference, offset = 0) {
  const start = new Date(reference.getFullYear(), reference.getMonth() + offset, 1);
  const end = new Date(reference.getFullYear(), reference.getMonth() + offset + 1, 0);
  return { start, end };
}

/** Totais financeiros de um conjunto de vendas em um intervalo opcional (por data da venda). */
export function summarizeSalesFinancials(sales, returns, range = null) {
  const today = startOfToday();
  const currentMonth = monthRange(today);
  const completedSales = getCompletedSales(sales, returns);

  return completedSales.reduce(
    (totals, sale) => {
      const saleDate = parseDateOnly(sale.saleDate);
      const receiptDate = parseDateOnly(sale.receiptDate);
      const inRange = !range || isWithin(saleDate, range.from, range.to);

      if (inRange) {
        totals.count += 1;
        totals.gross += sale.soldValue || 0;
        totals.net += sale.netValue || 0;

        if (receiptDate && receiptDate <= today) {
          totals.received += sale.netValue || 0;
        } else {
          totals.receivable += sale.netValue || 0;
        }
      }

      if (receiptDate && isWithin(receiptDate, currentMonth.start, today)) {
        totals.receivedThisMonth += sale.netValue || 0;
      }

      return totals;
    },
    { count: 0, gross: 0, net: 0, received: 0, receivable: 0, receivedThisMonth: 0 }
  );
}

/** Retorno/prejuizo em um intervalo (por data da devolucao). */
export function summarizeReturns(returns, range = null) {
  return (Array.isArray(returns) ? returns : []).reduce(
    (totals, item) => {
      const returnDate = parseDateOnly(item.returnDate);
      const status = normalizeReturnStatus(item.status);

      if (status === RETURN_STATUS_REQUESTED) {
        totals.openRequests += 1;
      }

      if (range && !isWithin(returnDate, range.from, range.to)) {
        return totals;
      }

      if (status === RETURN_STATUS_CONFIRMED) {
        totals.confirmed += 1;
        totals.loss += item.hadCost ? item.lossValue || 0 : 0;
      }

      if (status === RETURN_STATUS_REQUESTED) {
        totals.requestedInRange += 1;
      }

      return totals;
    },
    { confirmed: 0, requestedInRange: 0, openRequests: 0, loss: 0 }
  );
}

export const CHART_PERIODS = [
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: '6m', label: '6 meses' },
  { value: '12m', label: '12 meses' },
];

const MONTH_LABELS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function buildBuckets(period, today) {
  if (period === '7d' || period === '30d') {
    const days = period === '7d' ? 7 : 30;

    return Array.from({ length: days }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - index));
      const key = toDateKey(date);

      return {
        key,
        label: `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`,
        fullLabel: date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }),
      };
    });
  }

  const months = period === '6m' ? 6 : 12;

  return Array.from({ length: months }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth() - (months - 1 - index), 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

    return {
      key,
      label: MONTH_LABELS[date.getMonth()],
      fullLabel: date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
    };
  });
}

/** Serie temporal real de vendas concluidas para o grafico do Dashboard. */
export function buildSalesSeries(sales, returns, period = '30d') {
  const today = startOfToday();
  const isDaily = period === '7d' || period === '30d';
  const buckets = buildBuckets(period, today).map((bucket) => ({ ...bucket, revenue: 0, units: 0 }));
  const bucketByKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));

  getCompletedSales(sales, returns).forEach((sale) => {
    const date = parseDateOnly(sale.saleDate);

    if (!date) {
      return;
    }

    const key = isDaily
      ? toDateKey(date)
      : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const bucket = bucketByKey.get(key);

    if (bucket) {
      bucket.revenue += sale.soldValue || 0;
      bucket.units += 1;
    }
  });

  const previousTotals = { revenue: 0, units: 0 };
  const firstKeyDate = isDaily
    ? parseDateOnly(buckets[0].key)
    : new Date(Number(buckets[0].key.slice(0, 4)), Number(buckets[0].key.slice(5, 7)) - 1, 1);
  const spanDays = isDaily ? buckets.length : null;
  const previousFrom = isDaily
    ? new Date(firstKeyDate.getFullYear(), firstKeyDate.getMonth(), firstKeyDate.getDate() - spanDays)
    : new Date(firstKeyDate.getFullYear(), firstKeyDate.getMonth() - buckets.length, 1);
  const previousTo = new Date(firstKeyDate.getFullYear(), firstKeyDate.getMonth(), firstKeyDate.getDate() - 1);

  getCompletedSales(sales, returns).forEach((sale) => {
    const date = parseDateOnly(sale.saleDate);

    if (isWithin(date, previousFrom, previousTo)) {
      previousTotals.revenue += sale.soldValue || 0;
      previousTotals.units += 1;
    }
  });

  const totals = buckets.reduce(
    (accumulator, bucket) => ({
      revenue: accumulator.revenue + bucket.revenue,
      units: accumulator.units + bucket.units,
    }),
    { revenue: 0, units: 0 }
  );

  return { buckets, totals, previousTotals };
}

export function computeDashboardKpis(summary, sales, returns) {
  const today = startOfToday();
  const current = monthRange(today);
  const previous = monthRange(today, -1);
  const currentRange = { from: current.start, to: current.end };
  const previousRange = { from: previous.start, to: previous.end };

  const salesCurrent = summarizeSalesFinancials(sales, returns, currentRange);
  const salesPrevious = summarizeSalesFinancials(sales, returns, previousRange);
  const allSales = summarizeSalesFinancials(sales, returns);

  const completedSales = getCompletedSales(sales, returns);
  const receivedIn = (range, until) =>
    completedSales.reduce((total, sale) => {
      const receiptDate = parseDateOnly(sale.receiptDate);
      return isWithin(receiptDate, range.from, until) ? total + (sale.netValue || 0) : total;
    }, 0);
  const receivedCurrent = receivedIn(currentRange, today);
  const receivedPrevious = receivedIn(previousRange, previous.end);

  const returnsCurrent = summarizeReturns(returns, currentRange);
  const returnsPrevious = summarizeReturns(returns, previousRange);

  return {
    stock: {
      available: summary.inStockUnits + summary.availableUnits,
      inStock: summary.inStockUnits,
      announced: summary.availableUnits,
      value: summary.inventoryValue + summary.announcedValue,
    },
    salesMonth: {
      revenue: salesCurrent.gross,
      count: salesCurrent.count,
      variation: computeVariation(salesCurrent.gross, salesPrevious.gross),
    },
    received: {
      value: receivedCurrent,
      receivable: allSales.receivable,
      variation: computeVariation(receivedCurrent, receivedPrevious),
    },
    returns: {
      confirmed: returnsCurrent.confirmed,
      openRequests: returnsCurrent.openRequests,
      loss: returnsCurrent.loss,
      variation: computeVariation(returnsCurrent.confirmed, returnsPrevious.confirmed),
    },
  };
}

export function buildStockByStatus(products, unitsByProduct) {
  const counts = Object.fromEntries(UNIT_STATUS_OPTIONS.map((status) => [status, 0]));

  (Array.isArray(products) ? products : []).forEach((product) => {
    (unitsByProduct[product.id] || []).forEach((unit) => {
      const status = normalizeUnitStatus(unit.status);
      counts[status] = (counts[status] || 0) + (unit.quantity || 1);
    });
  });

  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);

  return UNIT_STATUS_OPTIONS.map((status) => ({
    status,
    label: getUnitStatusLabel(status),
    tone: getUnitStatusTone(status),
    value: counts[status] || 0,
    percentage: total > 0 ? (counts[status] / total) * 100 : 0,
  }));
}

export function buildRecentMovements(products, unitsByProduct, sales, returns, limit = 6) {
  const productById = new Map((products || []).map((product) => [product.id, product]));
  const saleById = new Map((sales || []).map((sale) => [sale.id, sale]));
  const events = [];

  (sales || []).forEach((sale) => {
    events.push({
      id: `sale-${sale.id}`,
      type: 'sale',
      title: `${sale.product?.brand || 'Produto'} ${sale.product?.pn || ''}`.trim(),
      detail: sale.unit?.sn ? `SN ${sale.unit.sn}` : 'Venda registrada',
      value: sale.soldValue,
      date: sale.saleDate,
      timestamp: sale.createdAt || sale.saleDate,
    });
  });

  (returns || []).forEach((item) => {
    const sale = saleById.get(item.saleId);
    events.push({
      id: `return-${item.id}`,
      type: 'return',
      status: item.status,
      title: `${sale?.product?.brand || 'Produto'} ${sale?.product?.pn || ''}`.trim(),
      detail: item.reason,
      value: item.hadCost ? item.lossValue : null,
      date: item.returnDate,
      timestamp: item.createdAt || item.returnDate,
    });
  });

  Object.entries(unitsByProduct || {}).forEach(([productId, units]) => {
    const product = productById.get(productId);

    units.forEach((unit) => {
      events.push({
        id: `unit-${unit.id}`,
        type: 'unit',
        title: `${product?.brand || product?.name || 'Produto'} ${product?.pn || ''}`.trim(),
        detail: `SN ${unit.sn}${unit.box ? ` · ${unit.box}` : ''}`,
        value: null,
        date: unit.createdAt,
        timestamp: unit.createdAt,
      });
    });
  });

  return events
    .filter((event) => event.timestamp)
    .sort((first, second) => new Date(second.timestamp) - new Date(first.timestamp))
    .slice(0, limit);
}

/**
 * Unidades marcadas como Vendida em `units` que ainda nao possuem venda ativa em `sales`
 * (ex.: placas marcadas como vendidas antes da criacao da tabela `sales`).
 */
export function getOrphanSoldUnits(products, unitsByProduct, sales = [], returns = []) {
  const returnBySaleId = buildReturnBySaleId(returns);
  const unitIdsWithActiveSale = new Set(
    (Array.isArray(sales) ? sales : [])
      .filter((sale) => sale?.unitId && !isReturnConfirmed(returnBySaleId.get(sale.id)))
      .map((sale) => sale.unitId)
  );

  return (products || []).flatMap((product) =>
    (unitsByProduct[product.id] || [])
      .filter(
        (unit) =>
          normalizeUnitStatus(unit.status) === UNIT_STATUS_SOLD &&
          !unitIdsWithActiveSale.has(unit.id)
      )
      .map((unit) => ({ unit, product, isOrphanSold: true }))
  );
}

/**
 * Unidades marcadas como Devolvida em `units` cuja ultima venda ainda nao possui
 * devolucao confirmada em `returns` (ex.: placas marcadas como devolvidas antes de `returns`).
 */
export function getOrphanReturnedUnits(products, unitsByProduct, sales = [], returns = []) {
  const returnBySaleId = buildReturnBySaleId(returns);
  const latestSaleByUnitId = new Map();

  (Array.isArray(sales) ? sales : []).forEach((sale) => {
    if (sale?.unitId && !latestSaleByUnitId.has(sale.unitId)) {
      latestSaleByUnitId.set(sale.unitId, sale);
    }
  });

  return (products || []).flatMap((product) =>
    (unitsByProduct[product.id] || [])
      .filter((unit) => {
        if (normalizeUnitStatus(unit.status) !== UNIT_STATUS_RETURNED) {
          return false;
        }

        const latestSale = latestSaleByUnitId.get(unit.id);
        return !latestSale || !isReturnConfirmed(returnBySaleId.get(latestSale.id));
      })
      .map((unit) => ({ unit, product, isOrphanReturned: true }))
  );
}

/** Unidades que podem receber lancamento de venda (disponiveis + vendidas sem registro em `sales`). */
export function getSellableUnits(products, unitsByProduct, sales = [], returns = []) {
  const availableOptions = (products || []).flatMap((product) =>
    (unitsByProduct[product.id] || [])
      .filter((unit) => [UNIT_STATUS_IN_STOCK, UNIT_STATUS_ANNOUNCED].includes(normalizeUnitStatus(unit.status)))
      .map((unit) => ({ unit, product, isOrphanSold: false }))
  );

  return [...getOrphanSoldUnits(products, unitsByProduct, sales, returns), ...availableOptions];
}

/** Alertas reais para o painel de notificacoes. */
export function buildNotifications(sales, returns, orphanSoldCount = 0, orphanReturnedCount = 0) {
  const today = startOfToday();
  const returnBySaleId = buildReturnBySaleId(returns);
  const notifications = [];

  if (orphanSoldCount > 0) {
    notifications.push({
      id: 'orphan-sold-units',
      tone: 'warning',
      title: `${orphanSoldCount} placa(s) vendida(s) sem lançamento em Vendas`,
      description: 'Sincronize em 1 clique na aba Vendas ou no Dashboard.',
      view: 'sales',
    });
  }

  if (orphanReturnedCount > 0) {
    notifications.push({
      id: 'orphan-returned-units',
      tone: 'warning',
      title: `${orphanReturnedCount} placa(s) devolvida(s) sem lançamento em Devoluções`,
      description: 'Sincronize em 1 clique na aba Devoluções ou no Dashboard.',
      view: 'returns',
    });
  }

  const overdue = (sales || []).filter((sale) => {
    if (sale.receiptDate || isReturnConfirmed(returnBySaleId.get(sale.id))) {
      return false;
    }

    const expected = parseDateOnly(sale.expectedReceiptDate);
    return expected && expected < today;
  });

  const dueToday = (sales || []).filter((sale) => {
    if (sale.receiptDate) {
      return false;
    }

    const expected = parseDateOnly(sale.expectedReceiptDate);
    return expected && expected.getTime() === today.getTime();
  });

  const openRequests = (returns || []).filter(
    (item) => normalizeReturnStatus(item.status) === RETURN_STATUS_REQUESTED
  );

  if (openRequests.length > 0) {
    notifications.push({
      id: 'open-returns',
      tone: 'warning',
      title: `${openRequests.length} solicitacao(oes) de devolucao em aberto`,
      description: 'Acompanhe e confirme ou cancele na tela de Devolucoes.',
      view: 'returns',
    });
  }

  if (overdue.length > 0) {
    notifications.push({
      id: 'overdue-receipts',
      tone: 'danger',
      title: `${overdue.length} recebimento(s) com previsao vencida`,
      description: 'Confirme o recebimento ou revise a previsao na tela de Vendas.',
      view: 'sales',
    });
  }

  if (dueToday.length > 0) {
    notifications.push({
      id: 'due-today',
      tone: 'accent',
      title: `${dueToday.length} recebimento(s) previsto(s) para hoje`,
      description: 'Confira o saldo e confirme quando o valor for liberado.',
      view: 'sales',
    });
  }

  return notifications;
}

/* ---------------------------------------------------------------------------
 * Periodos de consulta (Vendas, Devolucoes e Relatorios)
 * ------------------------------------------------------------------------- */

export const PERIOD_PRESETS = [
  { value: 'month', label: 'Mês atual' },
  { value: 'last-month', label: 'Mês anterior' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: 'year', label: 'Ano atual' },
  { value: 'all', label: 'Todo o período' },
  { value: 'custom', label: 'Personalizado' },
];

/** Converte um preset em intervalo { from, to } (datas locais) ou null (sem filtro). */
export function resolvePeriodRange(preset, custom = {}) {
  const today = startOfToday();

  switch (preset) {
    case 'month': {
      const { start, end } = monthRange(today);
      return { from: start, to: end };
    }
    case 'last-month': {
      const { start, end } = monthRange(today, -1);
      return { from: start, to: end };
    }
    case '90d':
      return { from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 89), to: today };
    case 'year':
      return { from: new Date(today.getFullYear(), 0, 1), to: new Date(today.getFullYear(), 11, 31) };
    case 'custom': {
      const from = parseDateOnly(custom.from);
      const to = parseDateOnly(custom.to);

      if (!from && !to) {
        return null;
      }

      return { from: from || new Date(2000, 0, 1), to: to || today };
    }
    default:
      return null;
  }
}

export function isDateInRange(value, range) {
  if (!range) {
    return true;
  }

  return isWithin(parseDateOnly(value), range.from, range.to);
}

/** Situacao de recebimento/devolucao exibida na tabela de vendas. */
export function getSaleSituation(sale, returnRecord) {
  const status = returnRecord ? normalizeReturnStatus(returnRecord.status) : null;

  if (status === RETURN_STATUS_CONFIRMED) {
    return { key: 'returned', label: 'Devolvida', tone: 'danger' };
  }

  if (status === RETURN_STATUS_REQUESTED) {
    return { key: 'return-requested', label: 'Devolução solicitada', tone: 'warning' };
  }

  const today = startOfToday();
  const receiptDate = parseDateOnly(sale.receiptDate);

  if (receiptDate && receiptDate <= today) {
    return { key: 'received', label: 'Recebido', tone: 'success' };
  }

  const expected = parseDateOnly(sale.expectedReceiptDate) || receiptDate;

  if (expected && expected < today) {
    return { key: 'overdue', label: 'Recebimento atrasado', tone: 'danger' };
  }

  return { key: 'pending', label: 'A receber', tone: 'neutral' };
}

/** Linhas mensais (ultimos N meses) para o relatorio consolidado. */
export function buildMonthlyReport(sales, returns, months = 12) {
  const today = startOfToday();

  return Array.from({ length: months }, (_, index) => {
    const offset = -(months - 1 - index);
    const { start, end } = monthRange(today, offset);
    const range = { from: start, to: end };
    const financials = summarizeSalesFinancials(sales, returns, range);
    const returnTotals = summarizeReturns(returns, range);

    return {
      key: toDateKey(start).slice(0, 7),
      label: start.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }),
      ...financials,
      returnsConfirmed: returnTotals.confirmed,
      loss: returnTotals.loss,
      result: financials.net - returnTotals.loss,
    };
  }).reverse();
}

/** Desempenho agrupado por marca ou categoria no intervalo. */
export function buildPerformanceBy(sales, returns, groupBy = 'brand', range = null) {
  const groups = new Map();

  getCompletedSales(sales, returns).forEach((sale) => {
    if (!isDateInRange(sale.saleDate, range)) {
      return;
    }

    const key =
      groupBy === 'category'
        ? sale.product?.category || 'Sem categoria'
        : sale.product?.brand || sale.product?.name || 'Sem marca';
    const current = groups.get(key) || { key, count: 0, gross: 0, net: 0 };
    current.count += 1;
    current.gross += sale.soldValue || 0;
    current.net += sale.netValue || 0;
    groups.set(key, current);
  });

  return [...groups.values()].sort((first, second) => second.gross - first.gross);
}
