'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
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
  normalizeUnitStatus,
  RETURN_STATUS_CANCELED,
  RETURN_STATUS_CONFIRMED,
  RETURN_STATUS_REQUESTED,
  UNIT_STATUS_RETURNED,
} from '@/utils/produtoConstants';

export function ReturnsView({
  returns = [],
  sales = [],
  unitsByProduct = {},
  orphanReturnedCount = 0,
  onSyncLegacyReturns,
  onOpenReturn,
  onSaveReturn,
  onRemoveReturn,
  onReactivateUnit,
  onFeedback,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [reactivatingUnitId, setReactivatingUnitId] = useState(null);
  const [syncingLegacy, setSyncingLegacy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const unitById = useMemo(() => {
    const map = new Map();
    Object.values(unitsByProduct || {}).forEach((units) => {
      (units || []).forEach((unit) => {
        if (unit?.id) {
          map.set(unit.id, unit);
        }
      });
    });
    return map;
  }, [unitsByProduct]);

  async function handleSyncLegacy() {
    if (!onSyncLegacyReturns) {
      return;
    }

    setSyncingLegacy(true);
    const response = await onSyncLegacyReturns();
    setSyncingLegacy(false);

    onFeedback?.({
      type: response.success ? 'success' : 'error',
      message: response.success ? response.message : response.error?.message,
    });
  }

  async function handleReactivate(unitId) {
    if (!onReactivateUnit || !unitId) {
      return;
    }

    setReactivatingUnitId(unitId);
    const response = await onReactivateUnit(unitId);
    setReactivatingUnitId(null);

    onFeedback?.({
      type: response.success ? 'success' : 'error',
      message: response.success ? response.message : response.error?.message,
    });
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !onRemoveReturn) {
      return;
    }

    setIsDeleting(true);
    const response = await onRemoveReturn(deleteTarget.id);
    setIsDeleting(false);

    if (!response.success) {
      onFeedback?.({ type: 'error', message: response.error?.message });
      return;
    }

    onFeedback?.({ type: 'success', message: response.message });
    setDeleteTarget(null);
  }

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

      {orphanReturnedCount > 0 ? (
        <Card className="flex flex-col gap-4 border-warning/30 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-warning/25 bg-warning-soft text-warning">
              <AlertTriangle size={15} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-fg">
                {formatNumber(orphanReturnedCount)} placa(s) marcada(s) como Devolvida no estoque sem registro em Devoluções
              </p>
              <p className="mt-0.5 text-xs text-fg-muted">
                Sincronize em 1 clique para vincular o histórico comercial e exibir todas as devoluções nesta aba e no Dashboard.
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
            Sincronizar {formatNumber(orphanReturnedCount)} devolução(ões)
          </Button>
        </Card>
      ) : null}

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
                  const isConfirmed = status === RETURN_STATUS_CONFIRMED;
                  const liveUnit = sale?.unitId ? unitById.get(sale.unitId) || sale?.unit : sale?.unit;
                  const canReactivate =
                    isConfirmed &&
                    Boolean(liveUnit?.id) &&
                    normalizeUnitStatus(liveUnit.status) === UNIT_STATUS_RETURNED &&
                    Boolean(onReactivateUnit);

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
                          {canReactivate ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={Boxes}
                              loading={reactivatingUnitId === liveUnit.id}
                              onClick={() => handleReactivate(liveUnit.id)}
                            >
                              Voltar ao estoque
                            </Button>
                          ) : null}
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
                          {onRemoveReturn ? (
                            <Button
                              size="icon-sm"
                              variant="danger-ghost"
                              icon={Trash2}
                              aria-label="Excluir devolução"
                              title="Excluir devolução"
                              onClick={() => setDeleteTarget(item)}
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
            Exibindo {formatNumber(filteredReturns.length)} registro(s) de devolução
          </div>
        </Card>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Excluir registro de devolução?"
        description="Use a exclusão apenas para devoluções lançadas por engano. A venda original voltará a constar como concluída."
        confirmLabel="Excluir devolução"
        isLoading={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
