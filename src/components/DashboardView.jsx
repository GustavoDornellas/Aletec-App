'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  ChevronRight,
  ClipboardList,
  PackagePlus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Store,
  Tags,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { SalesChart } from '@/components/SalesChart';
import { Badge, SegmentedControl } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, EmptyState, PageHeader, Skeleton } from '@/components/ui/Card';
import { AnimatedValue, FadeIn } from '@/components/ui/MotionPrimitives';
import {
  buildRecentMovements,
  buildSalesSeries,
  buildStockByStatus,
  CHART_PERIODS,
  computeDashboardKpis,
  summarizeSalesFinancials,
} from '@/utils/analytics';
import { createSoldBrandBreakdown } from '@/utils/inventory';
import { getReturnStatusLabel, getReturnStatusTone } from '@/utils/produtoConstants';
import { cn } from '@/utils/cn';
import {
  computeVariation,
  formatCurrency,
  formatDate,
  formatNumber,
  formatRelativeTime,
  formatVariation,
} from '@/utils/format';

const BAR_TONES = {
  neutral: 'bg-fg-subtle',
  accent: 'bg-fg',
  info: 'bg-info/80',
  success: 'bg-success/80',
  warning: 'bg-warning/80',
  danger: 'bg-danger/80',
};

function Variation({ value, invert = false, suffix = 'vs. mês anterior' }) {
  if (value === null || value === undefined) {
    return <span className="text-xs text-fg-subtle">Sem base de comparação</span>;
  }

  const isPositive = value >= 0;
  const isGood = invert ? !isPositive : isPositive;
  const Icon = isPositive ? ArrowUpRight : ArrowDownRight;

  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span className={cn('inline-flex items-center gap-0.5 font-medium', isGood ? 'text-success' : 'text-danger')}>
        <Icon size={13} aria-hidden="true" />
        {formatVariation(value)}
      </span>
      <span className="text-fg-subtle">{suffix}</span>
    </span>
  );
}

function KpiCard({ label, icon: Icon, value, complement, footer, delay = 0 }) {
  return (
    <FadeIn delay={delay}>
      <Card className="flex h-full flex-col p-6 hover:border-line-strong">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] font-medium text-fg-muted">{label}</p>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-elevated text-fg-subtle">
            <Icon size={15} aria-hidden="true" />
          </span>
        </div>
        <p className="tabular mt-4 text-[26px] font-semibold leading-tight tracking-tight text-fg">{value}</p>
        <p className="mt-1.5 text-xs text-fg-subtle">{complement}</p>
        <div className="mt-auto pt-5">{footer}</div>
      </Card>
    </FadeIn>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Carregando dashboard">
      <div className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={index} className="space-y-4 p-6">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-3 w-44" />
          </Card>
        ))}
      </div>
      <Card className="space-y-5 p-6">
        <div className="flex justify-between">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-8 w-64" />
        </div>
        <Skeleton className="h-[264px] w-full" />
      </Card>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} className="space-y-3 p-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-5/6" />
            <Skeleton className="h-3 w-2/3" />
          </Card>
        ))}
      </div>
    </div>
  );
}

function MovementIcon({ type }) {
  const map = {
    sale: { icon: Receipt, className: 'text-success bg-success-soft border border-success/20' },
    return: { icon: RotateCcw, className: 'text-danger bg-danger-soft border border-danger/20' },
    unit: { icon: PackagePlus, className: 'text-fg bg-white/[0.06] border border-line' },
  };
  const { icon: Icon, className } = map[type] || map.unit;

  return (
    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', className)}>
      <Icon size={15} aria-hidden="true" />
    </span>
  );
}

