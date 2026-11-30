'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { Badge, SegmentedControl } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState, PageHeader } from '@/components/ui/Card';
import { FadeIn } from '@/components/ui/MotionPrimitives';
import { summarizeReturns } from '@/utils/analytics';
import { formatCurrency, formatDate, formatNumber } from '@/utils/format';
import {
  getReturnStatusLabel,
  getReturnStatusTone,
  normalizeReturnStatus,
  RETURN_STATUS_CANCELED,
  RETURN_STATUS_CONFIRMED,
  RETURN_STATUS_REQUESTED,
} from '@/utils/produtoConstants';

export function ReturnsView({
  returns = [],
  sales = [],
  onOpenReturn,
  onSaveReturn,
  onFeedback,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const saleById = useMemo(
    () => new Map(sales.map((sale) => [sale.id, sale])),
    [sales]
  );

  const summary = useMemo(() => summarizeReturns(returns), [returns]);

  const filteredReturns = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return returns.filter((item) => {
      const normalizedStatus = normalizeReturnStatus(item.status);

      if (statusFilter !== 'all' && normalizedStatus !== statusFilter) {
        return false;
      }

      if (!query) {
        return true;
      }

      const sale = saleById.get(item.saleId);
      const haystack = [
        sale?.product?.brand,
        sale?.product?.pn,
        sale?.unit?.sn,
        item.reason,
        item.note,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [returns, saleById, searchTerm, statusFilter]);

  async function handleQuickStatusChange(item, nextStatus) {
    setUpdatingId(item.id);
    const response = await onSaveReturn({
      id: item.id,
      saleId: item.saleId,
      status: nextStatus,
      returnDate: item.returnDate?.slice(0, 10),
      reason: item.reason,
      hadCost: item.hadCost,
      lossValue: item.lossValue,
      note: item.note,
    });
    setUpdatingId(null);

    onFeedback?.({
      type: response.success ? 'success' : 'error',
      message: response.success ? response.message : response.error.message,
    });
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Devoluções"
        description="Acompanhamento de solicitações em análise e devoluções confirmadas, preservando o histórico da venda."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => onOpenReturn(null)}>
            Registrar devolução
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <FadeIn delay={0}>
          <Card className="h-full p-5 sm:p-6 hover:border-line-strong">
            <p className="text-xs font-medium text-fg-muted">Solicitações em aberto</p>
            <p className="tabular mt-3 text-2xl font-semibold text-fg">
              {formatNumber(summary.openRequests)}
            </p>
            <p className="mt-1.5 text-xs text-fg-subtle">
              Ainda não alteram o estoque físico nem anulam a venda
            </p>
          </Card>
        </FadeIn>

        <FadeIn delay={0.04}>
          <Card className="h-full p-5 sm:p-6 hover:border-line-strong">
            <p className="text-xs font-medium text-fg-muted">Devoluções confirmadas</p>
            <p className="tabular mt-3 text-2xl font-semibold text-fg">
              {formatNumber(summary.confirmed)}
            </p>
            <p className="mt-1.5 text-xs text-fg-subtle">
              Unidades marcadas como devolvidas
            </p>
          </Card>
        </FadeIn>

        <FadeIn delay={0.08}>
          <Card className="h-full p-5 sm:p-6 hover:border-line-strong">
            <p className="text-xs font-medium text-fg-muted">Prejuízo acumulado</p>
            <p className="tabular mt-3 text-2xl font-semibold text-danger">
              {formatCurrency(summary.loss)}
            </p>
            <p className="mt-1.5 text-xs text-fg-subtle">
              Soma de devoluções confirmadas com custo
            </p>
          </Card>
        </FadeIn>
      </div>

      <Card className="flex flex-col gap-3.5 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search
            size={15}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-subtle"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Buscar por produto, número de série, motivo ou observação..."
            aria-label="Buscar devoluções"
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

        <SegmentedControl
          label="Filtro de situação da devolução"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'Todas' },
            { value: RETURN_STATUS_REQUESTED, label: 'Solicitadas' },
            { value: RETURN_STATUS_CONFIRMED, label: 'Confirmadas' },
            { value: RETURN_STATUS_CANCELED, label: 'Canceladas' },
          ]}
        />
      </Card>

      {filteredReturns.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={RotateCcw}
            title="Nenhuma devolução encontrada"
            description="Solicitações e devoluções confirmadas aparecem aqui sem remover a venda original."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-elevated/60 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
                  <th className="px-6 py-3.5">Produto devolvido</th>
                  <th className="px-4 py-3.5">Venda relacionada</th>
                  <th className="px-4 py-3.5">Data</th>
                  <th className="px-4 py-3.5">Motivo e observações</th>
                  <th className="px-4 py-3.5 text-right">Prejuízo</th>
                  <th className="px-4 py-3.5">Situação</th>
                  <th className="px-6 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredReturns.map((item) => {
                  const sale = saleById.get(item.saleId);
                  const status = normalizeReturnStatus(item.status);
                  const isRequested = status === RETURN_STATUS_REQUESTED;

                  return (
                    <tr key={item.id} className="transition-colors hover:bg-white/[0.025]">
                      <td className="px-6 py-4">
                        <p className="font-semibold text-fg">
                          {sale?.product
                            ? `${sale.product.brand} ${sale.product.pn}`
                            : 'Produto'}
                        </p>
                        <p className="mt-0.5 text-xs text-fg-subtle">
                          {sale?.unit?.sn ? `SN ${sale.unit.sn}` : 'Sem serial'}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <p className="tabular font-medium text-fg">
                          {sale ? formatCurrency(sale.soldValue) : '—'}
                        </p>
                        <p className="mt-0.5 text-xs text-fg-subtle">
                          {sale ? `Venda em ${formatDate(sale.saleDate)}` : 'Venda preservada'}
                        </p>
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-3.5 text-fg-muted">
                        {formatDate(item.returnDate)}
                      </td>
                      <td className="max-w-xs px-4 py-3.5">
                        <p className="truncate font-medium text-fg">{item.reason}</p>
                        {item.note ? (
                          <p className="mt-0.5 truncate text-xs text-fg-subtle">{item.note}</p>
                        ) : null}
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-3.5 text-right">
                        {item.hadCost ? (
                          <span className="font-semibold text-danger">
                            {formatCurrency(item.lossValue)}
                          </span>
                        ) : (
                          <span className="text-xs text-fg-subtle">Sem custo</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <Badge tone={getReturnStatusTone(status)}>
                          {getReturnStatusLabel(status)}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {isRequested ? (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={CheckCircle2}
                                loading={updatingId === item.id}
                                onClick={() =>
                                  handleQuickStatusChange(item, RETURN_STATUS_CONFIRMED)
                                }
                              >
                                Confirmar
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                icon={XCircle}
                                disabled={updatingId === item.id}
                                aria-label="Cancelar solicitação"
                                title="Encerrar solicitação sem devolução"
                                onClick={() =>
                                  handleQuickStatusChange(item, RETURN_STATUS_CANCELED)
                                }
                              />
                            </>
                          ) : null}
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            icon={Pencil}
                            aria-label="Editar devolução"
                            title="Editar devolução"
                            onClick={() => onOpenReturn(item)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line bg-elevated/35 px-5 py-3 text-xs text-fg-subtle">
            Exibindo {formatNumber(filteredReturns.length)} registro(s) de devolução
          </div>
        </Card>
      )}
    </div>
  );
}
