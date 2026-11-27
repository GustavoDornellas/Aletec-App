'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Link2,
  PowerOff,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Badge, SegmentedControl } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, EmptyState, PageHeader, Skeleton } from '@/components/ui/Card';
import {
  disconnectMercadoLivre,
  linkMercadoLivreListing,
  listMercadoLivreListings,
  reconcileMercadoLivre,
  startMercadoLivreConnection,
  syncMercadoLivreListings,
} from '@/services/mercadoLivreService';
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
} from '@/utils/format';
import {
  normalizeUnitStatus,
  UNIT_STATUS_ANNOUNCED,
  UNIT_STATUS_IN_STOCK,
} from '@/utils/produtoConstants';

const LISTING_STATUS_BADGES = {
  active: { label: 'Ativo', tone: 'success' },
  paused: { label: 'Pausado', tone: 'warning' },
  closed: { label: 'Encerrado', tone: 'neutral' },
};

function CopyField({ label, value }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!value) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      <p className="field-label">{label}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 truncate rounded-[10px] border border-line bg-elevated px-3 py-2 text-xs text-fg-muted">
          {value}
        </code>
        <Button
          size="sm"
          variant="secondary"
          icon={copied ? Check : Copy}
          onClick={handleCopy}
        >
          {copied ? 'Copiado' : 'Copiar'}
        </Button>
      </div>
    </div>
  );
}

