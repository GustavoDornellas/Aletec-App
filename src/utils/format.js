const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
});

const compactCurrencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const numberFormatter = new Intl.NumberFormat('pt-BR');

export function formatCurrency(value) {
  const numericValue = Number(value);
  return currencyFormatter.format(Number.isFinite(numericValue) ? numericValue : 0);
}

export function formatCompactCurrency(value) {
  const numericValue = Number(value);
  const safeValue = Number.isFinite(numericValue) ? numericValue : 0;

  if (Math.abs(safeValue) < 1000) {
    return currencyFormatter.format(safeValue).replace(/,00$/, '');
  }

  return compactCurrencyFormatter.format(safeValue);
}

export function formatNumber(value) {
  const numericValue = Number(value);
  return numberFormatter.format(Number.isFinite(numericValue) ? numericValue : 0);
}

/** Converte uma data `YYYY-MM-DD` (coluna date do Postgres) em Date local. */
export function parseDateOnly(value) {
  if (!value) {
    return null;
  }

  const raw = String(value).slice(0, 10);
  const parsedDate = new Date(`${raw}T00:00:00`);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

export function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayKey() {
  return toDateKey(new Date());
}

export function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatDate(value) {
  const date = value instanceof Date ? value : parseDateOnly(value);

  if (!date) {
    return '—';
  }

  return date.toLocaleDateString('pt-BR');
}

export function formatDateTime(value) {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(value) {
  if (!value) {
    return 'nunca';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'nunca';
  }

  const diffMinutes = Math.round((Date.now() - date.getTime()) / 60000);

  if (diffMinutes < 1) {
    return 'agora';
  }

  if (diffMinutes < 60) {
    return `ha ${diffMinutes} min`;
  }

  const diffHours = Math.round(diffMinutes / 60);

  if (diffHours < 24) {
    return `ha ${diffHours} h`;
  }

  const diffDays = Math.round(diffHours / 24);
  return `ha ${diffDays} dia${diffDays > 1 ? 's' : ''}`;
}

/** Variacao percentual; retorna null quando nao ha base confiavel. */
export function computeVariation(current, previous) {
  const currentValue = Number(current) || 0;
  const previousValue = Number(previous) || 0;

  if (previousValue <= 0) {
    return null;
  }

  return ((currentValue - previousValue) / previousValue) * 100;
}

export function formatVariation(variation) {
  if (variation === null || variation === undefined || !Number.isFinite(variation)) {
    return '';
  }

  const rounded = Math.round(variation * 10) / 10;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toLocaleString('pt-BR')}%`;
}
