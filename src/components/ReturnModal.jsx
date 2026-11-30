'use client';

import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/Badge';
import {
  RETURN_STATUS_CANCELED,
  RETURN_STATUS_CONFIRMED,
  RETURN_STATUS_REQUESTED,
} from '@/utils/produtoConstants';
import { formatCurrency, formatDate, todayKey } from '@/utils/format';

const STATUS_HELP = {
  [RETURN_STATUS_REQUESTED]:
    'Solicitação em aberto: a venda continua nos totais e o estoque não é alterado até a confirmação.',
  [RETURN_STATUS_CONFIRMED]:
    'Devolução confirmada: a venda sai dos totais concluídos e a unidade passa para Devolvida. O histórico da venda é preservado.',
  [RETURN_STATUS_CANCELED]:
    'Solicitação cancelada: a venda permanece concluída normalmente.',
};

function saleLabel(sale) {
  const product = sale.product ? `${sale.product.brand} ${sale.product.pn}` : 'Produto';
  const sn = sale.unit?.sn ? ` — SN ${sale.unit.sn}` : '';
  const suffix = sale.isOrphanReturned
    ? ' (Estoque devolvido)'
    : sale.isOrphanSold
      ? ' (Estoque vendido)'
      : '';
  return `${product}${sn} · ${formatDate(sale.saleDate)} · ${formatCurrency(sale.soldValue)}${suffix}`;
}

function ReturnForm({ returnRecord, initialSaleId, saleOptions, onClose, onSave, onFeedback }) {
  const isEditing = Boolean(returnRecord?.id);
  const initialRelatedSale = saleOptions.find((sale) => sale.id === (returnRecord?.saleId || initialSaleId));
  const [form, setForm] = useState(() => ({
    saleId: returnRecord?.saleId || initialSaleId || '',
    status:
      returnRecord?.status ||
      (initialRelatedSale?.isOrphanReturned ? RETURN_STATUS_CONFIRMED : RETURN_STATUS_REQUESTED),
    returnDate: returnRecord?.returnDate?.slice(0, 10) || todayKey(),
    reason: returnRecord?.reason || '',
    hadCost: Boolean(returnRecord?.hadCost),
    lossValue: returnRecord?.hadCost ? String(returnRecord.lossValue).replace('.', ',') : '',
    note: returnRecord?.note || '',
  }));
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const relatedSale = saleOptions.find((sale) => sale.id === form.saleId);
  const isOrphanOption = Boolean(relatedSale?.isOrphanSold || relatedSale?.isOrphanReturned);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrors({});

    const response = await onSave({
      ...form,
      id: returnRecord?.id,
      orphanUnit: isOrphanOption ? relatedSale.orphanUnit : null,
      orphanGrossValue: isOrphanOption ? relatedSale.orphanGrossValue : null,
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
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div>
        <label htmlFor="return-sale" className="field-label">
          Venda relacionada
        </label>
        {isEditing || initialSaleId ? (
          <p className="rounded-[10px] border border-line bg-elevated px-3.5 py-2.5 text-sm text-fg">
            {relatedSale ? saleLabel(relatedSale) : 'Venda não encontrada'}
          </p>
        ) : (
          <select
            id="return-sale"
            value={form.saleId}
            onChange={(event) => update('saleId', event.target.value)}
            className="field"
            aria-invalid={Boolean(errors.saleId)}
          >
            <option value="" disabled>
              {saleOptions.length ? 'Selecione a venda' : 'Nenhuma venda sem devolução'}
            </option>
            {saleOptions.map((sale) => (
              <option key={sale.id} value={sale.id}>
                {saleLabel(sale)}
              </option>
            ))}
          </select>
        )}
        {errors.saleId ? <p className="field-error">{errors.saleId}</p> : null}
      </div>

      <div className="space-y-2">
        <p className="field-label">Situação</p>
        <SegmentedControl
          label="Situacao da devolucao"
          value={form.status}
          onChange={(value) => update('status', value)}
          options={[
            { value: RETURN_STATUS_REQUESTED, label: 'Solicitada' },
            { value: RETURN_STATUS_CONFIRMED, label: 'Confirmada' },
            ...(isEditing ? [{ value: RETURN_STATUS_CANCELED, label: 'Cancelada' }] : []),
          ]}
        />
        <p className="text-xs leading-relaxed text-fg-subtle">{STATUS_HELP[form.status]}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
        <div>
          <label htmlFor="return-date" className="field-label">
            Data da devolução
          </label>
          <input
            id="return-date"
            type="date"
            value={form.returnDate}
            onChange={(event) => update('returnDate', event.target.value)}
            className="field"
            aria-invalid={Boolean(errors.returnDate)}
          />
          {errors.returnDate ? <p className="field-error">{errors.returnDate}</p> : null}
        </div>
        <div>
          <label htmlFor="return-reason" className="field-label">
            Motivo
          </label>
          <input
            id="return-reason"
            value={form.reason}
            onChange={(event) => update('reason', event.target.value)}
            className="field"
            placeholder="Ex.: placa com defeito, arrependimento, modelo incorreto"
            aria-invalid={Boolean(errors.reason)}
          />
          {errors.reason ? <p className="field-error">{errors.reason}</p> : null}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-line bg-canvas/40 p-4">
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-medium text-fg">Houve custo com a devolução?</span>
            <span className="block text-xs text-fg-subtle">Frete de retorno, reparo ou perda da placa.</span>
          </span>
          <input
            type="checkbox"
            checked={form.hadCost}
            onChange={(event) => update('hadCost', event.target.checked)}
            className="h-5 w-5 accent-white"
          />
        </label>
        {form.hadCost ? (
          <div className="max-w-[220px]">
            <label htmlFor="return-loss" className="field-label">
              Valor do prejuízo (R$)
            </label>
            <input
              id="return-loss"
              inputMode="decimal"
              value={form.lossValue}
              onChange={(event) => update('lossValue', event.target.value)}
              className="field tabular"
              placeholder="0,00"
              aria-invalid={Boolean(errors.lossValue)}
            />
            {errors.lossValue ? <p className="field-error">{errors.lossValue}</p> : null}
          </div>
        ) : null}
      </div>

      <div>
        <label htmlFor="return-note" className="field-label">
          Observações (opcional)
        </label>
        <textarea
          id="return-note"
          rows={2}
          value={form.note}
          onChange={(event) => update('note', event.target.value)}
          className="field min-h-[72px] resize-y"
        />
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
        <Button onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          {isEditing ? 'Salvar alterações' : 'Registrar devolução'}
        </Button>
      </div>
    </form>
  );
}

export function ReturnModal({ isOpen, returnRecord, initialSaleId, saleOptions = [], onClose, onSave, onFeedback }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={returnRecord?.id ? 'Atualizar devolução' : 'Registrar devolução'}
      description="A devolução fica vinculada à venda original, sem apagar o histórico."
    >
      <ReturnForm
        key={returnRecord?.id || initialSaleId || 'new-return'}
        returnRecord={returnRecord}
        initialSaleId={initialSaleId}
        saleOptions={saleOptions}
        onClose={onClose}
        onSave={onSave}
        onFeedback={onFeedback}
      />
    </Modal>
  );
}
