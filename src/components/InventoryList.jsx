'use client';

import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import {
  Boxes,
  ChevronDown,
  MapPin,
  Package,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState } from '@/components/ui/Card';
import { cn } from '@/utils/cn';
import { formatCurrency, formatNumber } from '@/utils/format';
import { resolveProductDisplayStatus } from '@/utils/inventory';
import {
  getUnitStatusLabel,
  getUnitStatusTone,
  normalizeUnitStatus,
  UNIT_STATUS_ANNOUNCED,
  UNIT_STATUS_IN_STOCK,
  UNIT_STATUS_RETURNED,
  UNIT_STATUS_SOLD,
} from '@/utils/produtoConstants';

function canSellUnit(unit) {
  const status = normalizeUnitStatus(unit.status);
  return status === UNIT_STATUS_IN_STOCK || status === UNIT_STATUS_ANNOUNCED;
}

export function InventoryList({
  expandedId,
  hasSearchMatch,
  deletingProductId,
  deletingUnitId,
  filteredProducts,
  unitsByProduct = {},
  getVisibleUnits,
  onAddUnit,
  onDeleteProduct,
  onDeleteUnit,
  onEditProduct,
  onEditUnit,
  onReactivateUnit,
  onSellUnit,
  onReturnUnit,
  onPreviewImage,
  onToggleExpanded,
}) {
  if (filteredProducts.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={Package}
          title="Nenhuma placa encontrada"
          description="Ajuste a busca, troque os filtros ou cadastre um novo modelo de placa."
        />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="hidden grid-cols-12 items-center gap-4 border-b border-line bg-elevated/60 px-6 py-3.5 text-[11px] font-medium uppercase tracking-wider text-fg-subtle md:grid">
        <div className="col-span-4">Marca e Modelo (PN)</div>
        <div className="col-span-2">Categoria</div>
        <div className="col-span-2">Status</div>
        <div className="col-span-2">Unidades</div>
        <div className="col-span-1 text-right">Valor</div>
        <div className="col-span-1 text-right">Ações</div>
      </div>

      <div className="divide-y divide-line">
        {filteredProducts.map((product) => {
          const visibleUnits = getVisibleUnits(product.id);
          const allUnits = unitsByProduct[product.id] || [];
          const displayStatus = resolveProductDisplayStatus(allUnits);
          const isExpanded = expandedId === product.id || Boolean(hasSearchMatch?.(product.id));
          const availableCount = (product.inStock || 0) + (product.available || 0);

          return (
            <div key={product.id}>
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                onClick={() => onToggleExpanded(product.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onToggleExpanded(product.id);
                  }
                }}
                className="group cursor-pointer px-5 py-4 transition-colors duration-150 hover:bg-white/[0.025] focus-visible:bg-white/[0.04] md:grid md:grid-cols-12 md:items-center md:gap-4 md:px-6"
              >
                <div className="flex items-start justify-between gap-3 md:col-span-4 md:justify-start">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className={cn(
                        'shrink-0 text-fg-subtle transition-transform duration-200',
                        isExpanded && 'rotate-180 text-fg'
                      )}
                    />
                    <div
                      className={cn(
                        'relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-elevated',
                        product.image && 'cursor-zoom-in'
                      )}
                      onClick={(event) => {
                        if (!product.image) {
                          return;
                        }

                        event.stopPropagation();
                        onPreviewImage({ src: product.image, alt: `${product.name} ${product.pn}` });
                      }}
                    >
                      {product.image ? (
                        <Image
                          src={product.image}
                          alt={`${product.name} ${product.pn}`}
                          fill
                          className="object-contain p-1"
                          unoptimized
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <Package size={18} className="text-fg-subtle" aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-fg">{product.name}</p>
                      <p className="truncate text-xs text-fg-muted">PN: {product.pn}</p>
                      <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-fg-subtle">
                        <MapPin size={11} aria-hidden="true" />
                        {product.boxSummary || 'Sem localização informada'}
                      </p>
                    </div>
                  </div>

                  <span className="tabular shrink-0 text-sm font-semibold text-fg md:hidden">
                    {formatCurrency(product.price)}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 md:col-span-2 md:mt-0">
                  <Badge dot={false}>{product.category}</Badge>
                  <div className="flex items-center gap-2 md:hidden">
                    <Badge tone={displayStatus.tone}>{displayStatus.label}</Badge>
                    <span className="tabular text-xs text-fg-subtle">
                      {formatNumber(product.total || 0)} un.
                    </span>
                  </div>
                </div>

                <div className="hidden md:col-span-2 md:block">
                  <Badge tone={displayStatus.tone}>{displayStatus.label}</Badge>
                  {displayStatus.detail ? (
                    <p className="tabular mt-1 text-[11px] text-fg-subtle">{displayStatus.detail}</p>
                  ) : null}
                </div>

                <div className="hidden md:col-span-2 md:block">
                  <p className="tabular text-xs font-medium text-fg">
                    {formatNumber(availableCount)} disponível(is)
                  </p>
                  <p className="tabular mt-0.5 text-[11px] text-fg-subtle">
                    {formatNumber(product.sold || 0)} vend. · {formatNumber(product.total || 0)} total
                  </p>
                </div>

                <div className="tabular hidden text-right text-sm font-medium text-fg md:col-span-1 md:block">
                  {formatCurrency(product.price)}
                </div>

                <div
                  className="mt-3 flex items-center justify-end gap-1 border-t border-line pt-3 md:col-span-1 md:mt-0 md:border-t-0 md:pt-0"
                  onClick={(event) => event.stopPropagation()}
                >
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    icon={Plus}
                    aria-label={`Cadastrar unidade em ${product.name} ${product.pn}`}
                    title="Nova unidade"
                    onClick={() => onAddUnit(product)}
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    icon={Pencil}
                    aria-label={`Editar modelo ${product.name} ${product.pn}`}
                    title="Editar modelo"
                    onClick={() => onEditProduct(product)}
                  />
                  <Button
                    variant="danger-ghost"
                    size="icon-sm"
                    icon={Trash2}
                    disabled={deletingProductId === product.id}
                    aria-label={`Excluir modelo ${product.name} ${product.pn}`}
                    title="Excluir modelo"
                    onClick={() => onDeleteProduct(product.id)}
                  />
                </div>
              </div>

              <AnimatePresence initial={false}>
                {isExpanded ? (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden border-t border-line bg-canvas/70"
                  >
                    <div className="space-y-3 px-5 py-5 md:px-7">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="tabular text-xs font-medium text-fg-muted">
                          Unidades físicas ({formatNumber(visibleUnits.length)})
                        </p>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Plus}
                          onClick={() => onAddUnit(product)}
                        >
                          Nova unidade
                        </Button>
                      </div>

                      {visibleUnits.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-line py-6 text-center text-xs text-fg-subtle">
                          Nenhuma unidade cadastrada para os filtros atuais.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {visibleUnits.map((unit) => (
                            <div
                              key={unit.id}
                              className="flex flex-col gap-3 rounded-xl border border-line bg-card px-4 py-3.5 transition-colors hover:border-line-strong sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex min-w-0 flex-wrap items-center gap-3.5">
                                {unit.image ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onPreviewImage({
                                        src: unit.image,
                                        alt: `Unidade ${unit.sn}`,
                                      })
                                    }
                                    className="relative h-9 w-9 shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-line bg-elevated"
                                    aria-label={`Ver foto da unidade ${unit.sn}`}
                                  >
                                    <Image
                                      src={unit.image}
                                      alt={`Unidade ${unit.sn}`}
                                      fill
                                      className="object-cover"
                                      unoptimized
                                      referrerPolicy="no-referrer"
                                    />
                                  </button>
                                ) : null}

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="font-mono text-xs font-semibold text-fg">
                                      {unit.sn}
                                    </span>
                                    <Badge tone={getUnitStatusTone(unit.status)}>
                                      {getUnitStatusLabel(unit.status)}
                                    </Badge>
                                  </div>
                                  <p className="mt-1 flex items-center gap-1.5 text-xs text-fg-subtle">
                                    <MapPin size={12} aria-hidden="true" />
                                    <span>{unit.box || 'Sem caixa informada'}</span>
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {canSellUnit(unit) && onSellUnit ? (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    icon={Receipt}
                                    onClick={() => onSellUnit(unit, product)}
                                  >
                                    Registrar venda
                                  </Button>
                                ) : null}
                                {normalizeUnitStatus(unit.status) === UNIT_STATUS_SOLD && onReturnUnit ? (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    icon={RotateCcw}
                                    onClick={() => onReturnUnit(unit, product)}
                                  >
                                    Devolução
                                  </Button>
                                ) : null}
                                {normalizeUnitStatus(unit.status) === UNIT_STATUS_RETURNED ? (
                                  <>
                                    {onReactivateUnit ? (
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        icon={Boxes}
                                        onClick={() => onReactivateUnit(unit)}
                                      >
                                        Voltar ao estoque
                                      </Button>
                                    ) : null}
                                    {onReturnUnit ? (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        icon={RotateCcw}
                                        onClick={() => onReturnUnit(unit, product)}
                                      >
                                        Ver devolução
                                      </Button>
                                    ) : null}
                                  </>
                                ) : null}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  icon={Pencil}
                                  onClick={() => onEditUnit(unit, product)}
                                >
                                  Editar
                                </Button>
                                <Button
                                  size="icon-sm"
                                  variant="danger-ghost"
                                  icon={Trash2}
                                  disabled={deletingUnitId === unit.id}
                                  aria-label={`Excluir unidade ${unit.sn}`}
                                  title="Excluir unidade"
                                  onClick={() => onDeleteUnit(unit)}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between border-t border-line bg-elevated/35 px-6 py-3.5 text-xs text-fg-subtle">
        <span className="tabular">Exibindo {formatNumber(filteredProducts.length)} modelo(s) de placa</span>
      </div>
    </Card>
  );
}
