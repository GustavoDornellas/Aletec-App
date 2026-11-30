import { DEFAULT_ML_FEE_RATE } from '@/utils/produtoConstants';

function isValidDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '')) &&
    !Number.isNaN(new Date(`${value}T00:00:00`).getTime());
}

export function parseMoney(value) {
  if (typeof value === 'number') {
    return value;
  }

  const raw = String(value ?? '').trim();

  if (!raw) {
    return Number.NaN;
  }

  // Aceita "1.234,56", "1234,56" e "1234.56".
  if (raw.includes(',')) {
    return Number.parseFloat(raw.replace(/\./g, '').replace(',', '.'));
  }

  return Number.parseFloat(raw);
}

/** Calcula o valor liquido descontando a taxa padrao do Mercado Livre (13%). */
export function calculateNetFromGross(grossValue, feeRate = DEFAULT_ML_FEE_RATE) {
  const numericGross = parseMoney(grossValue);

  if (!Number.isFinite(numericGross) || numericGross <= 0) {
    return 0;
  }

  return Math.round(numericGross * (1 - feeRate) * 100) / 100;
}

export function formatMoneyInput(value) {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return '';
  }

  return numericValue.toFixed(2).replace('.', ',');
}

export function validateSale(sale) {
  const errors = {};
  const soldValue = parseMoney(sale.soldValue);
  const netValue = parseMoney(sale.netValue);

  if (!String(sale.unitId ?? '').trim()) {
    errors.unitId = 'Selecione a unidade vendida.';
  }

  if (!Number.isFinite(soldValue) || soldValue <= 0) {
    errors.soldValue = 'Informe o valor bruto da venda.';
  }

  if (!Number.isFinite(netValue) || netValue < 0) {
    errors.netValue = 'Informe o valor liquido recebido ou a receber.';
  } else if (Number.isFinite(soldValue) && netValue > soldValue) {
    errors.netValue = 'O valor liquido nao pode ser maior que o valor bruto.';
  }

  if (!isValidDateKey(sale.saleDate)) {
    errors.saleDate = 'Informe a data da venda.';
  }

  if (sale.expectedReceiptDate) {
    if (!isValidDateKey(sale.expectedReceiptDate)) {
      errors.expectedReceiptDate = 'Data de previsao invalida.';
    } else if (isValidDateKey(sale.saleDate) && sale.expectedReceiptDate < sale.saleDate) {
      errors.expectedReceiptDate = 'A previsao nao pode ser anterior a venda.';
    }
  }

  if (sale.receiptDate) {
    if (!isValidDateKey(sale.receiptDate)) {
      errors.receiptDate = 'Data de recebimento invalida.';
    } else if (isValidDateKey(sale.saleDate) && sale.receiptDate < sale.saleDate) {
      errors.receiptDate = 'O recebimento nao pode ser anterior a venda.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    values: {
      soldValue,
      netValue,
    },
  };
}

export function validateReturn(returnRecord) {
  const errors = {};
  const hadCost = Boolean(returnRecord.hadCost);
  const lossValue = hadCost ? parseMoney(returnRecord.lossValue) : 0;

  if (!String(returnRecord.saleId ?? '').trim()) {
    errors.saleId = 'Selecione a venda relacionada.';
  }

  if (!String(returnRecord.reason ?? '').trim()) {
    errors.reason = 'Informe o motivo da devolucao.';
  }

  if (!isValidDateKey(returnRecord.returnDate)) {
    errors.returnDate = 'Informe a data da devolucao.';
  }

  if (hadCost && (!Number.isFinite(lossValue) || lossValue <= 0)) {
    errors.lossValue = 'Informe o valor do prejuizo.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    values: {
      hadCost,
      lossValue: Number.isFinite(lossValue) ? lossValue : 0,
    },
  };
}
