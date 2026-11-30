'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState, PageHeader } from '@/components/ui/Card';
import { FadeIn } from '@/components/ui/MotionPrimitives';
import {
  buildReturnBySaleId,
  getSaleSituation,
  isDateInRange,
  PERIOD_PRESETS,
  resolvePeriodRange,
  summarizeSalesFinancials,
} from '@/utils/analytics';
import { formatCurrency, formatDate, formatNumber, todayKey } from '@/utils/format';
import { SALE_ORIGIN_MERCADO_LIVRE } from '@/utils/produtoConstants';

const SITUATION_FILTERS = [
  { value: 'all', label: 'Todas as situações' },
  { value: 'received', label: 'Recebidas' },
  { value: 'pending', label: 'A receber' },
  { value: 'overdue', label: 'Recebimento atrasado' },
  { value: 'return-requested', label: 'Devolução solicitada' },
  { value: 'returned', label: 'Devolvidas' },
];

export function SalesView({
  sales = [],
  returns = [],
  orphanSoldCount = 0,
  onSyncLegacySales,
  onOpenSale,
  onOpenReturn,
  onMarkReceived,
  onRemoveSale,
  onFeedback,
}) {
  const [periodPreset, setPeriodPreset] = useState('all');
  const [customRange, setCustomRange] = useState({ from: '', to: '' });
  const [situationFilter, setSituationFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmingId, setConfirmingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [syncingLegacy, setSyncingLegacy] = useState(false);

  async function handleSyncLegacy() {
    if (!onSyncLegacySales) {
      return;
    }

    setSyncingLegacy(true);
    const response = await onSyncLegacySales();
    setSyncingLegacy(false);

    onFeedback?.({
      type: response.success ? 'success' : 'error',
      message: response.success ? response.message : response.error?.message,
    });
  }

  const returnBySaleId = useMemo(() => buildReturnBySaleId(returns), [returns]);
  const activeRange = useMemo(
    () => resolvePeriodRange(periodPreset, customRange),
    [customRange, periodPreset]
  );

  const periodFinancials = useMemo(
    () => summarizeSalesFinancials(sales, returns, activeRange),
    [activeRange, returns, sales]
  );

  const filteredSales = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return sales.filter((sale) => {
      if (!isDateInRange(sale.saleDate, activeRange)) {
        return false;
      }

      const returnRecord = returnBySaleId.get(sale.id);
      const situation = getSaleSituation(sale, returnRecord);

      if (situationFilter !== 'all' && situation.key !== situationFilter) {
        return false;
      }

      if (!query) {
        return true;
      }

      const haystack = [
        sale.product?.brand,
        sale.product?.pn,
        sale.unit?.sn,
        sale.note,
        sale.externalOrderId,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [activeRange, returnBySaleId, sales, searchTerm, situationFilter]);

  async function handleConfirmReceipt(sale) {
    setConfirmingId(sale.id);
    const response = await onMarkReceived(sale.id, todayKey());
    setConfirmingId(null);

    onFeedback?.({
      type: response.success ? 'success' : 'error',
      message: response.success ? response.message : response.error.message,
    });
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) {
      return;
    }

    setIsDeleting(true);
    const response = await onRemoveSale(deleteTarget.id);
    setIsDeleting(false);

    if (!response.success) {
      onFeedback?.({ type: 'error', message: response.error.message });
      return;
    }

    onFeedback?.({ type: 'success', message: response.message });
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Vendas"
        description="Histórico comercial, valores brutos e líquidos, previsão e confirmação de recebimento."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => onOpenSale(null)}>
            Registrar venda
          </Button>
        }
      />

      {orphanSoldCount > 0 ? (
        <Card className="flex flex-col gap-4 border-warning/30 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-warning/25 bg-warning-soft text-warning">
              <AlertTriangle size={15} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-fg">
                {formatNumber(orphanSoldCount)} placa(s) marcada(s) como Vendida no estoque sem lançamento financeiro
              </p>
              <p className="mt-0.5 text-xs text-fg-muted">
                Importe para a aba Vendas aplicando automaticamente o valor líquido com desconto de 13% do Mercado Livre.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            icon={RefreshCw}
            loading={syncingLegacy}
            onClick={handleSyncLegacy}
            className="shrink-0"
          >
            Sincronizar {formatNumber(orphanSoldCount)} venda(s) (-13% ML)
          </Button>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {[
          {
            label: 'Faturamento bruto',
            value: formatCurrency(periodFinancials.gross),
            sub: `${formatNumber(periodFinancials.count)} venda(s) concluída(s) no período`,
          },
          {
            label: 'Valor líquido',
            value: formatCurrency(periodFinancials.net),
            sub: 'Após descontos da operação',
          },
          {
            label: 'Saldo recebido',
            value: formatCurrency(periodFinancials.received),
            sub: 'Recebimento já confirmado',
            tone: 'text-success',
          },
          {
            label: 'A receber',
            value: formatCurrency(periodFinancials.receivable),
            sub: 'Aguardando liberação',
          },
        ].map((card, index) => (
          <FadeIn key={card.label} delay={index * 0.03}>
            <Card className="h-full p-5 sm:p-6 hover:border-line-strong">
              <p className="text-xs font-medium text-fg-muted">{card.label}</p>
              <p className={`tabular mt-3 text-2xl font-semibold ${card.tone || 'text-fg'}`}>
                {card.value}
              </p>
              <p className="tabular mt-1.5 text-xs text-fg-subtle">{card.sub}</p>
            </Card>
          </FadeIn>
        ))}
      </div>

      <Card className="p-5">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_190px_210px]">
          <div className="relative">
            <Search
              size={15}
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-subtle"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Buscar por marca, modelo, número de série ou pedido..."
              aria-label="Buscar vendas"
              className="field pl-9 pr-9"
            />
            {searchTerm ? (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-fg-subtle hover:bg-hover hover:text-fg"
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <select
            value={periodPreset}
            onChange={(event) => setPeriodPreset(event.target.value)}
            aria-label="Período de consulta"
            className="field"
          >
            {PERIOD_PRESETS.map((preset) => (
              <option key={preset.value} value={preset.value}>
                {preset.label}
              </option>
            ))}
          </select>

          <select
            value={situationFilter}
            onChange={(event) => setSituationFilter(event.target.value)}
            aria-label="Filtrar por situação"
            className="field"
          >
            {SITUATION_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {periodPreset === 'custom' ? (
          <div className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-2 md:max-w-md">
            <div>
              <label htmlFor="sales-from" className="field-label">
                Data inicial
              </label>
              <input
                id="sales-from"
                type="date"
                value={customRange.from}
                onChange={(event) =>
                  setCustomRange((current) => ({ ...current, from: event.target.value }))
                }
                className="field"
              />
            </div>
            <div>
              <label htmlFor="sales-to" className="field-label">
                Data final
              </label>
              <input
                id="sales-to"
                type="date"
                value={customRange.to}
                onChange={(event) =>
                  setCustomRange((current) => ({ ...current, to: event.target.value }))
                }
                className="field"
              />
            </div>
          </div>
        ) : null}
      </Card>

      {filteredSales.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={Receipt}
            title="Nenhuma venda encontrada neste período"
            description="Altere o filtro de período ou registre uma nova venda de placa."
            action={
              <Button variant="primary" icon={Plus} onClick={() => onOpenSale(null)}>
                Registrar venda
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-elevated/60 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
                  <th className="px-6 py-3.5">Produto vendido</th>
                  <th className="px-4 py-3.5">Data</th>
                  <th className="px-4 py-3.5 text-right">Valor bruto</th>
                  <th className="px-4 py-3.5 text-right">Valor líquido</th>
                  <th className="px-4 py-3.5">Previsão</th>
                  <th className="px-4 py-3.5">Recebimento</th>
                  <th className="px-4 py-3.5">Situação</th>
                  <th className="px-6 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredSales.map((sale) => {
                  const returnRecord = returnBySaleId.get(sale.id);
                  const situation = getSaleSituation(sale, returnRecord);
                  const canConfirmReceipt =
                    !sale.receiptDate && situation.key !== 'returned';

                  return (
                    <tr
                      key={sale.id}
                      className="transition-colors hover:bg-white/[0.025]"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-fg">
                            {sale.product
                              ? `${sale.product.brand} ${sale.product.pn}`
                              : 'Produto removido'}
                          </span>
                          {sale.origin === SALE_ORIGIN_MERCADO_LIVRE ? (
                            <Badge tone="accent" dot={false}>
                              <Store size={11} aria-hidden="true" />
                              ML
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-fg-subtle">
                          {sale.unit?.sn ? `SN ${sale.unit.sn}` : 'Sem serial'}
                          {sale.note ? ` · ${sale.note}` : ''}
                        </p>
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-3.5 text-fg-muted">
                        {formatDate(sale.saleDate)}
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-3.5 text-right font-medium text-fg">
                        {formatCurrency(sale.soldValue)}
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-3.5 text-right font-semibold text-fg">
                        {formatCurrency(sale.netValue)}
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-3.5 text-fg-muted">
                        {formatDate(sale.expectedReceiptDate)}
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-3.5 text-fg-muted">
                        {formatDate(sale.receiptDate)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <Badge tone={situation.tone}>{situation.label}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canConfirmReceipt ? (
                            <Button
                              size="sm"
                              variant="success"
                              icon={CheckCircle2}
                              loading={confirmingId === sale.id}
                              onClick={() => handleConfirmReceipt(sale)}
                            >
                              Receber
                            </Button>
                          ) : null}
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            icon={Pencil}
                            aria-label="Editar venda"
                            title="Editar venda"
                            onClick={() => onOpenSale(sale)}
                          />
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            icon={RotateCcw}
                            aria-label={returnRecord ? 'Ver devolução' : 'Registrar devolução'}
                            title={returnRecord ? 'Editar devolução' : 'Registrar devolução'}
                            onClick={() => onOpenReturn(returnRecord || null, sale.id)}
                          />
                          {!returnRecord ? (
                            <Button
                              size="icon-sm"
                              variant="danger-ghost"
                              icon={Trash2}
                              aria-label="Excluir venda"
                              title="Excluir venda"
                              onClick={() => setDeleteTarget(sale)}
                            />
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line bg-elevated/35 px-5 py-3 text-xs text-fg-subtle">
            Exibindo {formatNumber(filteredSales.length)} registro(s) de venda
          </div>
        </Card>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Excluir registro de venda?"
        description="Use a exclusão apenas para lançamentos cadastrados por engano. Para vendas reais desfeitas pelo comprador, registre uma devolução para preservar o histórico."
        confirmLabel="Excluir venda"
        isLoading={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
