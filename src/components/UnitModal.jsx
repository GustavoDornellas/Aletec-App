'use client';

import Image from 'next/image';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { resizeImage } from '@/utils/image';
import {
  getUnitStatusLabel,
  UNIT_STATUS_IN_STOCK,
  UNIT_STATUS_OPTIONS,
} from '@/utils/produtoConstants';

function createInitialFormData(unit) {
  return {
    id: unit?.id || '',
    sn: unit?.sn || '',
    box: unit?.box || '',
    status: unit?.status || UNIT_STATUS_IN_STOCK,
    quantity: unit?.quantity || 1,
    image: unit?.image || '',
  };
}

export function UnitModal({
  isOpen,
  productId,
  unit,
  onClose,
  onSave,
  onFeedback,
}) {
  const [formData, setFormData] = useState(() => createInitialFormData(unit));
  const [imageName, setImageName] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleImageFileChange(event) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      onFeedback?.({
        type: 'error',
        message: 'Selecione um arquivo de imagem válido.',
      });
      event.target.value = '';
      return;
    }

    try {
      const resizedImage = await resizeImage(file, {
        maxSide: 480,
        quality: 0.55,
        maxLength: 180000,
      });

      setFormData((current) => ({ ...current, image: resizedImage }));
      setImageName(file.name);
    } catch (error) {
      onFeedback?.({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Não foi possível carregar a imagem selecionada.',
      });
      setFormData((current) => ({ ...current, image: '' }));
      setImageName('');
      event.target.value = '';
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setFieldErrors({});

    const response = await onSave({
      ...formData,
      productId,
      image: formData.image || null,
    });

    if (!response.success) {
      setFieldErrors(response.error.fields || {});
      onFeedback?.({
        type: 'error',
        message: response.error.message,
      });
      setIsSubmitting(false);
      return;
    }

    onFeedback?.({
      type: 'success',
      message: response.message,
    });
    setFormData(createInitialFormData(null));
    setImageName('');
    setIsSubmitting(false);
    onClose();
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={unit?.id ? 'Editar unidade física' : 'Cadastrar unidade física'}
      description="Informe o número de série, localização e status atual da placa."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="unit-sn" className="field-label">
            Número de série / código da placa
          </label>
          <input
            id="unit-sn"
            required
            type="text"
            value={formData.sn}
            onChange={(event) => setFormData({ ...formData, sn: event.target.value })}
            className="field font-mono"
            placeholder="Ex.: BN94-17213D-01"
            aria-invalid={Boolean(fieldErrors.sn)}
          />
          {fieldErrors.sn ? <p className="field-error">{fieldErrors.sn}</p> : null}
        </div>

        <div>
          <label htmlFor="unit-box" className="field-label">
            Localização física (caixa / prateleira)
          </label>
          <input
            id="unit-box"
            type="text"
            value={formData.box}
            onChange={(event) => setFormData({ ...formData, box: event.target.value })}
            className="field"
            placeholder="Ex.: Caixa 04 · Prateleira B"
            maxLength={60}
            aria-invalid={Boolean(fieldErrors.box)}
          />
          {fieldErrors.box ? <p className="field-error">{fieldErrors.box}</p> : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="unit-status" className="field-label">
              Status da unidade
            </label>
            <select
              id="unit-status"
              value={formData.status}
              onChange={(event) => setFormData({ ...formData, status: event.target.value })}
              className="field"
              aria-invalid={Boolean(fieldErrors.status)}
            >
              {UNIT_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {getUnitStatusLabel(status)}
                </option>
              ))}
            </select>
            {fieldErrors.status ? <p className="field-error">{fieldErrors.status}</p> : null}
          </div>

          <div>
            <label htmlFor="unit-quantity" className="field-label">
              {unit?.id ? 'Unidades (cópias)' : 'Quantidade de unidades'}
            </label>
            <input
              id="unit-quantity"
              required
              type="number"
              min="1"
              value={formData.quantity}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  quantity: Number.parseInt(event.target.value, 10) || 1,
                })
              }
              className="field tabular"
              aria-invalid={Boolean(fieldErrors.quantity)}
            />
            <p className="mt-1 text-[11px] text-fg-subtle">
              Acima de 1, cria registros individuais independentes.
            </p>
            {fieldErrors.quantity ? <p className="field-error">{fieldErrors.quantity}</p> : null}
          </div>
        </div>

        <div>
          <label htmlFor="unit-image" className="field-label">
            Foto da unidade (opcional)
          </label>
          <input
            id="unit-image"
            type="file"
            accept="image/*"
            onChange={handleImageFileChange}
            className="field py-1.5 text-xs text-fg-muted file:mr-3 file:rounded-md file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#9cc0fb]"
          />
          {imageName ? <p className="mt-1.5 text-xs text-fg-subtle">{imageName}</p> : null}
          {formData.image ? (
            <div className="mt-3 overflow-hidden rounded-xl border border-line bg-elevated p-2">
              <div className="relative h-32 w-full overflow-hidden rounded-lg bg-canvas">
                <Image
                  src={formData.image}
                  alt="Pré-visualização da unidade"
                  fill
                  className="object-contain"
                  unoptimized
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <Button onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={isSubmitting}>
            {unit?.id ? 'Salvar alterações' : 'Cadastrar unidade'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
