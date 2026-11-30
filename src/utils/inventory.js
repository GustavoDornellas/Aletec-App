import {
  getUnitStatusLabel,
  normalizeUnitStatus,
  PRODUCT_CATEGORIES,
  UNIT_STATUS_ALL,
  UNIT_STATUS_IN_STOCK,
  UNIT_STATUS_ANNOUNCED,
  UNIT_STATUS_SOLD,
  UNIT_STATUS_RETURNED,
  UNIT_STATUS_USED,
} from '@/utils/produtoConstants';
import { getCompletedSales, summarizeSalesFinancials } from '@/utils/analytics';

function normalizeBoxLabel(box) {
  return String(box ?? '').trim();
}

function buildProductBoxSummary(boxes) {
  if (boxes.length === 0) {
    return 'Sem caixa informada';
  }

  if (boxes.length <= 2) {
    return boxes.join(', ');
  }

  return `${boxes.slice(0, 2).join(', ')} +${boxes.length - 2}`;
}

function normalizeSearch(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function buildUnitsByProduct(units) {
  return units.reduce((accumulator, unit) => {
    if (!accumulator[unit.productId]) {
      accumulator[unit.productId] = [];
    }

    accumulator[unit.productId].push({
      ...unit,
      box: normalizeBoxLabel(unit.box),
      status: normalizeUnitStatus(unit.status),
    });

    return accumulator;
  }, {});
}

function getProductMetrics(productUnits) {
  return productUnits.reduce(
    (totals, unit) => {
      const quantity = unit.quantity || 1;
      const status = normalizeUnitStatus(unit.status);
      const normalizedBox = normalizeBoxLabel(unit.box);

      totals.total += quantity;

      if (status === UNIT_STATUS_IN_STOCK) {
        totals.inStock += quantity;
      }

      if (status === UNIT_STATUS_ANNOUNCED) {
        totals.available += quantity;
      }

      if (status === UNIT_STATUS_SOLD) {
        totals.sold += quantity;
      }

      if (status === UNIT_STATUS_USED) {
        totals.used += quantity;
      }

      if (status === UNIT_STATUS_RETURNED) {
        totals.returned += quantity;
      }

      if (normalizedBox) {
        totals.boxes.add(normalizedBox);
      }

      return totals;
    },
    { total: 0, inStock: 0, available: 0, sold: 0, used: 0, returned: 0, boxes: new Set() }
  );
}

export function enrichProducts(products, unitsByProduct) {
  return products.map((product) => {
    const productUnits = unitsByProduct[product.id] || [];
    const metrics = getProductMetrics(productUnits);
    const boxes = [...metrics.boxes].sort((firstBox, secondBox) =>
      firstBox.localeCompare(secondBox, 'pt-BR')
    );

    return {
      ...product,
      total: metrics.total,
      inStock: metrics.inStock,
      available: metrics.available,
      sold: metrics.sold,
      used: metrics.used,
      returned: metrics.returned,
      boxes,
      boxSummary: buildProductBoxSummary(boxes),
    };
  });
}

export function createInventorySummary(products, sales = [], returns = []) {
  const sum = (key) => products.reduce((total, product) => total + (product[key] || 0), 0);
  const inventoryValue = products.reduce(
    (total, product) => total + (product.inStock || 0) * (product.price || 0),
    0
  );
  const announcedValue = products.reduce(
    (total, product) => total + (product.available || 0) * (product.price || 0),
    0
  );
  const financials = summarizeSalesFinancials(sales, returns);

  return {
    totalProducts: products.length,
    totalUnits: sum('total'),
    inStockUnits: sum('inStock'),
    availableUnits: sum('available'),
    soldUnits: sum('sold'),
    usedUnits: sum('used'),
    returnedUnits: sum('returned'),
    inventoryValue,
    announcedValue,
    soldValue: financials.gross,
    futureEarnings: financials.receivable,
    receivedThisMonth: financials.receivedThisMonth,
    categories: PRODUCT_CATEGORIES.map((category) => ({
      label: category,
      value: products.filter((product) => product.category === category).length,
    })),
  };
}

export function createSoldBrandBreakdown(products, sales = [], returns = []) {
  const completedSales = getCompletedSales(sales, returns);
  const soldByBrand = {};

  if (completedSales.length > 0) {
    completedSales.forEach((sale) => {
      const brand = String(sale.product?.brand || sale.product?.name || 'Sem marca').trim() || 'Sem marca';
      soldByBrand[brand] = (soldByBrand[brand] || 0) + 1;
    });
  } else {
    // Fallback para bases sem registros em `sales`: usa o status das unidades.
    (Array.isArray(products) ? products : []).forEach((product) => {
      const soldUnits = Number(product?.sold || 0);

      if (!Number.isFinite(soldUnits) || soldUnits <= 0) {
        return;
      }

      const brand = String(product.brand || product.name || 'Sem marca').trim() || 'Sem marca';
      soldByBrand[brand] = (soldByBrand[brand] || 0) + soldUnits;
    });
  }

  const totalSold = Object.values(soldByBrand).reduce((total, value) => total + value, 0);
  const breakdown = Object.entries(soldByBrand)
    .map(([brand, value]) => ({
      brand,
      value,
      percentage: totalSold > 0 ? Math.round((value / totalSold) * 100) : 0,
    }))
    .sort((first, second) => second.value - first.value || first.brand.localeCompare(second.brand, 'pt-BR'));

  return { totalSold, breakdown };
}

function unitMatchesSearch(unit, normalizedSearch) {
  return (
    normalizeSearch(unit.sn).includes(normalizedSearch) ||
    normalizeSearch(unit.box).includes(normalizedSearch)
  );
}

/** Pesquisa por marca, modelo (PN), numero de serie e caixa/localizacao. */
export function filterProducts(products, unitsByProduct, filters) {
  const normalizedSearch = normalizeSearch(filters.searchTerm);

  return products.filter((product) => {
    const productUnits = unitsByProduct[product.id] || [];
    const matchesCategory = filters.category === 'Todas' || product.category === filters.category;
    const matchesSearch =
      !normalizedSearch ||
      normalizeSearch(product.name).includes(normalizedSearch) ||
      normalizeSearch(product.pn).includes(normalizedSearch) ||
      productUnits.some((unit) => unitMatchesSearch(unit, normalizedSearch));
    const matchesStatus =
      filters.status === UNIT_STATUS_ALL ||
      productUnits.some((unit) => normalizeUnitStatus(unit.status) === filters.status);

    return matchesCategory && matchesSearch && matchesStatus;
  });
}

/**
 * Unidades visiveis de um produto. Quando a busca coincide com o numero de serie
 * ou a caixa de alguma unidade, somente essas unidades sao exibidas.
 */
export function filterUnitsByStatus(unitsByProduct, productId, status, searchTerm = '') {
  const productUnits = unitsByProduct[productId] || [];
  const byStatus =
    status === UNIT_STATUS_ALL
      ? productUnits
      : productUnits.filter((unit) => normalizeUnitStatus(unit.status) === status);
  const normalizedSearch = normalizeSearch(searchTerm);

  if (!normalizedSearch) {
    return byStatus;
  }

  const matchingUnits = byStatus.filter((unit) => unitMatchesSearch(unit, normalizedSearch));
  return matchingUnits.length > 0 ? matchingUnits : byStatus;
}

export function getInventoryStatusLabel(status) {
  if (status === UNIT_STATUS_ALL) {
    return 'Todos os status';
  }

  return getUnitStatusLabel(status);
}

/**
 * Status explicito do produto exibido diretamente na linha da tabela de Estoque.
 * Prioriza o estado comercial ativo mais relevante quando ha multiplas unidades.
 */
export function resolveProductDisplayStatus(productUnits = []) {
  const units = Array.isArray(productUnits) ? productUnits : [];

  if (units.length === 0) {
    return {
      label: 'Sem unidades',
      tone: 'neutral',
      detail: '',
    };
  }

  const counts = units.reduce((acc, unit) => {
    const status = normalizeUnitStatus(unit.status);
    acc[status] = (acc[status] || 0) + (unit.quantity || 1);
    return acc;
  }, {});

  const statusOrder = [
    UNIT_STATUS_IN_STOCK,
    UNIT_STATUS_ANNOUNCED,
    UNIT_STATUS_RETURNED,
    UNIT_STATUS_USED,
    UNIT_STATUS_SOLD,
  ];

  const activeStatuses = statusOrder.filter((status) => (counts[status] || 0) > 0);
  const primaryStatus = activeStatuses[0] || UNIT_STATUS_IN_STOCK;
  const totalCount = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const primaryCount = counts[primaryStatus] || 0;

  const toneByStatus = {
    [UNIT_STATUS_IN_STOCK]: 'neutral',
    [UNIT_STATUS_ANNOUNCED]: 'accent',
    [UNIT_STATUS_USED]: 'warning',
    [UNIT_STATUS_SOLD]: 'success',
    [UNIT_STATUS_RETURNED]: 'danger',
  };

  return {
    label: getUnitStatusLabel(primaryStatus),
    tone: toneByStatus[primaryStatus] || 'neutral',
    detail:
      activeStatuses.length > 1
        ? `${primaryCount} de ${totalCount} un.`
        : '',
  };
}
