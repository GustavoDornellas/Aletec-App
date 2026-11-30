'use client';

import { useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/Badge';
import { formatCurrency, todayKey } from '@/utils/format';
import { calculateNetFromGross, formatMoneyInput } from '@/utils/validateSale';

function buildInitialState(sale, initialUnitId, sellableUnits) {
  if (sale) {
    return {
      unitId: sale.unitId || '',
      saleDate: sale.saleDate?.slice(0, 10) || todayKey(),
      soldValue: formatMoneyInput(sale.soldValue),
      netValue: formatMoneyInput(sale.netValue),
      expectedReceiptDate: sale.expectedReceiptDate?.slice(0, 10) || '',
      receiptDate: sale.receiptDate?.slice(0, 10) || '',
      note: sale.note || '',
    };
  }

  const preselected = initialUnitId
    ? sellableUnits.find((option) => option.unit.id === initialUnitId)
    : null;
  const basePrice = Number(preselected?.product?.price) || 0;

  return {
    unitId: initialUnitId || '',
    saleDate: todayKey(),
    soldValue: basePrice > 0 ? formatMoneyInput(basePrice) : '',
    netValue: basePrice > 0 ? formatMoneyInput(calculateNetFromGross(basePrice)) : '',
    expectedReceiptDate: '',
    receiptDate: '',
    note: '',
  };
}

function unitLabel({ unit, product, isOrphanSold }) {
  const box = unit.box ? ` · ${unit.box}` : '';
  const suffix = isOrphanSold ? ' · [Já vendida — regularizar]' : '';
  return `${product.brand || product.name} ${product.pn} — SN ${unit.sn}${box}${suffix}`;
}

function SaleForm({ sale, initialUnitId, sellableUnits, onClose, onSave, onFeedback }) {
  const isEditing = Boolean(sale?.id);
  const [form, setForm] = useState(() => buildInitialState(sale, initialUnitId, sellableUnits));
  const [isNetManual, setIsNetManual] = useState(isEditing);
  const [receiptMode, setReceiptMode] = useState(sale?.receiptDate ? 'received' : 'pending');
  const [filter, setFilter] = useState('');
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const visibleUnits = useMemo(() => {
    const normalized = filter.trim().toLowerCase();

    if (!normalized) {
      return sellableUnits;
    }

    return sellableUnits.filter((option) => unitLabel(option).toLowerCase().includes(normalized));
  }, [filter, sellableUnits]);

  const selectedOption = sellableUnits.find((option) => option.unit.id === form.unitId);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function handleGrossChange(nextGross) {
    setForm((current) => {
      const nextNet = isNetManual
        ? current.netValue
        : nextGross.trim()
          ? formatMoneyInput(calculateNetFromGross(nextGross))
          : '';

      return {
        ...current,
        soldValue: nextGross,
        netValue: nextNet,
      };
    });
  }

  function applyMlDiscount() {
    const calculated = calculateNetFromGross(form.soldValue);

    if (calculated > 0) {
      setIsNetManual(false);
      update('netValue', formatMoneyInput(calculated));
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrors({});

    const response = await onSave({
      ...form,
      id: sale?.id,
      receiptDate: receiptMode === 'received' ? form.receiptDate || todayKey() : null,
    });

    setIsSubmitting(false);

    if (!response.success) {
      setErrors(response.error.fields || {});
      onFeedback?.({ type: 'error', message: response.error.message });
      return;
    }

    onFeedback?.({ type: 'success', message: response.message });
    onClose();
  }

  return (
    <form id="sale-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
      <fieldset className="space-y-2">
        <legend className="field-label">Unidade vendida</legend>
        {isEditing ? (
          <p className="rounded-[10px] border border-line bg-elevated px-3.5 py-2.5 text-sm text-fg">
            {sale.product ? `${sale.product.brand} ${sale.product.pn}` : 'Produto'}
            {sale.unit?.sn ? <span className="text-fg-muted"> — SN {sale.unit.sn}</span> : null}
          </p>
        ) : (
          <>
            <input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filtrar por marca, modelo, SN ou caixa"
              className="field"
              aria-label="Filtrar unidades"
            />
            <select
              value={form.unitId}
              onChange={(event) => {
                const nextUnitId = event.target.value;
                const option = sellableUnits.find((item) => item.unit.id === nextUnitId);
                const price = Number(option?.product?.price) || 0;

                setForm((current) => {
                  const shouldFillPrice = !current.soldValue && price > 0;
                  const nextGross = shouldFillPrice ? formatMoneyInput(price) : current.soldValue;
                  const nextNet =
                    shouldFillPrice && !isNetManual
                      ? formatMoneyInput(calculateNetFromGross(price))
                      : current.netValue;

                  return {
                    ...current,
                    unitId: nextUnitId,
                    soldValue: nextGross,
                    netValue: nextNet,
                  };
                });
              }}
              className="field"
              aria-invalid={Boolean(errors.unitId)}
              size={Math.min(6, Math.max(3, visibleUnits.length + 1))}
            >
              <option value="" disabled>
                {visibleUnits.length ? 'Selecione a unidade' : 'Nenhuma unidade disponível encontrada'}
              </option>
              {visibleUnits.map((option) => (
                <option key={option.unit.id} value={option.unit.id}>
                  {unitLabel(option)}
                </option>
              ))}
            </select>
            {selectedOption ? (
              <p className="tabular text-xs text-fg-subtle">
                Valor de tabela: {formatCurrency(selectedOption.product.price)} · Líquido sugerido (-13% ML):{' '}
                {formatCurrency(calculateNetFromGross(selectedOption.product.price))}
              </p>
            ) : null}
          </>
        )}
        {errors.unitId ? <p className="field-error">{errors.unitId}</p> : null}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="sale-date" className="field-label">
            Data da venda
          </label>
          <input
            id="sale-date"
            type="date"
            value={form.saleDate}
            onChange={(event) => update('saleDate', event.target.value)}
            className="field"
            aria-invalid={Boolean(errors.saleDate)}
            required
          />
          {errors.saleDate ? <p className="field-error">{errors.saleDate}</p> : null}
        </div>
        <div>
          <label htmlFor="sale-gross" className="field-label">
            Valor bruto (R$)
          </label>
          <input
            id="sale-gross"
            inputMode="decimal"
            value={form.soldValue}
            onChange={(event) => handleGrossChange(event.target.value)}
            placeholder="0,00"
            className="field tabular"
            aria-invalid={Boolean(errors.soldValue)}
            required
          />
          {errors.soldValue ? <p className="field-error">{errors.soldValue}</p> : null}
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="sale-net" className="text-xs font-medium text-fg-muted">
              Valor líquido (R$)
            </label>
            <button
              type="button"
              onClick={applyMlDiscount}
              className="text-[11px] font-medium text-fg-subtle underline-offset-2 hover:text-fg hover:underline"
            >
              -13% ML
            </button>
          </div>
          <input
            id="sale-net"
            inputMode="decimal"
            value={form.netValue}
            onChange={(event) => {
              setIsNetManual(true);
              update('netValue', event.target.value);
            }}
            placeholder="0,00"
            className="field tabular"
            aria-invalid={Boolean(errors.netValue)}
            required
          />
          <p className="mt-1 text-[11px] text-fg-subtle">
            {isNetManual ? 'Valor editado manualmente' : 'Cálculo automático: -13% sobre o bruto'}
          </p>
          {errors.netValue ? <p className="field-error">{errors.netValue}</p> : null}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-line bg-canvas/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-fg">Recebimento</p>
          <SegmentedControl
            size="sm"
            label="Situacao do recebimento"
            value={receiptMode}
            onChange={setReceiptMode}
            options={[
              { value: 'pending', label: 'A receber' },
              { value: 'received', label: 'Recebido' },
            ]}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sale-expected" className="field-label">
              Previsão de recebimento
            </label>
            <input
              id="sale-expected"
              type="date"
              value={form.expectedReceiptDate}
              onChange={(event) => update('expectedReceiptDate', event.target.value)}
              className="field"
              aria-invalid={Boolean(errors.expectedReceiptDate)}
            />
            {errors.expectedReceiptDate ? <p className="field-error">{errors.expectedReceiptDate}</p> : null}
          </div>
          {receiptMode === 'received' ? (
            <div>
              <label htmlFor="sale-receipt" className="field-label">
                Data de recebimento
              </label>
              <input
                id="sale-receipt"
                type="date"
                value={form.receiptDate || todayKey()}
                onChange={(event) => update('receiptDate', event.target.value)}
                className="field"
                aria-invalid={Boolean(errors.receiptDate)}
              />
              {errors.receiptDate ? <p className="field-error">{errors.receiptDate}</p> : null}
            </div>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="sale-note" className="field-label">
          Observações (opcional)
        </label>
        <textarea
          id="sale-note"
          rows={2}
          value={form.note}
          onChange={(event) => update('note', event.target.value)}
          className="field min-h-[72px] resize-y"
          placeholder="Ex.: comprador, canal, combinação de envio"
        />
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
        <Button onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          {isEditing ? 'Salvar alterações' : 'Registrar venda'}
        </Button>
      </div>
    </form>
  );
}

export function SaleModal({ isOpen, sale, initialUnitId, sellableUnits = [], onClose, onSave, onFeedback }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={sale?.id ? 'Editar venda' : 'Registrar venda'}
      description="Ao registrar, a unidade passa para Vendida e o líquido aplica -13% do Mercado Livre por padrão."
    >
      <SaleForm
        key={sale?.id || initialUnitId || 'new-sale'}
        sale={sale}
        initialUnitId={initialUnitId}
        sellableUnits={sellableUnits}
        onClose={onClose}
        onSave={onSave}
        onFeedback={onFeedback}
      />
    </Modal>
  );
}
