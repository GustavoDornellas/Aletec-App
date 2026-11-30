'use client';

import { Search, X } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import {
  getUnitStatusLabel,
  PRODUCT_CATEGORIES,
  UNIT_STATUS_ALL,
  UNIT_STATUS_OPTIONS,
} from '@/utils/produtoConstants';

export function InventoryFilters({
  category,
  status,
  searchTerm,
  totalResults,
  onCategoryChange,
  onStatusChange,
  onSearchChange,
  onClearFilters,
}) {
  const hasActiveFilters =
    Boolean(searchTerm.trim()) || category !== 'Todas' || status !== UNIT_STATUS_ALL;

  return (
    <Card className="p-5">
      <div className="grid gap-3.5 md:grid-cols-[minmax(0,1fr)_210px_210px]">
        <div className="relative">
          <Search
            size={15}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-subtle"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Pesquisar por marca, modelo (PN), número de série ou caixa..."
            aria-label="Pesquisar no estoque"
            className="field pl-9 pr-9"
          />
          {searchTerm ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpar pesquisa"
              className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-fg-subtle hover:bg-hover hover:text-fg"
            >
              <X size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div>
          <select
            value={category}
            onChange={(event) => onCategoryChange(event.target.value)}
            aria-label="Filtrar por categoria"
            className="field"
          >
            <option value="Todas">Todas as categorias</option>
            {PRODUCT_CATEGORIES.map((categoryOption) => (
              <option key={categoryOption} value={categoryOption}>
                {categoryOption}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={status}
            onChange={(event) => onStatusChange(event.target.value)}
            aria-label="Filtrar por status da unidade"
            className="field"
          >
            <option value={UNIT_STATUS_ALL}>Todos os status</option>
            {UNIT_STATUS_OPTIONS.map((statusOption) => (
              <option key={statusOption} value={statusOption}>
                {getUnitStatusLabel(statusOption)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {hasActiveFilters ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-xs text-fg-subtle">
          <span className="tabular">
            {totalResults} modelo(s) encontrado(s) para os filtros selecionados.
          </span>
          <button
            type="button"
            onClick={onClearFilters}
            className="font-medium text-fg underline-offset-4 hover:underline"
          >
            Limpar filtros
          </button>
        </div>
      ) : null}
    </Card>
  );
}
