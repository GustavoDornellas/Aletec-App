'use client';

import { useState } from 'react';
import { ProductForm } from '@/components/ProductForm';
import { Modal } from '@/components/ui/Modal';

export function ProductModal({
  existingBrands = [],
  isOpen,
  product,
  onClose,
  onRenameBrand,
  onReplaceBrand,
  onSave,
  onFeedback,
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(formData) {
    setIsSubmitting(true);
    setFieldErrors({});

    const response = await onSave(formData, product);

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
    setIsSubmitting(false);
    onClose();
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={product ? 'Editar placa' : 'Cadastrar nova placa'}
      description="Defina marca, modelo (PN), categoria e valor base do item."
    >
      <ProductForm
        key={product?.id || 'new-product'}
        existingBrands={existingBrands}
        product={product}
        isSubmitting={isSubmitting}
        fieldErrors={fieldErrors}
        onCancel={onClose}
        onRenameBrand={onRenameBrand}
        onReplaceBrand={onReplaceBrand}
        onSubmit={handleSubmit}
        onFeedback={onFeedback}
      />
    </Modal>
  );
}
