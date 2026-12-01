'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { DashboardSkeleton, DashboardView } from '@/components/DashboardView';
import { FeedbackAlert } from '@/components/FeedbackAlert';
import { FloatingNavbar, NAV_ITEMS } from '@/components/FloatingNavbar';
import { LoginForm } from '@/components/LoginForm';
import { ReturnModal } from '@/components/ReturnModal';
import { SaleModal } from '@/components/SaleModal';
import { Skeleton } from '@/components/ui/Card';
import { useProdutos } from '@/hooks/useProdutos';
import { getMercadoLivreStatus } from '@/services/mercadoLivreService';
import { buildNotifications, buildReturnBySaleId, getSellableUnits, isReturnConfirmed } from '@/utils/analytics';
import { cn } from '@/utils/cn';
import { normalizeUnitStatus, UNIT_STATUS_RETURNED } from '@/utils/produtoConstants';
import { InventoryView } from '@/views/InventoryView';
import { MercadoLivreView } from '@/views/MercadoLivreView';
import { ReportsView } from '@/views/ReportsView';
import { ReturnsView } from '@/views/ReturnsView';
import { SalesView } from '@/views/SalesView';

const VIEW_IDS = NAV_ITEMS.map((item) => item.id);

function readInitialView() {
  if (typeof window === 'undefined') {
    return 'dashboard';
  }

  const view = new URLSearchParams(window.location.search).get('view');
  return VIEW_IDS.includes(view) ? view : 'dashboard';
}

