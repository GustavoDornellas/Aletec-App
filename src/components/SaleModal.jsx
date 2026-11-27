'use client';

import { useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/Badge';
import { formatCurrency, todayKey } from '@/utils/format';

function buildInitialState(sale, initialUnitId) {
  return {
    unitId: sale?.unitId || initialUnitId || '',
    saleDate: sale?.saleDate?.slice(0, 10) || todayKey(),
    soldValue: sale ? String(sale.soldValue).replace('.', ',') : '',
    netValue: sale ? String(sale.netValue).replace('.', ',') : '',
    expectedReceiptDate: sale?.expectedReceiptDate?.slice(0, 10) || '',
    receiptDate: sale?.receiptDate?.slice(0, 10) || '',
    note: sale?.note || '',
  };
}

function unitLabel({ unit, product }) {
  const box = unit.box ? ` · ${unit.box}` : '';
  return `${product.brand || product.name} ${product.pn} — SN ${unit.sn}${box}`;
}

function SaleForm({ sale, initialUnitId, sellableUnits, onClose, onSave, onFeedback }) {
  const [form, setForm] = useState(() => buildInitialState(sale, initialUnitId));
  const [receiptMode, setReceiptMode] = useState(sale?.receiptDate ? 'received' : 'pending');
  const [filter, setFilter] = useState('');
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditing = Boolean(sale?.id);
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
                update('unitId', event.target.value);
                const option = sellableUnits.find((item) => item.unit.id === event.target.value);

                if (option && !form.soldValue && option.product.price) {
                  update('soldValue', String(option.product.price).replace('.', ','));
                }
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
              <p className="text-xs text-fg-subtle">
                Valor de tabela: {formatCurrency(selectedOption.product.price)}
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
            onChange={(event) => update('soldValue', event.target.value)}
            placeholder="0,00"
            className="field tabular"
            aria-invalid={Boolean(errors.soldValue)}
            required
          />
          {errors.soldValue ? <p className="field-error">{errors.soldValue}</p> : null}
        </div>
        <div>
          <label htmlFor="sale-net" className="field-label">
            Valor líquido (R$)
          </label>
          <input
            id="sale-net"
            inputMode="decimal"
            value={form.netValue}
            onChange={(event) => update('netValue', event.target.value)}
            placeholder="0,00"
            className="field tabular"
            aria-invalid={Boolean(errors.netValue)}
            required
          />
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
      description="Ao registrar, a unidade passa automaticamente para o status Vendida."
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
