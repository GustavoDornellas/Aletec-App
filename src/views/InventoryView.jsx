'use client';

import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Download, Plus, Upload } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ImagePreviewModal } from '@/components/ImagePreviewModal';
import { InventoryFilters } from '@/components/InventoryFilters';
import { InventoryList } from '@/components/InventoryList';
import { ProductModal } from '@/components/ProductModal';
import { UnitModal } from '@/components/UnitModal';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { FadeIn } from '@/components/ui/MotionPrimitives';
import { buildInventoryCsv, downloadCsv, parseCsvContent } from '@/utils/csv';
import { formatCurrency, formatNumber } from '@/utils/format';
import {
  createInventorySummary,
  filterProducts,
  filterUnitsByStatus,
} from '@/utils/inventory';
import { UNIT_STATUS_ALL } from '@/utils/produtoConstants';

export function InventoryView({
  brands = [],
  products = [],
  returns = [],
  sales = [],
  unitsByProduct = {},
  refreshing = false,
  onFeedback,
  onImportRows = async () => ({ success: false, error: { message: 'Importação indisponível.' } }),
  onRemoveProduct = async () => ({ success: false, error: { message: 'Remoção indisponível.' } }),
  onRenameBrand = async () => ({ success: false, error: { message: 'Atualização indisponível.' } }),
  onReplaceBrand = async () => ({ success: false, error: { message: 'Atualização indisponível.' } }),
  onRemoveUnit = async () => ({ success: false, error: { message: 'Remoção indisponível.' } }),
  onSaveProduct = async () => ({ success: false, error: { message: 'Salvamento indisponível.' } }),
  onSaveUnit = async () => ({ success: false, error: { message: 'Salvamento indisponível.' } }),
  onReactivateUnit,
  onSellUnit,
  onReturnUnit,
}) {
  const importInputRef = useRef(null);
  const [expandedId, setExpandedId] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [statusFilter, setStatusFilter] = useState(UNIT_STATUS_ALL);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isUnitModalOpen, setIsUnitModalOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [unitDeleteTarget, setUnitDeleteTarget] = useState(null);
  const [deletingProductId, setDeletingProductId] = useState(null);
  const [deletingUnitId, setDeletingUnitId] = useState(null);
  const deferredSearchTerm = useDeferredValue(searchTerm);

  const filteredProducts = useMemo(() => {
    return filterProducts(products, unitsByProduct, {
      searchTerm: deferredSearchTerm,
      category: categoryFilter,
      status: statusFilter,
    });
  }, [categoryFilter, deferredSearchTerm, products, statusFilter, unitsByProduct]);

  const inventorySummary = useMemo(
    () => createInventorySummary(products, sales, returns),
    [products, returns, sales]
  );

  function notify(nextFeedback) {
    onFeedback?.(nextFeedback);
  }

  function getVisibleUnits(productId) {
    return filterUnitsByStatus(unitsByProduct, productId, statusFilter, deferredSearchTerm);
  }

  function hasUnitSearchMatch(productId) {
    const query = deferredSearchTerm.trim().toLowerCase();

    if (!query) {
      return false;
    }

    const units = unitsByProduct[productId] || [];
    return units.some(
      (unit) =>
        String(unit.sn || '').toLowerCase().includes(query) ||
        String(unit.box || '').toLowerCase().includes(query)
    );
  }

  function handleExportCsv() {
    const csvContent = buildInventoryCsv(products, unitsByProduct);
    downloadCsv(csvContent, `estoque-aletec-${new Date().toISOString().slice(0, 10)}.csv`);
    notify({ type: 'success', message: 'CSV de estoque exportado com sucesso.' });
  }

  async function handleImportCsv(event) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    setIsImporting(true);

    try {
      const content = await file.text();
      const rows = parseCsvContent(content);
      const response = await onImportRows(rows, products, unitsByProduct);

      if (!response.success) {
        notify({ type: 'error', message: response.error.message });
        setIsImporting(false);
        event.target.value = '';
        return;
      }

      notify({
        type: 'success',
        message:
          `${response.data.importedProducts} modelo(s) criado(s), ` +
          `${response.data.importedUnits} unidade(s) importada(s)` +
          (response.data.skippedUnits > 0
            ? ` e ${response.data.skippedUnits} ignorada(s) por duplicidade.`
            : '.'),
      });
    } catch (error) {
      notify({
        type: 'error',
        message: error instanceof Error ? error.message : 'Não foi possível importar o CSV.',
      });
    }

    setIsImporting(false);
    event.target.value = '';
  }

  async function handleDeleteProduct() {
    if (!deleteConfirmId) {
      return;
    }

    setDeletingProductId(deleteConfirmId);
    const response = await onRemoveProduct(deleteConfirmId);

    if (!response.success) {
      notify({ type: 'error', message: response.error.message });
      setDeletingProductId(null);
      return;
    }

    notify({ type: 'success', message: response.message });
    setDeleteConfirmId(null);
    setDeletingProductId(null);
  }

  async function handleConfirmDeleteUnit() {
    if (!unitDeleteTarget) {
      return;
    }

    setDeletingUnitId(unitDeleteTarget.id);
    const response = await onRemoveUnit(unitDeleteTarget.id);

    if (!response.success) {
      notify({ type: 'error', message: response.error.message });
      setDeletingUnitId(null);
      return;
    }

    notify({ type: 'success', message: response.message });
    setUnitDeleteTarget(null);
    setDeletingUnitId(null);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Estoque"
        description="Cadastro de placas, unidades individuais, número de série e localização física."
        actions={
          <>
            <Button icon={Download} disabled={refreshing} onClick={handleExportCsv}>
              Exportar CSV
            </Button>
            <Button
              icon={Upload}
              loading={isImporting}
              onClick={() => importInputRef.current?.click()}
            >
              Importar CSV
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => {
                setSelectedProduct(null);
                setIsProductModalOpen(true);
              }}
            >
              Nova placa
            </Button>
          </>
        }
      />

      <input
        ref={importInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleImportCsv}
        className="hidden"
      />

      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {[
          {
            label: 'Em estoque',
            value: formatNumber(inventorySummary.inStockUnits),
            sub: `${formatCurrency(inventorySummary.inventoryValue)} em tabela`,
          },
          {
            label: 'Anunciadas',
            value: formatNumber(inventorySummary.availableUnits),
            sub: `${formatCurrency(inventorySummary.announcedValue)} anunciados`,
          },
          {
            label: 'Vendidas',
            value: formatNumber(inventorySummary.soldUnits),
            sub: `${formatNumber(inventorySummary.returnedUnits || 0)} devolvida(s)`,
          },
          {
            label: 'Total cadastrado',
            value: formatNumber(inventorySummary.totalUnits),
            sub: `${formatNumber(inventorySummary.totalProducts)} modelo(s) · ${formatNumber(inventorySummary.usedUnits || 0)} utilizada(s)`,
          },
        ].map((item, index) => (
          <FadeIn key={item.label} delay={index * 0.03}>
            <Card className="h-full p-5 sm:p-6 hover:border-line-strong">
              <p className="text-xs font-medium text-fg-muted">{item.label}</p>
              <p className="tabular mt-3 text-2xl font-semibold text-fg">{item.value}</p>
              <p className="tabular mt-1.5 text-xs text-fg-subtle">{item.sub}</p>
            </Card>
          </FadeIn>
        ))}
      </div>

      <InventoryFilters
        category={categoryFilter}
        status={statusFilter}
        searchTerm={searchTerm}
        totalResults={filteredProducts.length}
        onCategoryChange={setCategoryFilter}
        onStatusChange={setStatusFilter}
        onSearchChange={setSearchTerm}
        onClearFilters={() => {
          setSearchTerm('');
          setCategoryFilter('Todas');
          setStatusFilter(UNIT_STATUS_ALL);
        }}
      />

      <InventoryList
        expandedId={expandedId}
        hasSearchMatch={hasUnitSearchMatch}
        deletingProductId={deletingProductId}
        deletingUnitId={deletingUnitId}
        filteredProducts={filteredProducts}
        unitsByProduct={unitsByProduct}
        getVisibleUnits={getVisibleUnits}
        onAddUnit={(product) => {
          setSelectedProduct(product);
          setSelectedUnit(null);
          setIsUnitModalOpen(true);
        }}
        onDeleteProduct={setDeleteConfirmId}
        onDeleteUnit={setUnitDeleteTarget}
        onEditProduct={(product) => {
          setSelectedProduct(product);
          setIsProductModalOpen(true);
        }}
        onEditUnit={(unit, product) => {
          setSelectedProduct(product);
          setSelectedUnit(unit);
          setIsUnitModalOpen(true);
        }}
        onReactivateUnit={
          onReactivateUnit
            ? async (unit) => {
                const response = await onReactivateUnit(unit.id);
                notify({
                  type: response.success ? 'success' : 'error',
                  message: response.success ? response.message : response.error?.message,
                });
              }
            : undefined
        }
        onSellUnit={onSellUnit}
        onReturnUnit={onReturnUnit}
        onPreviewImage={setPreviewImage}
        onToggleExpanded={(productId) =>
          setExpandedId((currentId) => (currentId === productId ? null : productId))
        }
      />

      <ProductModal
        existingBrands={brands}
        isOpen={isProductModalOpen}
        product={selectedProduct}
        onRenameBrand={onRenameBrand}
        onReplaceBrand={onReplaceBrand}
        onClose={() => {
          setIsProductModalOpen(false);
          setSelectedProduct(null);
        }}
        onSave={onSaveProduct}
        onFeedback={notify}
      />

      <UnitModal
        key={selectedUnit?.id || selectedProduct?.id || 'new-unit'}
        isOpen={isUnitModalOpen}
        productId={selectedProduct?.id}
        unit={selectedUnit}
        onClose={() => {
          setIsUnitModalOpen(false);
          setSelectedUnit(null);
        }}
        onSave={onSaveUnit}
        onFeedback={notify}
      />

      <ImagePreviewModal image={previewImage} onClose={() => setPreviewImage(null)} />

      <ConfirmDialog
        isOpen={Boolean(deleteConfirmId)}
        title="Excluir modelo de placa?"
        description="Esta ação remove o modelo e todas as unidades vinculadas que não possuam venda registrada."
        confirmLabel="Excluir modelo"
        isLoading={Boolean(deleteConfirmId && deletingProductId === deleteConfirmId)}
        onCancel={() => setDeleteConfirmId(null)}
        onConfirm={handleDeleteProduct}
      />

      <ConfirmDialog
        isOpen={Boolean(unitDeleteTarget)}
        title="Excluir unidade física?"
        description={
          unitDeleteTarget
            ? `A unidade SN ${unitDeleteTarget.sn} será removida permanentemente do estoque.`
            : ''
        }
        confirmLabel="Excluir unidade"
        isLoading={Boolean(unitDeleteTarget && deletingUnitId === unitDeleteTarget.id)}
        onCancel={() => setUnitDeleteTarget(null)}
        onConfirm={handleConfirmDeleteUnit}
      />
    </div>
  );
}