function Toast({ feedback, onDismiss }) {
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[300] flex justify-center sm:inset-x-auto sm:right-4 sm:bottom-4">
      <AnimatePresence>
        {feedback ? (
          <motion.div
            key={feedback.id}
            role={feedback.type === 'error' ? 'alert' : 'status'}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className={cn(
              'pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border bg-card px-4 py-3 text-sm',
              feedback.type === 'error' ? 'border-danger/35' : 'border-success/25'
            )}
          >
            {feedback.type === 'error' ? (
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
            ) : (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
            )}
            <p className="flex-1 text-fg">{feedback.message}</p>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fechar aviso"
              className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-subtle hover:bg-elevated hover:text-fg"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function ViewSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-80" />
      </div>
      <Skeleton className="h-14 w-full rounded-2xl" />
      <div className="space-y-2 rounded-2xl border border-line bg-card p-5">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

export function HomePageContent() {
  const { loading: authLoading, user, logout } = useAuth();
  const [activeView, setActiveView] = useState(readInitialView);
  const [feedback, setFeedback] = useState(null);
  const [mlStatus, setMlStatus] = useState(null);
  const [saleModal, setSaleModal] = useState({ isOpen: false, sale: null, unitId: '' });
  const [returnModal, setReturnModal] = useState({ isOpen: false, returnRecord: null, saleId: '' });
  const inventory = useProdutos();
  const lastUpdatedAt = inventory.lastLoadedAt;

  useEffect(() => {
    if (!feedback) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => setFeedback(null), feedback.type === 'error' ? 7000 : 4000);
    return () => window.clearTimeout(timeoutId);
  }, [feedback]);

  const showFeedback = useCallback((nextFeedback) => {
    setFeedback(nextFeedback ? { ...nextFeedback, id: Date.now() } : null);
  }, []);

  const refreshMlStatus = useCallback(async () => {
    const response = await getMercadoLivreStatus();
    setMlStatus(
      response.success
        ? response.data
        : { connected: false, configured: false, unavailable: true, error: response.error?.message }
    );
    return response;
  }, []);

  useEffect(() => {
    if (!user) {
      return undefined;
    }

    let isActive = true;

    getMercadoLivreStatus().then((response) => {
      if (!isActive) {
        return;
      }

      setMlStatus(
        response.success
          ? response.data
          : { connected: false, configured: false, unavailable: true, error: response.error?.message }
      );
    });

    return () => {
      isActive = false;
    };
  }, [user]);

  const navigate = useCallback((viewId, options = {}) => {
    if (!VIEW_IDS.includes(viewId)) {
      return;
    }

    setActiveView(viewId);
    const url = new URL(window.location.href);
    url.searchParams.set('view', viewId);
    url.searchParams.delete('ml');
    url.searchParams.delete('ml_error');
    window.history.replaceState(null, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (options.openSale) {
      setSaleModal({ isOpen: true, sale: null, unitId: options.unitId || '' });
    }
  }, []);

  const notifications = useMemo(
    () =>
      buildNotifications(
        inventory.sales,
        inventory.returns,
        inventory.orphanSoldUnits.length,
        inventory.orphanReturnedUnits.length
      ),
    [
      inventory.orphanReturnedUnits.length,
      inventory.orphanSoldUnits.length,
      inventory.returns,
      inventory.sales,
    ]
  );

  const sellableUnits = useMemo(() => {
    const options = getSellableUnits(
      inventory.products,
      inventory.unitsByProduct,
      inventory.sales,
      inventory.returns
    );
    return options.sort((first, second) =>
      `${first.product.brand} ${first.product.pn}`.localeCompare(`${second.product.brand} ${second.product.pn}`, 'pt-BR')
    );
  }, [inventory.products, inventory.returns, inventory.sales, inventory.unitsByProduct]);

  const returnSaleOptions = useMemo(() => {
    const salesWithReturn = new Set(inventory.returns.map((item) => item.saleId));
    const registeredOptions = inventory.sales.filter(
      (sale) =>
        !salesWithReturn.has(sale.id) ||
        sale.id === returnModal.returnRecord?.saleId ||
        sale.id === returnModal.saleId
    );

    const orphanSoldOptions = inventory.orphanSoldUnits.map(({ unit, product }) => ({
      id: `orphan:${unit.id}`,
      unitId: unit.id,
      isOrphanSold: true,
      orphanUnit: unit,
      orphanGrossValue: product.price || 0,
      soldValue: product.price || 0,
      saleDate: String(unit.updatedAt || unit.createdAt || '').slice(0, 10),
      unit,
      product,
    }));

    const orphanReturnedOptions = inventory.orphanReturnedUnits
      .filter(({ unit }) => !inventory.sales.some((sale) => sale.unitId === unit.id))
      .map(({ unit, product }) => ({
        id: `orphan:${unit.id}`,
        unitId: unit.id,
        isOrphanReturned: true,
        orphanUnit: unit,
        orphanGrossValue: product.price || 0,
        soldValue: product.price || 0,
        saleDate: String(unit.updatedAt || unit.createdAt || '').slice(0, 10),
        unit,
        product,
      }));

    return [...registeredOptions, ...orphanSoldOptions, ...orphanReturnedOptions];
  }, [
    inventory.orphanReturnedUnits,
    inventory.orphanSoldUnits,
    inventory.returns,
    inventory.sales,
    returnModal.returnRecord,
    returnModal.saleId,
  ]);

  const modalActions = {
    openSale: (sale = null, unitId = '') => setSaleModal({ isOpen: true, sale, unitId }),
    openReturn: (returnRecord = null, saleId = '') => setReturnModal({ isOpen: true, returnRecord, saleId }),
  };

  function handleReturnFromUnit(unit) {
    const returnBySaleId = buildReturnBySaleId(inventory.returns);

    if (normalizeUnitStatus(unit.status) === UNIT_STATUS_RETURNED) {
      const latestSale = inventory.sales.find((sale) => sale.unitId === unit.id);

      if (latestSale) {
        const existingReturn = returnBySaleId.get(latestSale.id) || null;
        modalActions.openReturn(existingReturn, latestSale.id);
        return;
      }

      modalActions.openReturn(null, `orphan:${unit.id}`);
      return;
    }

    const activeSale = inventory.sales.find(
      (sale) => sale.unitId === unit.id && !isReturnConfirmed(returnBySaleId.get(sale.id))
    );

    if (activeSale) {
      const existingReturn = returnBySaleId.get(activeSale.id) || null;
      modalActions.openReturn(existingReturn, activeSale.id);
      return;
    }

    modalActions.openReturn(null, `orphan:${unit.id}`);
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <Image
          src="/logo-aletec.webp"
          alt="Aletec"
          width={486}
          height={102}
          priority
          unoptimized
          className="h-7 w-auto object-contain"
        />
        <p className="text-sm text-fg-subtle">Carregando sistema...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginForm />;
  }

  const commonProps = {
    products: inventory.products,
    unitsByProduct: inventory.unitsByProduct,
    sales: inventory.sales,
    returns: inventory.returns,
    onFeedback: showFeedback,
  };

  function renderView() {
    if (inventory.loading) {
      return activeView === 'dashboard' ? <DashboardSkeleton /> : <ViewSkeleton />;
    }

    switch (activeView) {
      case 'inventory':
        return (
          <InventoryView
            {...commonProps}
            brands={inventory.brands}
            refreshing={inventory.refreshing}
            onImportRows={inventory.importRows}
            onRemoveProduct={inventory.removeProduct}
            onRenameBrand={inventory.renameBrand}
            onReplaceBrand={inventory.replaceBrand}
            onRemoveUnit={inventory.removeUnit}
            onSaveProduct={inventory.saveProduct}
            onSaveUnit={inventory.saveUnit}
            onReactivateUnit={inventory.reactivateReturnedUnit}
            onSellUnit={(unit) => modalActions.openSale(null, unit.id)}
            onReturnUnit={handleReturnFromUnit}
          />
        );
      case 'sales':
        return (
          <SalesView
            {...commonProps}
            orphanSoldCount={inventory.orphanSoldUnits.length}
            onSyncLegacySales={inventory.syncLegacySales}
            onOpenSale={modalActions.openSale}
            onOpenReturn={modalActions.openReturn}
            onMarkReceived={inventory.markSaleReceived}
            onRemoveSale={inventory.removeSale}
          />
        );
      case 'returns':
        return (
          <ReturnsView
            {...commonProps}
            orphanReturnedCount={inventory.orphanReturnedUnits.length}
            onSyncLegacyReturns={inventory.syncLegacyReturns}
            onOpenReturn={modalActions.openReturn}
            onSaveReturn={inventory.saveReturn}
            onRemoveReturn={inventory.removeReturn}
            onReactivateUnit={inventory.reactivateReturnedUnit}
          />
        );
      case 'mercadolivre':
        return (
          <MercadoLivreView
            {...commonProps}
            status={mlStatus}
            onRefreshStatus={refreshMlStatus}
            onReloadData={() => inventory.loadInventory({ keepScreen: true })}
          />
        );
      case 'reports':
        return <ReportsView {...commonProps} summary={inventory.summary} />;
      default:
        return (
          <DashboardView
            {...commonProps}
            orphanSoldCount={inventory.orphanSoldUnits.length}
            orphanReturnedCount={inventory.orphanReturnedUnits.length}
            onSyncLegacySales={inventory.syncAllLegacyRecords}
            summary={inventory.summary}
            mlStatus={mlStatus}
            onNavigate={navigate}
          />
        );
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen">
        <a
          href="#conteudo"
          className="sr-only z-[400] rounded-lg bg-fg px-4 py-2 text-sm font-semibold text-canvas focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Pular para o conteúdo
        </a>

      <FloatingNavbar
        activeView={activeView}
        onViewChange={navigate}
        notifications={notifications}
        syncing={inventory.refreshing}
        lastUpdatedAt={lastUpdatedAt}
        user={user}
        onLogout={logout}
        onRefresh={() => {
          void inventory.loadInventory({ keepScreen: true });
          void refreshMlStatus();
        }}
        mlStatus={mlStatus}
      />

        <main id="conteudo" className="mx-auto w-full max-w-[1400px] px-4 pb-20 pt-8 sm:px-6 md:pt-10">
        {inventory.error ? (
          <div className="mb-6">
            <FeedbackAlert feedback={{ type: 'error', message: inventory.error }} />
          </div>
        ) : null}
        <motion.div
          key={activeView}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          {renderView()}
        </motion.div>
      </main>

      <SaleModal
        isOpen={saleModal.isOpen}
        sale={saleModal.sale}
        initialUnitId={saleModal.unitId}
        sellableUnits={sellableUnits}
        onClose={() => setSaleModal({ isOpen: false, sale: null, unitId: '' })}
        onSave={inventory.saveSale}
        onFeedback={showFeedback}
      />

      <ReturnModal
        isOpen={returnModal.isOpen}
        returnRecord={returnModal.returnRecord}
        initialSaleId={returnModal.saleId}
        saleOptions={returnSaleOptions}
        onClose={() => setReturnModal({ isOpen: false, returnRecord: null, saleId: '' })}
        onSave={inventory.saveReturn}
        onFeedback={showFeedback}
      />

        <Toast feedback={feedback} onDismiss={() => setFeedback(null)} />
      </div>
    </MotionConfig>
  );
}

export default HomePageContent;
