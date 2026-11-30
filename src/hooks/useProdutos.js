'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addBrandToCatalog,
  loadBrandCatalog,
  renameBrandInCatalog,
  replaceBrandInCatalog,
} from '@/services/brandCatalogService';
import {
  createProduto,
  deleteProduto,
  listProdutos,
  renameProdutoBrand,
  replaceProdutoBrand,
  updateProduto,
} from '@/services/produtoService';
import {
  confirmSaleReceipt,
  createReturn,
  createSale,
  deleteReturn,
  deleteSale,
  listReturns,
  listSales,
  syncOrphanReturnedUnits,
  syncOrphanSoldUnits,
  updateReturn,
  updateSale,
} from '@/services/saleService';
import {
  createUnidade,
  deleteUnidade,
  listUnidades,
  updateUnidade,
  updateUnidadeBox,
  updateUnidadeQuantity,
  updateUnidadeSerial,
  updateUnidadeStatus,
} from '@/services/unidadeService';
import { getOrphanReturnedUnits, getOrphanSoldUnits } from '@/utils/analytics';
import { mapCsvRowToPayload } from '@/utils/csv';
import { buildUnitsByProduct, createInventorySummary, enrichProducts } from '@/utils/inventory';
import {
  normalizeUnitStatus,
  UNIT_STATUS_IN_STOCK,
  UNIT_STATUS_RETURNED,
  UNIT_STATUS_SOLD,
} from '@/utils/produtoConstants';

