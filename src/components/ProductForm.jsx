'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import { Check, ChevronDown, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import { resizeImage } from '@/utils/image';
import { PRODUCT_CATEGORIES } from '@/utils/produtoConstants';

const ADD_BRAND_OPTION = '__add-new-brand__';

function buildInitialFormData(product) {
  if (!product) {
    return {
      name: '',
      pn: '',
      category: PRODUCT_CATEGORIES[0],
      price: '',
      status: 'Ativo',
      image: '',
    };
  }

  return {
    name: product.brand || product.name || '',
    pn: product.pn || '',
    category: product.category || PRODUCT_CATEGORIES[0],
    price: product.price?.toString() || '',
    status: product.status || 'Ativo',
    image: product.image || '',
  };
}

function buildBrandOptions(existingBrands = [], currentBrand = '') {
  return [...new Set([...existingBrands, currentBrand].filter(Boolean))].sort(
    (firstBrand, secondBrand) => firstBrand.localeCompare(secondBrand, 'pt-BR')
  );
}

export function ProductForm({
  product,
  existingBrands = [],
  isSubmitting,
  fieldErrors = {},
  onCancel,
  onRenameBrand = async () => ({ success: false, error: { message: 'Atualização indisponível.' } }),
  onReplaceBrand = async () => ({ success: false, error: { message: 'Atualização indisponível.' } }),
  onSubmit,
  onFeedback,
}) {
  const [formData, setFormData] = useState(() => buildInitialFormData(product));
  const [imageName, setImageName] = useState(() => (product?.image ? 'Imagem atual' : ''));
  const [customBrand, setCustomBrand] = useState('');
  const [isAddingBrand, setIsAddingBrand] = useState(false);
  const [isBrandToolsOpen, setIsBrandToolsOpen] = useState(false);
  const [isEditingSelectedBrand, setIsEditingSelectedBrand] = useState(false);
  const [editedSelectedBrand, setEditedSelectedBrand] = useState('');
  const [isReplacingSelectedBrand, setIsReplacingSelectedBrand] = useState(false);
  const [replacementBrand, setReplacementBrand] = useState('');
  const [customReplacementBrand, setCustomReplacementBrand] = useState('');
  const [isSavingBrandChange, setIsSavingBrandChange] = useState(false);

  const brandOptions = useMemo(
    () => buildBrandOptions(existingBrands, formData.name),
    [existingBrands, formData.name]
  );

  const replacementBrandOptions = useMemo(
    () =>
      brandOptions.filter(
        (brand) => brand.toLowerCase() !== String(formData.name).trim().toLowerCase()
      ),
    [brandOptions, formData.name]
  );

  async function handleImageFileChange(event) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      onFeedback?.({ type: 'error', message: 'Selecione um arquivo de imagem válido.' });
      event.target.value = '';
      return;
    }

    try {
      const resizedImage = await resizeImage(file, {
        maxSide: 640,
        quality: 0.62,
        maxLength: 220000,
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

  function handleBrandChange(event) {
    const nextValue = event.target.value;

    if (nextValue === ADD_BRAND_OPTION) {
      setIsAddingBrand(true);
      return;
    }

    setIsAddingBrand(false);
    setCustomBrand('');
    setIsEditingSelectedBrand(false);
    setIsReplacingSelectedBrand(false);
    setReplacementBrand('');
    setCustomReplacementBrand('');
    setFormData((current) => ({ ...current, name: nextValue }));
  }

  function handleAddBrand() {
    const normalizedBrand = customBrand.trim();

    if (!normalizedBrand) {
      onFeedback?.({ type: 'error', message: 'Informe o nome da nova marca.' });
      return;
    }

    setFormData((current) => ({ ...current, name: normalizedBrand }));
    setCustomBrand('');
    setIsAddingBrand(false);
    onFeedback?.({
      type: 'success',
      message: `Marca "${normalizedBrand}" selecionada.`,
    });
  }

  async function handleSaveSelectedBrandEdit() {
    const currentBrand = String(formData.name ?? '').trim();
    const nextBrand = editedSelectedBrand.trim();

    if (!currentBrand || !nextBrand) {
      onFeedback?.({ type: 'error', message: 'Informe o novo nome da marca.' });
      return;
    }

    if (currentBrand.toLowerCase() === nextBrand.toLowerCase()) {
      onFeedback?.({ type: 'error', message: 'Informe uma marca diferente da atual.' });
      return;
    }

    setIsSavingBrandChange(true);
    const response = await onRenameBrand(currentBrand, nextBrand);
    setIsSavingBrandChange(false);

    if (!response.success) {
      onFeedback?.({ type: 'error', message: response.error.message });
      return;
    }

    setFormData((current) => ({ ...current, name: nextBrand }));
    setEditedSelectedBrand('');
    setIsEditingSelectedBrand(false);
    onFeedback?.({ type: 'success', message: response.message });
  }

  async function handleReplaceSelectedBrand() {
    const currentBrand = String(formData.name ?? '').trim();
    const normalizedReplacementBrand = String(
      replacementBrand === ADD_BRAND_OPTION ? customReplacementBrand : replacementBrand
    ).trim();

    if (!currentBrand || !normalizedReplacementBrand) {
      onFeedback?.({
        type: 'error',
        message: 'Selecione ou informe a marca que vai substituir a atual.',
      });
      return;
    }

    setIsSavingBrandChange(true);
    const response = await onReplaceBrand(currentBrand, normalizedReplacementBrand);
    setIsSavingBrandChange(false);

    if (!response.success) {
      onFeedback?.({ type: 'error', message: response.error.message });
      return;
    }

    setFormData((current) => ({ ...current, name: normalizedReplacementBrand }));
    setReplacementBrand('');
    setCustomReplacementBrand('');
    setIsReplacingSelectedBrand(false);
    onFeedback?.({ type: 'success', message: response.message });
  }

  function handleFormSubmit(event) {
    event.preventDefault();

    onSubmit({
      ...formData,
      brand: formData.name,
      price: Number.parseFloat(String(formData.price).replace(',', '.')),
      image: formData.image || null,
    });
  }

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4">
      <div className="space-y-2.5">
        <div>
          <label htmlFor="product-brand" className="field-label">
            Marca
          </label>
          <select
            id="product-brand"
            required
            value={formData.name || ''}
            onChange={handleBrandChange}
            className="field"
            aria-invalid={Boolean(fieldErrors.nome)}
          >
            <option value="" disabled>
              Selecione a marca
            </option>
            {brandOptions.map((brand) => (
              <option key={brand} value={brand}>
                {brand}
              </option>
            ))}
            <option value={ADD_BRAND_OPTION}>+ Adicionar nova marca</option>
          </select>
          {fieldErrors.nome ? <p className="field-error">{fieldErrors.nome}</p> : null}
        </div>

        {isAddingBrand ? (
          <div className="space-y-2 rounded-xl border border-dashed border-line bg-canvas/45 p-3">
            <label htmlFor="new-brand-name" className="field-label">
              Nova marca
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="new-brand-name"
                type="text"
                value={customBrand}
                onChange={(event) => setCustomBrand(event.target.value)}
                className="field flex-1"
                placeholder="Ex.: TCL, AOC, Hisense"
              />
              <Button variant="primary" size="md" icon={Plus} onClick={handleAddBrand}>
                Adicionar
              </Button>
              <Button
                variant="ghost"
                size="icon"
                icon={X}
                aria-label="Cancelar nova marca"
                onClick={() => {
                  setIsAddingBrand(false);
                  setCustomBrand('');
                }}
              />
            </div>
          </div>
        ) : null}

        {formData.name ? (
          <div className="rounded-xl border border-line bg-canvas/40">
            <button
              type="button"
              onClick={() => setIsBrandToolsOpen((current) => !current)}
              aria-expanded={isBrandToolsOpen}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-fg-muted transition-colors hover:text-fg"
            >
              <span>Opções avançadas da marca &ldquo;{formData.name}&rdquo;</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={cn('transition-transform', isBrandToolsOpen && 'rotate-180')}
              />
            </button>

            {isBrandToolsOpen ? (
              <div className="space-y-3 border-t border-line p-3.5">
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Pencil}
                    disabled={isSubmitting || isSavingBrandChange}
                    onClick={() => {
                      setEditedSelectedBrand(formData.name);
                      setIsEditingSelectedBrand(true);
                      setIsReplacingSelectedBrand(false);
                    }}
                  >
                    Renomear em todo o estoque
                  </Button>
                  <Button
                    size="sm"
                    variant="danger-ghost"
                    icon={Trash2}
                    disabled={isSubmitting || isSavingBrandChange}
                    onClick={() => {
                      setReplacementBrand('');
                      setCustomReplacementBrand('');
                      setIsReplacingSelectedBrand(true);
                      setIsEditingSelectedBrand(false);
                    }}
                  >
                    Substituir e remover marca
                  </Button>
                </div>

                {isEditingSelectedBrand ? (
                  <div className="space-y-2 rounded-lg border border-line bg-card p-3">
                    <label htmlFor="rename-brand" className="field-label">
                      Novo nome para &ldquo;{formData.name}&rdquo;
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="rename-brand"
                        type="text"
                        value={editedSelectedBrand}
                        onChange={(event) => setEditedSelectedBrand(event.target.value)}
                        className="field flex-1"
                        placeholder="Digite o novo nome"
                      />
                      <Button
                        size="md"
                        variant="primary"
                        icon={Check}
                        loading={isSavingBrandChange}
                        onClick={handleSaveSelectedBrandEdit}
                      >
                        Salvar
                      </Button>
                      <Button
                        size="md"
                        variant="ghost"
                        onClick={() => setIsEditingSelectedBrand(false)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : null}

                {isReplacingSelectedBrand ? (
                  <div className="space-y-2 rounded-lg border border-danger/30 bg-card p-3">
                    <label htmlFor="replace-brand" className="field-label">
                      Substituir itens desta marca por
                    </label>
                    <select
                      id="replace-brand"
                      value={replacementBrand}
                      onChange={(event) => setReplacementBrand(event.target.value)}
                      className="field"
                    >
                      <option value="">Selecione a marca de destino</option>
                      {replacementBrandOptions.map((brand) => (
                        <option key={brand} value={brand}>
                          {brand}
                        </option>
                      ))}
                      <option value={ADD_BRAND_OPTION}>+ Nova marca</option>
                    </select>

                    {replacementBrand === ADD_BRAND_OPTION ? (
                      <input
                        type="text"
                        value={customReplacementBrand}
                        onChange={(event) => setCustomReplacementBrand(event.target.value)}
                        className="field"
                        placeholder="Digite a nova marca de destino"
                      />
                    ) : null}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="danger"
                        icon={Trash2}
                        loading={isSavingBrandChange}
                        onClick={handleReplaceSelectedBrand}
                      >
                        Confirmar substituição
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setIsReplacingSelectedBrand(false)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="product-pn" className="field-label">
            Modelo / Part Number
          </label>
          <input
            id="product-pn"
            required
            type="text"
            value={formData.pn}
            onChange={(event) => setFormData({ ...formData, pn: event.target.value })}
            className="field"
            placeholder="Ex.: BN94-15305A"
            aria-invalid={Boolean(fieldErrors.pn)}
          />
          {fieldErrors.pn ? <p className="field-error">{fieldErrors.pn}</p> : null}
        </div>

        <div>
          <label htmlFor="product-price" className="field-label">
            Valor base (R$)
          </label>
          <input
            id="product-price"
            required
            type="number"
            step="0.01"
            min="0.01"
            value={formData.price}
            onChange={(event) => setFormData({ ...formData, price: event.target.value })}
            className="field tabular"
            placeholder="0,00"
            aria-invalid={Boolean(fieldErrors.preco)}
          />
          {fieldErrors.preco ? <p className="field-error">{fieldErrors.preco}</p> : null}
        </div>
      </div>

      <div>
        <label htmlFor="product-category" className="field-label">
          Categoria
        </label>
        <select
          id="product-category"
          value={formData.category}
          onChange={(event) => setFormData({ ...formData, category: event.target.value })}
          className="field"
          aria-invalid={Boolean(fieldErrors.category)}
        >
          {PRODUCT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
        {fieldErrors.category ? <p className="field-error">{fieldErrors.category}</p> : null}
      </div>

      <div>
        <label htmlFor="product-image" className="field-label">
          Foto da placa (opcional)
        </label>
        <input
          id="product-image"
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
                alt="Pré-visualização do modelo"
                fill
                className="object-contain"
                unoptimized
              />
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
        <Button onClick={onCancel} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          {product ? 'Salvar alterações' : 'Cadastrar placa'}
        </Button>
      </div>
    </form>
  );
}