export function MercadoLivreView({
  products = [],
  unitsByProduct = {},
  status,
  onRefreshStatus,
  onReloadData,
  onFeedback,
}) {
  const [listings, setListings] = useState([]);
  const [loadingListings, setLoadingListings] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [linkingId, setLinkingId] = useState(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [filterMode, setFilterMode] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://aletec-nine.vercel.app';
  const callbackUrl = `${origin}/api/mercadolivre/oauth/callback`;
  const webhookUrl = `${origin}/api/mercadolivre/webhook`;

  const loadListings = useCallback(async () => {
    setLoadingListings(true);
    const response = await listMercadoLivreListings();
    setLoadingListings(false);

    if (response.success) {
      setListings(response.data);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const connectedFlag = params.get('ml');
    const errorMsg = params.get('ml_error');

    if (connectedFlag === 'connected') {
      onFeedback?.({
        type: 'success',
        message: 'Conta do Mercado Livre conectada com sucesso.',
      });
      void onRefreshStatus?.();
    } else if (errorMsg) {
      onFeedback?.({ type: 'error', message: errorMsg });
    }
  }, [onFeedback, onRefreshStatus]);

  useEffect(() => {
    if (!status?.connected) {
      return undefined;
    }

    let isActive = true;

    listMercadoLivreListings().then((response) => {
      if (!isActive) {
        return;
      }

      if (response.success) {
        setListings(response.data);
      }
    });

    return () => {
      isActive = false;
    };
  }, [status?.connected]);

  // Opcoes de vinculo: permite vincular a uma unidade especifica (1:1) ou a um modelo (PN).
  const linkOptions = useMemo(() => {
    const modelOptions = products.map((product) => ({
      value: `product:${product.id}`,
      label: `Modelo: ${product.brand} ${product.pn} (baixa automática)`,
      productId: product.id,
      unitId: null,
    }));

    const unitOptions = products.flatMap((product) =>
      (unitsByProduct[product.id] || [])
        .filter((unit) =>
          [UNIT_STATUS_IN_STOCK, UNIT_STATUS_ANNOUNCED].includes(normalizeUnitStatus(unit.status))
        )
        .map((unit) => ({
          value: `unit:${unit.id}`,
          label: `Unidade: ${product.brand} ${product.pn} — SN ${unit.sn}${
            unit.box ? ` (${unit.box})` : ''
          }`,
          productId: product.id,
          unitId: unit.id,
        }))
    );

    return { modelOptions, unitOptions };
  }, [products, unitsByProduct]);

  const unitById = useMemo(() => {
    const map = new Map();
    Object.values(unitsByProduct).forEach((list) => {
      list.forEach((unit) => map.set(unit.id, unit));
    });
    return map;
  }, [unitsByProduct]);

  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  );

  const filteredListings = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return listings.filter((listing) => {
      const isLinked = Boolean(listing.unitId || listing.productId);

      if (filterMode === 'linked' && !isLinked) {
        return false;
      }

      if (filterMode === 'unlinked' && isLinked) {
        return false;
      }

      if (filterMode === 'active' && listing.status !== 'active') {
        return false;
      }

      if (!query) {
        return true;
      }

      return [listing.mlItemId, listing.title, listing.sellerCustomField]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [filterMode, listings, searchTerm]);

  async function handleConnect() {
    setConnecting(true);
    const response = await startMercadoLivreConnection();
    setConnecting(false);

    if (!response.success || !response.data?.authorizeUrl) {
      onFeedback?.({
        type: 'error',
        message: response.error?.message || 'Não foi possível iniciar a conexão.',
      });
      return;
    }

    window.location.assign(response.data.authorizeUrl);
  }

  async function handleSyncListings() {
    setSyncing(true);
    const response = await syncMercadoLivreListings();
    setSyncing(false);

    if (!response.success) {
      onFeedback?.({ type: 'error', message: response.error.message });
      return;
    }

    onFeedback?.({ type: 'success', message: response.message });
    await Promise.all([loadListings(), onRefreshStatus?.(), onReloadData?.()]);
  }

  async function handleReconcile() {
    setReconciling(true);
    const response = await reconcileMercadoLivre(30);
    setReconciling(false);

    if (!response.success) {
      onFeedback?.({ type: 'error', message: response.error.message });
      return;
    }

    onFeedback?.({ type: 'success', message: response.message });
    await Promise.all([loadListings(), onRefreshStatus?.(), onReloadData?.()]);
  }

  async function handleChangeLink(listing, selectedValue) {
    setLinkingId(listing.id);
    let payload = { productId: null, unitId: null };

    if (selectedValue.startsWith('unit:')) {
      const unitId = selectedValue.slice(5);
      const unit = unitById.get(unitId);
      payload = { unitId, productId: unit?.productId || null };
    } else if (selectedValue.startsWith('product:')) {
      payload = { productId: selectedValue.slice(8), unitId: null };
    }

    const response = await linkMercadoLivreListing(listing.id, payload);
    setLinkingId(null);

    if (!response.success) {
      onFeedback?.({ type: 'error', message: response.error.message });
      return;
    }

    setListings((current) =>
      current.map((item) => (item.id === listing.id ? response.data : item))
    );
    onFeedback?.({ type: 'success', message: response.message });
    await Promise.all([onRefreshStatus?.(), onReloadData?.()]);
  }

  async function handleConfirmDisconnect() {
    setDisconnecting(true);
    const response = await disconnectMercadoLivre();
    setDisconnecting(false);
    setConfirmDisconnect(false);

    if (!response.success) {
      onFeedback?.({ type: 'error', message: response.error.message });
      return;
    }

    onFeedback?.({ type: 'success', message: response.message });
    await onRefreshStatus?.();
  }

  const isConnected = Boolean(status?.connected);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mercado Livre"
        description="Autenticação OAuth oficial, vínculo de anúncios com unidades e sincronização verificada de vendas e devoluções."
        actions={
          isConnected ? (
            <>
              <Button
                icon={RefreshCw}
                loading={syncing}
                onClick={handleSyncListings}
              >
                Sincronizar anúncios
              </Button>
              <Button
                variant="primary"
                icon={ShieldCheck}
                loading={reconciling}
                onClick={handleReconcile}
              >
                Reconciliar vendas e devoluções
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              icon={Store}
              loading={connecting}
              disabled={!status?.configured || status?.migrationPending}
              onClick={handleConnect}
            >
              Conectar conta do Mercado Livre
            </Button>
          )
        }
      />

      {!status ? (
        <Card className="space-y-3 p-5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-80" />
        </Card>
      ) : null}

      {status && (!status.configured || status.migrationPending) ? (
        <Card className="border-warning/35 p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
              <AlertTriangle size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-fg">
                  Configuração necessária antes de conectar
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                  Por segurança, as chaves da API oficial do Mercado Livre permanecem exclusivamente
                  no servidor (nunca expostas no navegador).
                </p>
              </div>

              {status.migrationPending ? (
                <p className="rounded-lg border border-line bg-elevated px-3 py-2 text-xs text-fg">
                  1. Aplique a migration{' '}
                  <code className="text-[#9cc0fb]">
                    supabase/migrations/20261126203000_mercadolivre_integration.sql
                  </code>{' '}
                  no SQL Editor do Supabase.
                </p>
              ) : null}

              {status.missingVars?.length > 0 ? (
                <div className="rounded-lg border border-line bg-elevated px-3 py-2.5 text-xs text-fg">
                  <p className="font-semibold">
                    Variáveis ausentes no servidor (.env.local / Vercel):
                  </p>
                  <p className="mt-1 font-mono text-[#9cc0fb]">
                    {status.missingVars.join(', ')}
                  </p>
                </div>
              ) : null}

              <div className="grid gap-3 pt-1 md:grid-cols-2">
                <CopyField label="Redirect URI para cadastrar no DevCenter" value={callbackUrl} />
                <CopyField
                  label="URL de Notificações (Webhook: orders_v2, items, claims)"
                  value={webhookUrl}
                />
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {status && status.configured && !status.migrationPending ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-fg-muted">Conta conectada</p>
              <Badge tone={isConnected ? 'success' : 'neutral'}>
                {isConnected ? 'Ativa' : 'Desconectada'}
              </Badge>
            </div>
            <p className="mt-2 text-lg font-semibold text-fg">
              {isConnected
                ? status.account?.nickname || `ID ${status.account?.mlUserId}`
                : 'Nenhuma conta vinculada'}
            </p>
            <p className="mt-1 text-xs text-fg-subtle">
              {isConnected
                ? `Última sincronização: ${formatRelativeTime(status.account?.lastSyncAt)}`
                : 'Autorize via OAuth 2.0 oficial para sincronizar.'}
            </p>
            {isConnected ? (
              <div className="mt-4">
                <Button
                  size="sm"
                  variant="danger-ghost"
                  icon={PowerOff}
                  onClick={() => setConfirmDisconnect(true)}
                >
                  Desconectar conta
                </Button>
              </div>
            ) : null}
          </Card>

          <Card className="p-5">
            <p className="text-xs font-medium text-fg-muted">Anúncios sincronizados</p>
            <p className="tabular mt-2 text-2xl font-semibold text-fg">
              {formatNumber(status.listings?.total || 0)}
            </p>
            <p className="mt-1 text-xs text-fg-subtle">
              {formatNumber(status.listings?.active || 0)} ativo(s) ·{' '}
              {formatNumber(status.listings?.linked || 0)} vinculado(s) ao estoque
            </p>
          </Card>

          <Card className="space-y-3 p-5">
            <CopyField label="Endpoint de Webhook ativo" value={webhookUrl} />
            <p className="text-[11px] text-fg-subtle">
              Tópicos recomendados: <code>orders_v2</code>, <code>items</code> e <code>claims</code>.
            </p>
          </Card>
        </div>
      ) : null}

      {isConnected ? (
        <>
          <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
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
                placeholder="Buscar anúncio por código MLB, título ou SKU..."
                aria-label="Buscar anúncios"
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
              label="Filtro de anúncios"
              value={filterMode}
              onChange={setFilterMode}
              options={[
                { value: 'all', label: 'Todos' },
                { value: 'unlinked', label: 'Sem vínculo' },
                { value: 'linked', label: 'Vinculados' },
                { value: 'active', label: 'Ativos' },
              ]}
            />
          </Card>

          <Card className="overflow-hidden">
            <CardHeader
              title="Anúncios publicados"
              description="Vincule cada anúncio a uma unidade física específica (SN) ou a um modelo (PN)"
              icon={Link2}
              className="pb-4"
            />
            {loadingListings ? (
              <div className="space-y-2 border-t border-line p-5">
                {Array.from({ length: 4 }, (_, index) => (
                  <Skeleton key={index} className="h-12 w-full" />
                ))}
              </div>
            ) : filteredListings.length === 0 ? (
              <div className="border-t border-line p-6">
                <EmptyState
                  icon={Store}
                  title="Nenhum anúncio listado"
                  description="Clique em Sincronizar anúncios para importar seus anúncios publicados no Mercado Livre."
                  action={
                    <Button variant="primary" icon={RefreshCw} loading={syncing} onClick={handleSyncListings}>
                      Sincronizar anúncios
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto border-t border-line">
                <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-elevated/55 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                      <th className="px-5 py-3">Anúncio no Mercado Livre</th>
                      <th className="px-4 py-3 text-right">Preço</th>
                      <th className="px-4 py-3 text-center">Disponível</th>
                      <th className="px-4 py-3">Status ML</th>
                      <th className="px-5 py-3">Vínculo no estoque Aletec</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredListings.map((listing) => {
                      const statusMeta = LISTING_STATUS_BADGES[listing.status] || {
                        label: listing.status,
                        tone: 'neutral',
                      };
                      const currentValue = listing.unitId
                        ? `unit:${listing.unitId}`
                        : listing.productId
                          ? `product:${listing.productId}`
                          : '';
                      const linkedUnit = listing.unitId ? unitById.get(listing.unitId) : null;
                      const linkedProduct = listing.productId
                        ? productById.get(listing.productId)
                        : null;

                      return (
                        <tr key={listing.id} className="hover:bg-elevated/35">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              {listing.thumbnail ? (
                                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-line bg-elevated">
                                  <Image
                                    src={listing.thumbnail}
                                    alt={listing.title}
                                    fill
                                    className="object-cover"
                                    unoptimized
                                  />
                                </div>
                              ) : null}
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate font-semibold text-fg">
                                    {listing.title}
                                  </span>
                                  {listing.permalink ? (
                                    <a
                                      href={listing.permalink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`Abrir anúncio ${listing.mlItemId} no Mercado Livre`}
                                      className="text-fg-subtle hover:text-fg"
                                    >
                                      <ExternalLink size={13} aria-hidden="true" />
                                    </a>
                                  ) : null}
                                </div>
                                <p className="mt-0.5 text-xs text-fg-subtle">
                                  {listing.mlItemId}
                                  {listing.sellerCustomField
                                    ? ` · SKU: ${listing.sellerCustomField}`
                                    : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="tabular whitespace-nowrap px-4 py-3.5 text-right font-semibold text-fg">
                            {formatCurrency(listing.price)}
                          </td>
                          <td className="tabular whitespace-nowrap px-4 py-3.5 text-center text-fg-muted">
                            {formatNumber(listing.availableQuantity)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                          </td>
                          <td className="px-5 py-3.5">
                            <select
                              value={currentValue}
                              disabled={linkingId === listing.id}
                              onChange={(event) =>
                                handleChangeLink(listing, event.target.value)
                              }
                              aria-label={`Vincular anúncio ${listing.mlItemId}`}
                              className="field max-w-sm text-xs"
                            >
                              <option value="">Sem vínculo com o estoque</option>
                              {linkedUnit &&
                              !linkOptions.unitOptions.some(
                                (option) => option.unitId === linkedUnit.id
                              ) ? (
                                <option value={`unit:${linkedUnit.id}`}>
                                  Unidade atual: {linkedProduct?.brand || ''}{' '}
                                  {linkedProduct?.pn || ''} — SN {linkedUnit.sn}
                                </option>
                              ) : null}
                              <optgroup label="Unidades físicas específicas (1 anúncio = 1 placa)">
                                {linkOptions.unitOptions.map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label="Modelos (baixa automática de unidade disponível)">
                                {linkOptions.modelOptions.map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {status.events?.length > 0 ? (
            <Card className="overflow-hidden">
              <CardHeader
                title="Últimas notificações verificadas"
                description="Processamento idempotente de eventos recebidos do Mercado Livre"
                icon={ShieldCheck}
                className="pb-4"
              />
              <ul className="divide-y divide-line border-t border-line text-xs">
                {status.events.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-fg">
                        <span className="font-mono text-[#9cc0fb]">{event.topic}</span> ·{' '}
                        <span className="font-mono text-fg-muted">{event.resource}</span>
                      </p>
                      <p className="mt-0.5 text-fg-subtle">
                        {event.errorMessage || event.summary || 'Verificado'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge
                        tone={
                          event.status === 'processed'
                            ? 'success'
                            : event.status === 'error'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {event.status}
                      </Badge>
                      <span className="tabular text-fg-subtle">
                        {formatDateTime(event.receivedAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </>
      ) : null}

      <ConfirmDialog
        isOpen={confirmDisconnect}
        title="Desconectar Mercado Livre?"
        description="Os tokens OAuth serão removidos do servidor. O histórico de vendas, devoluções e anúncios já registrados no banco será preservado."
        confirmLabel="Desconectar"
        isLoading={disconnecting}
        onCancel={() => setConfirmDisconnect(false)}
        onConfirm={handleConfirmDisconnect}
      />
    </div>
  );
}