export function DashboardView({
  products = [],
  unitsByProduct = {},
  sales = [],
  returns = [],
  orphanSoldCount = 0,
  orphanReturnedCount = 0,
  onSyncLegacySales,
  onFeedback,
  summary,
  mlStatus,
  onNavigate,
}) {
  const [metric, setMetric] = useState('revenue');
  const [period, setPeriod] = useState('30d');
  const [syncingLegacy, setSyncingLegacy] = useState(false);
  const totalOrphanCount = orphanSoldCount + orphanReturnedCount;

  const orphanSummaryText = useMemo(() => {
    const parts = [];
    if (orphanSoldCount > 0) {
      parts.push(`${formatNumber(orphanSoldCount)} venda(s)`);
    }
    if (orphanReturnedCount > 0) {
      parts.push(`${formatNumber(orphanReturnedCount)} devolução(ões)`);
    }
    return parts.join(' e ');
  }, [orphanReturnedCount, orphanSoldCount]);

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

  const kpis = useMemo(() => computeDashboardKpis(summary, sales, returns), [returns, sales, summary]);
  const series = useMemo(() => buildSalesSeries(sales, returns, period), [period, returns, sales]);
  const stockByStatus = useMemo(() => buildStockByStatus(products, unitsByProduct), [products, unitsByProduct]);
  const brands = useMemo(() => createSoldBrandBreakdown(products, sales, returns), [products, returns, sales]);
  const movements = useMemo(
    () => buildRecentMovements(products, unitsByProduct, sales, returns),
    [products, returns, sales, unitsByProduct]
  );
  const allTime = useMemo(() => summarizeSalesFinancials(sales, returns), [returns, sales]);

  const chartData = series.buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    fullLabel: bucket.fullLabel,
    value: metric === 'revenue' ? bucket.revenue : bucket.units,
  }));
  const periodTotal = metric === 'revenue' ? series.totals.revenue : series.totals.units;
  const periodVariation = computeVariation(
    periodTotal,
    metric === 'revenue' ? series.previousTotals.revenue : series.previousTotals.units
  );
  const periodLabel = CHART_PERIODS.find((item) => item.value === period)?.label;
  const totalStockUnits = stockByStatus.reduce((total, item) => total + item.value, 0);
  const maxBrand = brands.breakdown[0]?.value || 0;
  const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        description={<span className="capitalize">{today}</span>}
        actions={
          <>
            <Button icon={Boxes} onClick={() => onNavigate('inventory')}>
              Ver estoque
            </Button>
            <Button variant="primary" icon={Receipt} onClick={() => onNavigate('sales', { openSale: true })}>
              Registrar venda
            </Button>
          </>
        }
      />

      {totalOrphanCount > 0 ? (
        <Card className="flex flex-col gap-4 border-warning/30 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-warning/25 bg-warning-soft text-warning">
              <AlertTriangle size={15} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-fg">
                {orphanSummaryText} no estoque sem registro completo em Vendas / Devoluções
              </p>
              <p className="mt-0.5 text-xs text-fg-muted">
                Sincronize em 1 clique para atualizar o histórico financeiro (com desconto de 13% do Mercado Livre) e os indicadores de devolução.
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
            Sincronizar {orphanSummaryText}
          </Button>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          delay={0}
          label="Estoque disponível"
          icon={Boxes}
          value={`${formatNumber(kpis.stock.available)} un.`}
          complement={`${formatNumber(kpis.stock.inStock)} em estoque · ${formatNumber(kpis.stock.announced)} anunciadas`}
          footer={
            <span className="tabular text-xs text-fg-subtle">
              Valor de tabela: {formatCurrency(kpis.stock.value)}
            </span>
          }
        />
        <KpiCard
          delay={0.04}
          label="Vendas do mês"
          icon={TrendingUp}
          value={formatCurrency(kpis.salesMonth.revenue)}
          complement={`${formatNumber(kpis.salesMonth.count)} unidade(s) vendida(s) · valor bruto`}
          footer={<Variation value={kpis.salesMonth.variation} />}
        />
        <KpiCard
          delay={0.08}
          label="Saldo recebido"
          icon={Wallet}
          value={formatCurrency(kpis.received.value)}
          complement={`${formatCurrency(kpis.received.receivable)} a receber`}
          footer={<Variation value={kpis.received.variation} />}
        />
        <KpiCard
          delay={0.12}
          label="Devoluções"
          icon={RotateCcw}
          value={formatNumber(kpis.returns.confirmed)}
          complement={
            kpis.returns.loss > 0
              ? `Confirmadas no mês · prejuízo ${formatCurrency(kpis.returns.loss)}`
              : 'Confirmadas no mês · sem prejuízo'
          }
          footer={
            kpis.returns.openRequests > 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('returns')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-warning hover:underline"
              >
                <AlertTriangle size={13} aria-hidden="true" />
                {kpis.returns.openRequests} solicitação(ões) em aberto
              </button>
            ) : (
              <Variation value={kpis.returns.variation} invert />
            )
          }
        />
      </div>

      <FadeIn delay={0.14}>
        <Card>
          <div className="flex flex-col gap-4 px-6 pt-6 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="text-sm font-semibold text-fg">
                {metric === 'revenue' ? 'Faturamento' : 'Unidades vendidas'}
              </p>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="tabular text-2xl font-semibold tracking-tight text-fg">
                  <AnimatedValue valueKey={`${metric}-${period}`}>
                    {metric === 'revenue' ? formatCurrency(periodTotal) : `${formatNumber(periodTotal)} un.`}
                  </AnimatedValue>
                </p>
                <Variation value={periodVariation} suffix={`vs. ${periodLabel} anteriores`} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                label="Métrica do gráfico"
                value={metric}
                onChange={setMetric}
                options={[
                  { value: 'revenue', label: 'Faturamento' },
                  { value: 'units', label: 'Unidades' },
                ]}
              />
              <SegmentedControl label="Período do gráfico" value={period} onChange={setPeriod} options={CHART_PERIODS} />
            </div>
          </div>
          <div className="px-4 pb-6 pt-5 sm:px-6">
            {series.totals.units === 0 ? (
              <EmptyState
                icon={TrendingUp}
                title="Nenhuma venda neste período"
                description="O gráfico é preenchido com as vendas registradas. Selecione outro período ou registre uma venda."
                className="h-[264px]"
              />
            ) : (
              <SalesChart
                data={chartData}
                metric={metric}
                ariaLabel={`Gráfico de ${metric === 'revenue' ? 'faturamento' : 'unidades vendidas'} nos últimos ${periodLabel}. Use as setas para navegar.`}
              />
            )}
          </div>
        </Card>
      </FadeIn>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="pb-6">
          <CardHeader
            title="Estoque por status"
            description={`${formatNumber(totalStockUnits)} unidade(s) cadastrada(s)`}
            icon={Boxes}
          />
          <ul className="mt-5 space-y-4 px-6">
            {stockByStatus.map((item) => (
              <li key={item.status}>
                <div className="mb-1.5 flex items-center justify-between text-[13px]">
                  <span className="text-fg-muted">{item.label}</span>
                  <span className="tabular font-medium text-fg">{formatNumber(item.value)}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                  <div
                    className={cn('h-full rounded-full transition-[width] duration-500', BAR_TONES[item.tone])}
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="pb-6">
          <CardHeader
            title="Marcas mais vendidas"
            description={`${formatNumber(brands.totalSold)} venda(s) concluída(s)`}
            icon={Tags}
          />
          {brands.breakdown.length === 0 ? (
            <div className="px-6 pt-5">
              <EmptyState title="Sem vendas registradas" description="O ranking aparece após as primeiras vendas." />
            </div>
          ) : (
            <ol className="mt-5 space-y-4 px-6">
              {brands.breakdown.slice(0, 5).map((brand, index) => (
                <li key={brand.brand}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="tabular w-4 text-xs text-fg-subtle">{index + 1}</span>
                      <span className="truncate text-fg">{brand.brand}</span>
                    </span>
                    <span className="tabular shrink-0 text-fg-muted">
                      {formatNumber(brand.value)} <span className="text-fg-subtle">· {brand.percentage}%</span>
                    </span>
                  </div>
                  <div className="ml-6 h-1.5 overflow-hidden rounded-full bg-elevated">
                    <div
                      className="h-full rounded-full bg-fg/85 transition-[width] duration-500"
                      style={{ width: `${maxBrand > 0 ? (brand.value / maxBrand) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card className="pb-6">
          <CardHeader title="Resumo da operação" description="Totais acumulados" icon={ClipboardList} />
          <dl className="mt-4 divide-y divide-line px-6">
            {[
              ['Modelos cadastrados', formatNumber(summary.totalProducts)],
              ['Unidades cadastradas', formatNumber(summary.totalUnits)],
              ['Vendas concluídas', formatNumber(allTime.count)],
              ['Ticket médio', allTime.count > 0 ? formatCurrency(allTime.gross / allTime.count) : '—'],
              ['Líquido total', formatCurrency(allTime.net)],
              ['A receber', formatCurrency(allTime.receivable)],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between py-2.5 text-[13px]">
                <dt className="text-fg-muted">{label}</dt>
                <dd className="tabular font-medium text-fg">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="pb-6">
          <CardHeader title="Mercado Livre" description="Status da integração" icon={Store} />
          <div className="mt-5 space-y-4 px-6">
            {!mlStatus ? (
              <div className="space-y-2.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-48" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <Badge tone={mlStatus.connected ? 'success' : mlStatus.configured ? 'warning' : 'neutral'}>
                    {mlStatus.connected
                      ? 'Conectada'
                      : mlStatus.configured
                        ? 'Aguardando conexão'
                        : 'Não configurada'}
                  </Badge>
                  {mlStatus.connected && mlStatus.account?.nickname ? (
                    <span className="truncate text-xs text-fg-muted">{mlStatus.account.nickname}</span>
                  ) : null}
                </div>
                {mlStatus.connected ? (
                  <dl className="space-y-2.5 text-[13px]">
                    <div className="flex justify-between">
                      <dt className="text-fg-muted">Anúncios sincronizados</dt>
                      <dd className="tabular font-medium text-fg">{formatNumber(mlStatus.listings?.total)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-fg-muted">Vinculados ao estoque</dt>
                      <dd className="tabular font-medium text-fg">{formatNumber(mlStatus.listings?.linked)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-fg-muted">Última sincronização</dt>
                      <dd className="text-fg">{formatRelativeTime(mlStatus.account?.lastSyncAt)}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-xs leading-relaxed text-fg-subtle">
                    {mlStatus.configured
                      ? 'Conecte a conta do Mercado Livre para identificar anúncios, vendas e devoluções.'
                      : 'Defina as credenciais da aplicação no servidor para habilitar a integração.'}
                  </p>
                )}
                <Button className="w-full" onClick={() => onNavigate('mercadolivre')}>
                  {mlStatus.connected ? 'Abrir integração' : 'Configurar integração'}
                </Button>
              </>
            )}
          </div>
        </Card>

        <Card className="pb-3 lg:col-span-2">
          <CardHeader
            title="Últimas movimentações"
            description="Vendas, devoluções e unidades cadastradas recentemente"
            icon={ClipboardList}
          />
          {movements.length === 0 ? (
            <div className="px-6 pb-4 pt-5">
              <EmptyState title="Nenhuma movimentação" description="Cadastre unidades ou registre vendas." />
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {movements.map((event) => (
                <li
                  key={event.id}
                  className="flex items-center gap-3.5 px-6 py-3.5 transition-colors hover:bg-white/[0.02]"
                >
                  <MovementIcon type={event.type} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-fg">{event.title}</p>
                    <p className="truncate text-xs text-fg-subtle">
                      {event.type === 'sale' ? 'Venda' : event.type === 'return' ? 'Devolução' : 'Entrada no estoque'}
                      {event.detail ? ` · ${event.detail}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    {event.type === 'return' ? (
                      <Badge tone={getReturnStatusTone(event.status)}>{getReturnStatusLabel(event.status)}</Badge>
                    ) : event.value ? (
                      <p className="tabular text-[13px] font-medium text-fg">{formatCurrency(event.value)}</p>
                    ) : null}
                    <p className="tabular mt-0.5 text-[11px] text-fg-subtle">{formatDate(event.date)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="px-6 pb-2 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="inline-flex h-9 items-center gap-1 text-xs font-medium text-fg-muted transition-colors hover:text-fg"
            >
              Ver histórico de vendas
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
