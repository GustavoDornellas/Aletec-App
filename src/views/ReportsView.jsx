'use client';

import { useMemo, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, Layers, Tags } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, EmptyState, PageHeader } from '@/components/ui/Card';
import { FadeIn } from '@/components/ui/MotionPrimitives';
import {
  buildMonthlyReport,
  buildPerformanceBy,
  buildReturnBySaleId,
  isDateInRange,
  PERIOD_PRESETS,
  resolvePeriodRange,
  summarizeReturns,
  summarizeSalesFinancials,
} from '@/utils/analytics';
import {
  buildInventoryCsv,
  buildReturnsCsv,
  buildSalesCsv,
  downloadCsv,
} from '@/utils/csv';
import { formatCurrency, formatNumber, todayKey } from '@/utils/format';

export function ReportsView({
  products = [],
  unitsByProduct = {},
  sales = [],
  returns = [],
  onFeedback,
}) {
  const [periodPreset, setPeriodPreset] = useState('year');
  const [customRange, setCustomRange] = useState({ from: '', to: '' });

  const activeRange = useMemo(
    () => resolvePeriodRange(periodPreset, customRange),
    [customRange, periodPreset]
  );

  const salesSummary = useMemo(
    () => summarizeSalesFinancials(sales, returns, activeRange),
    [activeRange, returns, sales]
  );
  const returnsSummary = useMemo(
    () => summarizeReturns(returns, activeRange),
    [activeRange, returns]
  );
  const monthlyRows = useMemo(
    () => buildMonthlyReport(sales, returns, 12),
    [returns, sales]
  );
  const byBrand = useMemo(
    () => buildPerformanceBy(sales, returns, 'brand', activeRange),
    [activeRange, returns, sales]
  );
  const byCategory = useMemo(
    () => buildPerformanceBy(sales, returns, 'category', activeRange),
    [activeRange, returns, sales]
  );

  const netResult = salesSummary.net - returnsSummary.loss;

  function handleExportStock() {
    downloadCsv(buildInventoryCsv(products, unitsByProduct), `relatorio-estoque-${todayKey()}.csv`);
    onFeedback?.({ type: 'success', message: 'Relatório de estoque exportado.' });
  }

  function handleExportSales() {
    const returnMap = buildReturnBySaleId(returns);
    const filteredSales = sales.filter((sale) => isDateInRange(sale.saleDate, activeRange));
    downloadCsv(buildSalesCsv(filteredSales, returnMap), `relatorio-vendas-${todayKey()}.csv`);
    onFeedback?.({ type: 'success', message: 'Relatório de vendas exportado.' });
  }

  function handleExportReturns() {
    const saleMap = new Map(sales.map((sale) => [sale.id, sale]));
    const filteredReturns = returns.filter((item) => isDateInRange(item.returnDate, activeRange));
    downloadCsv(buildReturnsCsv(filteredReturns, saleMap), `relatorio-devolucoes-${todayKey()}.csv`);
    onFeedback?.({ type: 'success', message: 'Relatório de devoluções exportado.' });
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Relatórios"
        description="Consolidação financeira por período, resultado líquido e exportação de dados em CSV."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={periodPreset}
              onChange={(event) => setPeriodPreset(event.target.value)}
              aria-label="Período do relatório"
              className="field w-auto min-w-[180px]"
            >
              {PERIOD_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {periodPreset === 'custom' ? (
        <Card className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 md:max-w-md">
            <div>
              <label htmlFor="report-from" className="field-label">
                Data inicial
              </label>
              <input
                id="report-from"
                type="date"
                value={customRange.from}
                onChange={(event) =>
                  setCustomRange((current) => ({ ...current, from: event.target.value }))
                }
                className="field"
              />
            </div>
            <div>
              <label htmlFor="report-to" className="field-label">
                Data final
              </label>
              <input
                id="report-to"
                type="date"
                value={customRange.to}
                onChange={(event) =>
                  setCustomRange((current) => ({ ...current, to: event.target.value }))
                }
                className="field"
              />
            </div>
          </div>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        <FadeIn delay={0}>
          <Card className="h-full p-5 sm:p-6 hover:border-line-strong">
            <p className="text-xs font-medium text-fg-muted">Faturamento bruto</p>
            <p className="tabular mt-3 text-2xl font-semibold text-fg">
              {formatCurrency(salesSummary.gross)}
            </p>
            <p className="tabular mt-1.5 text-xs text-fg-subtle">
              {formatNumber(salesSummary.count)} venda(s) concluída(s)
            </p>
          </Card>
        </FadeIn>

        <FadeIn delay={0.03}>
          <Card className="h-full p-5 sm:p-6 hover:border-line-strong">
            <p className="text-xs font-medium text-fg-muted">Valor líquido de vendas</p>
            <p className="tabular mt-3 text-2xl font-semibold text-fg">
              {formatCurrency(salesSummary.net)}
            </p>
            <p className="tabular mt-1.5 text-xs text-fg-subtle">
              {formatCurrency(salesSummary.received)} já recebido(s)
            </p>
          </Card>
        </FadeIn>

        <FadeIn delay={0.06}>
          <Card className="h-full p-5 sm:p-6 hover:border-line-strong">
            <p className="text-xs font-medium text-fg-muted">Prejuízo com devoluções</p>
            <p className="tabular mt-3 text-2xl font-semibold text-danger">
              {formatCurrency(returnsSummary.loss)}
            </p>
            <p className="tabular mt-1.5 text-xs text-fg-subtle">
              {formatNumber(returnsSummary.confirmed)} devolução(ões) confirmada(s)
            </p>
          </Card>
        </FadeIn>

        <FadeIn delay={0.09}>
          <Card className="h-full p-5 sm:p-6 hover:border-line-strong">
            <p className="text-xs font-medium text-fg-muted">Resultado líquido</p>
            <p
              className={`tabular mt-3 text-2xl font-semibold ${
                netResult >= 0 ? 'text-success' : 'text-danger'
              }`}
            >
              {formatCurrency(netResult)}
            </p>
            <p className="mt-1.5 text-xs text-fg-subtle">Líquido menos prejuízos</p>
          </Card>
        </FadeIn>
      </div>

      <Card className="p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-elevated text-fg-muted">
              <FileSpreadsheet size={17} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-fg">Exportação de arquivos CSV</h2>
              <p className="mt-0.5 text-xs text-fg-subtle">
                Arquivos compatíveis com Excel e Google Planilhas respeitando o período selecionado.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button icon={Download} onClick={handleExportStock}>
              Estoque (.csv)
            </Button>
            <Button icon={Download} onClick={handleExportSales}>
              Vendas (.csv)
            </Button>
            <Button icon={Download} onClick={handleExportReturns}>
              Devoluções (.csv)
            </Button>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title="Fechamento mensal (últimos 12 meses)"
          description="Histórico consolidado por competência de venda"
          icon={BarChart3}
          className="pb-4"
        />
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-elevated/55 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                <th className="px-5 py-3">Mês</th>
                <th className="px-4 py-3 text-right">Unidades</th>
                <th className="px-4 py-3 text-right">Bruto</th>
                <th className="px-4 py-3 text-right">Líquido</th>
                <th className="px-4 py-3 text-right">Recebido</th>
                <th className="px-4 py-3 text-right">Devoluções</th>
                <th className="px-4 py-3 text-right">Prejuízo</th>
                <th className="px-5 py-3 text-right">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {monthlyRows.map((row) => (
                <tr key={row.key} className="hover:bg-elevated/35">
                  <td className="px-5 py-3 font-medium capitalize text-fg">{row.label}</td>
                  <td className="tabular px-4 py-3 text-right text-fg-muted">
                    {formatNumber(row.count)}
                  </td>
                  <td className="tabular px-4 py-3 text-right text-fg">
                    {formatCurrency(row.gross)}
                  </td>
                  <td className="tabular px-4 py-3 text-right text-fg">
                    {formatCurrency(row.net)}
                  </td>
                  <td className="tabular px-4 py-3 text-right text-fg-muted">
                    {formatCurrency(row.received)}
                  </td>
                  <td className="tabular px-4 py-3 text-right text-fg-muted">
                    {formatNumber(row.returnsConfirmed)}
                  </td>
                  <td className="tabular px-4 py-3 text-right text-fg-muted">
                    {row.loss > 0 ? formatCurrency(row.loss) : '—'}
                  </td>
                  <td
                    className={`tabular px-5 py-3 text-right font-semibold ${
                      row.result > 0
                        ? 'text-success'
                        : row.result < 0
                          ? 'text-danger'
                          : 'text-fg-muted'
                    }`}
                  >
                    {formatCurrency(row.result)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader
            title="Vendas por marca"
            description="No período selecionado"
            icon={Tags}
            className="pb-4"
          />
          {byBrand.length === 0 ? (
            <div className="px-5 pb-5">
              <EmptyState
                title="Sem vendas no período"
                description="Selecione outro intervalo para visualizar o giro por marca."
              />
            </div>
          ) : (
            <div className="border-t border-line">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-elevated/55 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                    <th className="px-5 py-2.5">Marca</th>
                    <th className="px-4 py-2.5 text-right">Qtd.</th>
                    <th className="px-4 py-2.5 text-right">Bruto</th>
                    <th className="px-5 py-2.5 text-right">Líquido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {byBrand.map((item) => (
                    <tr key={item.key}>
                      <td className="px-5 py-2.5 font-medium text-fg">{item.key}</td>
                      <td className="tabular px-4 py-2.5 text-right text-fg-muted">
                        {formatNumber(item.count)}
                      </td>
                      <td className="tabular px-4 py-2.5 text-right text-fg">
                        {formatCurrency(item.gross)}
                      </td>
                      <td className="tabular px-5 py-2.5 text-right font-semibold text-fg">
                        {formatCurrency(item.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            title="Vendas por categoria"
            description="No período selecionado"
            icon={Layers}
            className="pb-4"
          />
          {byCategory.length === 0 ? (
            <div className="px-5 pb-5">
              <EmptyState
                title="Sem vendas no período"
                description="Selecione outro intervalo para visualizar o giro por categoria."
              />
            </div>
          ) : (
            <div className="border-t border-line">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-elevated/55 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                    <th className="px-5 py-2.5">Categoria</th>
                    <th className="px-4 py-2.5 text-right">Qtd.</th>
                    <th className="px-4 py-2.5 text-right">Bruto</th>
                    <th className="px-5 py-2.5 text-right">Líquido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {byCategory.map((item) => (
                    <tr key={item.key}>
                      <td className="px-5 py-2.5 font-medium text-fg">{item.key}</td>
                      <td className="tabular px-4 py-2.5 text-right text-fg-muted">
                        {formatNumber(item.count)}
                      </td>
                      <td className="tabular px-4 py-2.5 text-right text-fg">
                        {formatCurrency(item.gross)}
                      </td>
                      <td className="tabular px-5 py-2.5 text-right font-semibold text-fg">
                        {formatCurrency(item.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