export function useProdutos() {
  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [unitsByProduct, setUnitsByProduct] = useState({});
  const [sales, setSales] = useState([]);
  const [returns, setReturns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastLoadedAt, setLastLoadedAt] = useState(null);

  function buildInventoryData(productsResponse, unitsResponse, salesResponse, returnsResponse) {
    const nextUnitsByProduct = buildUnitsByProduct(unitsResponse.data);
    const nextProducts = enrichProducts(productsResponse.data, nextUnitsByProduct);

    return {
      products: nextProducts,
      unitsByProduct: nextUnitsByProduct,
      sales: salesResponse.data,
      returns: returnsResponse.data,
    };
  }

  const syncBrandCatalog = useCallback((nextProducts) => {
    setBrands(loadBrandCatalog(nextProducts.map((product) => product.brand || product.name)));
  }, []);

  function finishLoading() {
    setLoading(false);
    setRefreshing(false);
  }

  const fetchInventoryData = useCallback(async () => {
    const [productsResponse, unitsResponse, salesResponse, returnsResponse] = await Promise.all([
      listProdutos(),
      listUnidades(),
      listSales(),
      listReturns(),
    ]);

    const failedResponse = [productsResponse, unitsResponse, salesResponse, returnsResponse].find(
      (response) => !response.success
    );

    if (failedResponse) {
      return failedResponse;
    }

    return {
      success: true,
      data: buildInventoryData(productsResponse, unitsResponse, salesResponse, returnsResponse),
    };
  }, []);

  const applyInventoryData = useCallback((inventoryData) => {
    setProducts(inventoryData.products);
    syncBrandCatalog(inventoryData.products);
    setUnitsByProduct(inventoryData.unitsByProduct);
    setSales(inventoryData.sales);
    setReturns(inventoryData.returns);
    setLastLoadedAt(new Date().toISOString());
  }, [syncBrandCatalog]);

  async function loadInventory(options = {}) {
    const shouldKeepScreen = options.keepScreen ?? false;
    setError('');

    if (shouldKeepScreen) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    const response = await fetchInventoryData();

    if (!response.success) {
      setError(response.error.message);
      finishLoading();
      return response;
    }

    applyInventoryData(response.data);
    finishLoading();

    return response;
  }

  useEffect(() => {
    let isActive = true;

    async function initializeInventory() {
      setError('');
      setLoading(true);
      const response = await fetchInventoryData();

      if (!isActive) {
        return;
      }

      if (!response.success) {
        setError(response.error.message);
        setLoading(false);
        return;
      }

      applyInventoryData(response.data);
      setLoading(false);
    }

    void initializeInventory();

    return () => {
      isActive = false;
    };
  }, [applyInventoryData, fetchInventoryData]);

  async function saveProduct(product, currentProduct) {
    const normalizedBrand = String(product.brand ?? product.name ?? '').trim();
    const response = currentProduct?.id
      ? await updateProduto(currentProduct.id, product)
      : await createProduto(product);

    if (!response.success) {
      return response;
    }

    if (normalizedBrand) {
      setBrands((currentBrands) => addBrandToCatalog(currentBrands, normalizedBrand));
    }

    await loadInventory({ keepScreen: true });
    return response;
  }

  async function removeProduct(productId) {
    const response = await deleteProduto(productId);

    if (!response.success) {
      return response;
    }

    await loadInventory({ keepScreen: true });
    return response;
  }

  async function renameBrand(currentBrand, nextBrand) {
    const response = await renameProdutoBrand(currentBrand, nextBrand);

    if (!response.success) {
      return response;
    }

    setBrands((currentBrands) => renameBrandInCatalog(currentBrands, currentBrand, nextBrand));
    await loadInventory({ keepScreen: true });
    return response;
  }

  async function replaceBrand(currentBrand, replacementBrand) {
    const response = await replaceProdutoBrand(currentBrand, replacementBrand);

    if (!response.success) {
      return response;
    }

    setBrands((currentBrands) =>
      replaceBrandInCatalog(currentBrands, currentBrand, replacementBrand)
    );
    await loadInventory({ keepScreen: true });
    return response;
  }

  async function saveUnit(unit) {
    const response = unit.id
      ? await updateUnidade(unit.id, unit)
      : await createUnidade(unit);

    if (!response.success) {
      return response;
    }

    // Se a unidade foi salva manualmente com status `Vendida` ou `Devolvida`,
    // garante os registros correspondentes em `sales` / `returns`.
    const normalizedSavedStatus = normalizeUnitStatus(unit.status);

    if (normalizedSavedStatus === UNIT_STATUS_SOLD || normalizedSavedStatus === UNIT_STATUS_RETURNED) {
      const targetProduct = products.find((item) => item.id === unit.productId);
      const savedUnits = Array.isArray(response.data) ? response.data : [response.data].filter(Boolean);
      const items = targetProduct
        ? savedUnits.map((savedUnit) => ({ unit: savedUnit, product: targetProduct }))
        : [];

      if (items.length > 0) {
        if (normalizedSavedStatus === UNIT_STATUS_SOLD) {
          await syncOrphanSoldUnits(items);
        } else {
          await syncOrphanReturnedUnits(items);
        }
      }
    }

    await loadInventory({ keepScreen: true });
    return response;
  }

  async function changeUnitStatus(unitId, status) {
    const response = await updateUnidadeStatus(unitId, status);

    if (!response.success) {
      return response;
    }

    await loadInventory({ keepScreen: true });
    return response;
  }

  async function changeUnitQuantity(unitId, quantity) {
    const response = await updateUnidadeQuantity(unitId, quantity);

    if (!response.success) {
      return response;
    }

    await loadInventory({ keepScreen: true });
    return response;
  }

  async function changeUnitBox(unitId, box) {
    const response = await updateUnidadeBox(unitId, box);

    if (!response.success) {
      return response;
    }

    await loadInventory({ keepScreen: true });
    return response;
  }

  async function changeUnitSerial(unitId, serial) {
    const response = await updateUnidadeSerial(unitId, serial);

    if (!response.success) {
      return response;
    }

    await loadInventory({ keepScreen: true });
    return response;
  }

  async function removeUnit(unitId) {
    const response = await deleteUnidade(unitId);

    if (!response.success) {
      return response;
    }

    await loadInventory({ keepScreen: true });
    return response;
  }

  async function importRows(rows, currentProducts) {
    const productsByKey = new Map(
      currentProducts.map((product) => [
        `${product.pn.trim().toLowerCase()}::${product.category.trim().toLowerCase()}`,
        product,
      ])
    );

    let importedProducts = 0;
    let importedUnits = 0;

    for (const row of rows) {
      const payload = mapCsvRowToPayload(row.entry);

      if (!payload.produto.name || !payload.produto.pn) {
        return {
          success: false,
          error: {
            message: `Linha ${row.rowNumber}: informe ao menos marca e PN.`,
          },
        };
      }

      const productKey = `${payload.produto.pn.trim().toLowerCase()}::${payload.produto.category
        .trim()
        .toLowerCase()}`;

      let product = productsByKey.get(productKey);

      if (!product) {
        const createProductResponse = await createProduto(payload.produto);

        if (!createProductResponse.success) {
          return {
            success: false,
            error: {
              message: `Linha ${row.rowNumber}: ${createProductResponse.error.message}`,
            },
          };
        }

        product = createProductResponse.data;
        productsByKey.set(productKey, product);
        importedProducts += 1;
      }

      if (!payload.unidade.sn) {
        continue;
      }

      const createUnitResponse = await createUnidade({
        ...payload.unidade,
        productId: product.id,
      });

      if (!createUnitResponse.success) {
        return {
          success: false,
          error: {
            message: `Linha ${row.rowNumber}: ${createUnitResponse.error.message}`,
          },
        };
      }

      importedUnits += createUnitResponse.data?.length || 1;
    }

    await loadInventory({ keepScreen: true });

    return {
      success: true,
      data: {
        importedProducts,
        importedUnits,
        skippedUnits: 0,
      },
    };
  }

  async function runAndReload(action) {
    const response = await action();

    if (!response.success) {
      return response;
    }

    await loadInventory({ keepScreen: true });
    return response;
  }

  function saveSale(sale) {
    return runAndReload(() => (sale.id ? updateSale(sale.id, sale) : createSale(sale)));
  }

  function markSaleReceived(saleId, receiptDate) {
    return runAndReload(() => confirmSaleReceipt(saleId, receiptDate));
  }

  function removeSale(saleId) {
    return runAndReload(() => deleteSale(saleId));
  }

  function saveReturn(returnRecord) {
    return runAndReload(() =>
      returnRecord.id ? updateReturn(returnRecord.id, returnRecord) : createReturn(returnRecord)
    );
  }

  function removeReturn(returnId) {
    return runAndReload(() => deleteReturn(returnId));
  }

  async function reactivateReturnedUnit(unitId, targetStatus = UNIT_STATUS_IN_STOCK) {
    const response = await updateUnidadeStatus(unitId, targetStatus);

    if (!response.success) {
      return response;
    }

    await loadInventory({ keepScreen: true });
    return {
      ...response,
      message: 'Placa devolvida reativada em estoque com sucesso.',
    };
  }

  const orphanSoldUnits = useMemo(
    () => getOrphanSoldUnits(products, unitsByProduct, sales, returns),
    [products, returns, sales, unitsByProduct]
  );

  const orphanReturnedUnits = useMemo(
    () => getOrphanReturnedUnits(products, unitsByProduct, sales, returns),
    [products, returns, sales, unitsByProduct]
  );

  function syncLegacySales() {
    return runAndReload(() => syncOrphanSoldUnits(orphanSoldUnits));
  }

  function syncLegacyReturns() {
    return runAndReload(() => syncOrphanReturnedUnits(orphanReturnedUnits));
  }

  function syncAllLegacyRecords() {
    return runAndReload(async () => {
      let soldCount = 0;
      let returnedCount = 0;

      if (orphanSoldUnits.length > 0) {
        const salesRes = await syncOrphanSoldUnits(orphanSoldUnits);
        if (!salesRes.success) {
          return salesRes;
        }
        soldCount = salesRes.data?.syncedCount || 0;
      }

      if (orphanReturnedUnits.length > 0) {
        const returnsRes = await syncOrphanReturnedUnits(orphanReturnedUnits);
        if (!returnsRes.success) {
          return returnsRes;
        }
        returnedCount = returnsRes.data?.syncedCount || 0;
      }

      const parts = [];
      if (soldCount > 0) {
        parts.push(`${soldCount} venda(s) (-13% ML)`);
      }
      if (returnedCount > 0) {
        parts.push(`${returnedCount} devolução(ões)`);
      }

      return {
        success: true,
        data: { soldCount, returnedCount },
        message:
          parts.length > 0
            ? `Sincronização concluída: ${parts.join(' e ')}.`
            : 'Todos os registros do estoque já estão sincronizados.',
      };
    });
  }

  const summary = useMemo(
    () => createInventorySummary(products, sales, returns),
    [products, returns, sales]
  );

  return {
    products,
    brands,
    unitsByProduct,
    sales,
    returns,
    orphanSoldUnits,
    orphanReturnedUnits,
    summary,
    error,
    loading,
    refreshing,
    lastLoadedAt,
    loadInventory,
    saveProduct,
    removeProduct,
    renameBrand,
    replaceBrand,
    saveUnit,
    changeUnitStatus,
    changeUnitQuantity,
    changeUnitBox,
    changeUnitSerial,
    removeUnit,
    importRows,
    saveSale,
    markSaleReceived,
    removeSale,
    saveReturn,
    removeReturn,
    reactivateReturnedUnit,
    syncLegacySales,
    syncLegacyReturns,
    syncAllLegacyRecords,
  };
}
